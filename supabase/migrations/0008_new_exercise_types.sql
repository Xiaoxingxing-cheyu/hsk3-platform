-- =============================================================================
-- HSK 3.0 platform — new study cards, resume drafts and exam pass mark
-- Migration: 0008_new_exercise_types.sql
--
-- Adds the three new task types used by the textbook/workbook lesson:
--   stroke   — animated stroke-order card (ungraded)
--   pinyin   — pinyin-initial/final/tone breakdown card (ungraded; shown on
--              HSK 1/2 links only by the app)
--   dictation— write on scratch paper and reveal the characters (ungraded)
--
-- Study cards never belong to the score denominator. Only graded task types
-- (choice/tone/match/order/input/speech) are counted by the scoring functions.
-- =============================================================================

alter table public.exercises
  drop constraint if exists exercises_type_check;

alter table public.exercises
  add constraint exercises_type_check
  check (type in (
    'intro', 'choice', 'tone', 'match', 'order', 'input', 'speech',
    'stroke', 'pinyin', 'dictation'
  ));

-- A saved preview/review snapshot lives on the open attempt.  It is written
-- only through the submit-exam Edge Function (service_role); students cannot
-- read or write exercise_attempts directly.
alter table public.exercise_attempts
  add column if not exists resume_state jsonb not null default '{}'::jsonb;

comment on column public.exercise_attempts.resume_state is
  'Client continuation snapshot for an in-progress attempt (queue/index/answers). Cleared on finalize.';

-- ---------------------------------------------------------------------------
-- app_start_attempt: count only automatically gradable tasks
-- ---------------------------------------------------------------------------
create or replace function public.app_start_attempt(
  p_student_id uuid,
  p_lesson_id  uuid,
  p_module     text,
  p_device_id  text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempt  public.exercise_attempts%rowtype;
  v_no       integer;
  v_total    integer;
  v_course   uuid;
begin
  if p_module not in ('preview', 'review', 'exam') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_MODULE');
  end if;

  select l.course_id into v_course from public.lessons l where l.id = p_lesson_id;
  if v_course is null then
    return jsonb_build_object('ok', false, 'code', 'LESSON_NOT_FOUND');
  end if;

  if not exists (
    select 1 from public.student_courses sc
     where sc.student_id = p_student_id and sc.course_id = v_course
  ) then
    return jsonb_build_object('ok', false, 'code', 'NOT_ASSIGNED');
  end if;

  select count(*) into v_total
    from public.exercises e
   where e.lesson_id = p_lesson_id
     and e.module = p_module
     and e.is_active
     and e.type not in ('intro', 'stroke', 'pinyin', 'dictation');

  if v_total = 0 then
    return jsonb_build_object('ok', false, 'code', 'NO_EXERCISES');
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended('attempt:' || p_student_id::text || ':' || p_lesson_id::text || ':' || p_module, 0)
  );

  select * into v_attempt
    from public.exercise_attempts
   where student_id = p_student_id
     and lesson_id = p_lesson_id
     and module = p_module
     and status = 'in_progress'
   order by started_at desc
   limit 1;

  if found then
    update public.exercise_attempts
       set total_questions = v_total,
           device_id = coalesce(p_device_id, device_id)
     where id = v_attempt.id;

    return jsonb_build_object(
      'ok', true,
      'attempt_id', v_attempt.id,
      'attempt_no', v_attempt.attempt_no,
      'total_questions', v_total,
      'started_at', v_attempt.started_at,
      'resumed', true
    );
  end if;

  select coalesce(max(attempt_no), 0) + 1 into v_no
    from public.exercise_attempts
   where student_id = p_student_id and lesson_id = p_lesson_id and module = p_module;

  insert into public.exercise_attempts
    (student_id, lesson_id, module, attempt_no, status, total_questions, device_id)
  values
    (p_student_id, p_lesson_id, p_module, v_no, 'in_progress', v_total, p_device_id)
  returning * into v_attempt;

  insert into public.learning_events (student_id, lesson_id, event_type, payload)
  values (
    p_student_id, p_lesson_id,
    case p_module when 'preview' then 'preview_started'
                  when 'review'  then 'review_started'
                  else 'exam_started' end,
    jsonb_build_object('attempt_id', v_attempt.id, 'attempt_no', v_no)
  );

  return jsonb_build_object(
    'ok', true,
    'attempt_id', v_attempt.id,
    'attempt_no', v_no,
    'total_questions', v_total,
    'started_at', v_attempt.started_at,
    'resumed', false
  );
end $$;

revoke all on function public.app_start_attempt(uuid, uuid, text, text) from public;
revoke all on function public.app_start_attempt(uuid, uuid, text, text) from anon, authenticated;
grant execute on function public.app_start_attempt(uuid, uuid, text, text) to service_role;

-- ---------------------------------------------------------------------------
-- app_finalize_attempt: new denominator + exam pass mark = 80
-- ---------------------------------------------------------------------------
create or replace function public.app_finalize_attempt(p_attempt_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_attempt     public.exercise_attempts%rowtype;
  v_total       integer := 0;
  v_answered    integer := 0;
  v_correct     integer := 0;
  v_points      integer := 0;
  v_score       numeric(5, 2) := 0;
  v_xp_total    integer;
  v_streak      integer;
  v_last        date;
  v_completed   boolean;
begin
  select * into v_attempt
    from public.exercise_attempts
   where id = p_attempt_id
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'ATTEMPT_NOT_FOUND');
  end if;

  if v_attempt.status = 'completed' then
    return jsonb_build_object(
      'ok', true, 'already_completed', true,
      'attempt_id', v_attempt.id,
      'total_questions', v_attempt.total_questions,
      'correct_count', v_attempt.correct_count,
      'score_pct', v_attempt.score_pct,
      'xp_earned', v_attempt.xp_earned
    );
  end if;

  select count(*) into v_total
    from public.exercises e
   where e.lesson_id = v_attempt.lesson_id
     and e.module = v_attempt.module
     and e.is_active
     and e.type not in ('intro', 'stroke', 'pinyin', 'dictation');

  select
    count(*),
    coalesce(sum(case
      when a.is_correct and (v_attempt.module = 'preview' or not a.ever_wrong)
      then 1 else 0
    end), 0),
    coalesce(sum(a.points_awarded), 0)
  into v_answered, v_correct, v_points
  from public.exercise_answers a
  where a.attempt_id = p_attempt_id;

  if v_total > 0 then
    v_score := round((v_correct::numeric / v_total) * 100, 2);
  end if;

  if v_attempt.module = 'preview' then
    v_completed := v_total > 0 and v_answered >= v_total and v_correct = v_total;
  elsif v_attempt.module = 'review' then
    v_completed := v_total > 0 and v_answered >= v_total and v_score > 80;
  else
    -- Lesson 2 unlocks only after the previous lesson's exam reaches 80.
    v_completed := v_score >= 80;
  end if;

  update public.exercise_attempts
     set status = 'completed',
         total_questions = v_total,
         answered_count = v_answered,
         correct_count = v_correct,
         score_pct = v_score,
         xp_earned = v_points,
         completed_at = now(),
         resume_state = '{}'::jsonb
   where id = p_attempt_id;

  insert into public.lesson_progress
    (student_id, lesson_id, module, status, completion_pct, xp_earned, best_score,
     attempts_count, started_at, completed_at)
  values
    (v_attempt.student_id, v_attempt.lesson_id, v_attempt.module,
     case when v_completed then 'completed' else 'in_progress' end,
     case when v_completed then 100 else greatest(1, round(v_score)::int) end,
     v_points, v_score, 1, now(), case when v_completed then now() else null end)
  on conflict (student_id, lesson_id, module) do update
    set status = case when v_completed then 'completed' else lesson_progress.status end,
        completion_pct = case when v_completed then 100
                              else greatest(lesson_progress.completion_pct, round(v_score)::int) end,
        xp_earned = lesson_progress.xp_earned + v_points,
        best_score = greatest(coalesce(lesson_progress.best_score, 0), v_score),
        attempts_count = lesson_progress.attempts_count + 1,
        completed_at = coalesce(lesson_progress.completed_at,
                                case when v_completed then now() else null end);

  select xp_total, streak_days, last_activity_on
    into v_xp_total, v_streak, v_last
    from public.profiles
   where id = v_attempt.student_id
   for update;

  v_streak := case
    when v_last is null then 1
    when v_last = current_date then greatest(v_streak, 1)
    when v_last = current_date - 1 then v_streak + 1
    else 1
  end;

  update public.profiles
     set xp_total = xp_total + v_points,
         streak_days = v_streak,
         last_activity_on = current_date,
         updated_at = now()
   where id = v_attempt.student_id;

  insert into public.learning_events (student_id, lesson_id, event_type, payload)
  values (
    v_attempt.student_id, v_attempt.lesson_id,
    case v_attempt.module when 'preview' then 'preview_completed'
                          when 'review'  then 'review_completed'
                          else 'exam_completed' end,
    jsonb_build_object(
      'attempt_id', p_attempt_id,
      'score', v_score,
      'correct', v_correct,
      'total', v_total,
      'xp', v_points
    )
  );

  return jsonb_build_object(
    'ok', true,
    'attempt_id', p_attempt_id,
    'total_questions', v_total,
    'correct_count', v_correct,
    'answered_count', v_answered,
    'score_pct', v_score,
    'xp_earned', v_points,
    'xp_total', v_xp_total + v_points,
    'streak_days', v_streak
  );
end $$;

revoke all on function public.app_finalize_attempt(uuid) from public;
revoke all on function public.app_finalize_attempt(uuid) from anon, authenticated;
grant execute on function public.app_finalize_attempt(uuid) to service_role;
