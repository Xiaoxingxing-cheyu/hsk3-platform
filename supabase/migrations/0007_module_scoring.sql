-- =============================================================================
-- HSK 3.0 platform — per-module scoring rules
-- Migration: 0007_module_scoring.sql
--
-- New rules:
--   preview — unscored; completed only when ALL questions are finally correct;
--   review  — a question answered wrong at least once never counts (even after
--             it is repeated correctly); module is passed with > 80 points;
--   exam    — wrong questions are never retried and never scored.
--
-- `ever_wrong` survives the upsert of a repeated (corrected) answer, so the
-- finalize function can exclude it from review/exam scores.
-- =============================================================================

alter table public.exercise_answers
  add column if not exists ever_wrong boolean not null default false;

comment on column public.exercise_answers.ever_wrong is
  'True when this task was answered incorrectly at least once during the attempt.';

-- Finalise: recompute totals from stored answers (never from client input),
-- update lesson progress, award XP once, and write a learning event.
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
     and e.type <> 'intro';

  -- Preview: final correctness (it must end fully correct anyway).
  -- Review / exam: a task that was ever wrong is not counted any more.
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
    -- "выше 80": the exam unlocks only after a review score strictly above 80.
    v_completed := v_total > 0 and v_answered >= v_total and v_score > 80;
  else
    v_completed := v_score >= 70;
  end if;

  update public.exercise_attempts
     set status = 'completed',
         total_questions = v_total,
         answered_count = v_answered,
         correct_count = v_correct,
         score_pct = v_score,
         xp_earned = v_points,
         completed_at = now()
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

  -- XP + daily streak (kept server-side only).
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
