-- =============================================================================
-- HSK 3.0 platform - protected server-side operations
-- Migration: 0003_functions.sql
--
-- Every function here is SECURITY DEFINER and callable ONLY by service_role.
-- The Edge Functions validate the caller's JWT, then delegate the atomic part
-- (device quota, attempt numbering, grading totals, XP) to PostgreSQL so that
-- concurrent requests cannot bypass the rules.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Device binding
--
-- Rules: max 2 devices for a student, 5 for a teacher. The profile row is
-- locked with a transaction-scoped advisory lock, so two browsers logging in
-- at the same instant are serialised and can never exceed the quota.
-- `action = 'logout'` releases the slot of the calling device.
-- ---------------------------------------------------------------------------
create or replace function public.app_register_device(
  p_user_id   uuid,
  p_device_id text,
  p_label     text default null,
  p_user_agent text default null,
  p_action    text default 'login'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_role      public.app_role;
  v_limit     integer;
  v_count     integer;
  v_session   public.device_sessions%rowtype;
  v_now       timestamptz := now();
begin
  if p_user_id is null or p_device_id is null or char_length(p_device_id) < 8 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_DEVICE');
  end if;

  -- Serialise all device operations of this user (prevents the 3rd device
  -- race when two logins arrive simultaneously).
  perform pg_advisory_xact_lock(hashtextextended('device:' || p_user_id::text, 0));

  select p.role into v_role from public.profiles p where p.id = p_user_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'PROFILE_NOT_FOUND');
  end if;

  v_limit := case when v_role = 'teacher' then 5 else 2 end;

  -- Logout: free this device's slot.
  if p_action = 'logout' then
    update public.device_sessions
       set is_active = false, revoked_at = v_now, revoked_by = p_user_id
     where user_id = p_user_id and device_id = p_device_id and is_active = true;

    insert into public.device_login_attempts (user_id, device_id, outcome, reason)
    values (p_user_id, p_device_id, 'revoked', 'logout');

    select count(*) into v_count
      from public.device_sessions
     where user_id = p_user_id and is_active and revoked_at is null;

    return jsonb_build_object(
      'ok', true, 'revoked', true, 'bound_count', v_count, 'limit', v_limit
    );
  end if;

  -- Already bound and active: just refresh the heartbeat.
  select * into v_session
    from public.device_sessions ds
   where ds.user_id = p_user_id and ds.device_id = p_device_id;

  if found and v_session.is_active and v_session.revoked_at is null then
    update public.device_sessions
       set last_seen_at = v_now,
           label = coalesce(p_label, label),
           user_agent = coalesce(p_user_agent, user_agent)
     where id = v_session.id;

    insert into public.device_login_attempts (user_id, device_id, outcome)
    values (p_user_id, p_device_id, 'granted');

    select count(*) into v_count
      from public.device_sessions
     where user_id = p_user_id and is_active and revoked_at is null;

    return jsonb_build_object(
      'ok', true, 'status', 'existing', 'device_id', p_device_id,
      'bound_count', v_count, 'limit', v_limit
    );
  end if;

  -- New binding: enforce the quota (stale bindings expire after 120 days).
  select count(*) into v_count
    from public.device_sessions
   where user_id = p_user_id
     and is_active
     and revoked_at is null
     and last_seen_at > now() - interval '120 days';

  if v_count >= v_limit then
    insert into public.device_login_attempts (user_id, device_id, outcome, reason)
    values (p_user_id, p_device_id, 'rejected', 'limit_reached');

    return jsonb_build_object(
      'ok', false, 'code', 'DEVICE_LIMIT',
      'bound_count', v_count, 'limit', v_limit, 'device_id', p_device_id
    );
  end if;

  insert into public.device_sessions
    (user_id, device_id, label, user_agent, is_active, first_seen_at, last_seen_at, revoked_at)
  values
    (p_user_id, p_device_id, p_label, p_user_agent, true, v_now, v_now, null)
  on conflict (user_id, device_id) do update
    set is_active    = true,
        revoked_at   = null,
        revoked_by   = null,
        last_seen_at = v_now,
        label        = coalesce(excluded.label, public.device_sessions.label),
        user_agent   = coalesce(excluded.user_agent, public.device_sessions.user_agent);

  insert into public.device_login_attempts (user_id, device_id, outcome)
  values (p_user_id, p_device_id, 'granted');

  select count(*) into v_count
    from public.device_sessions
   where user_id = p_user_id and is_active and revoked_at is null;

  return jsonb_build_object(
    'ok', true, 'status', 'created', 'device_id', p_device_id,
    'bound_count', v_count, 'limit', v_limit
  );
end $$;

-- ---------------------------------------------------------------------------
-- Teacher reset: revoke every active device of one owned student.
-- The ownership check is done in SQL as well, so a compromised Edge Function
-- token cannot touch students of another teacher.
-- ---------------------------------------------------------------------------
create or replace function public.app_reset_student_devices(
  p_student_id uuid,
  p_actor_id   uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
begin
  if not exists (
    select 1 from public.profiles p
     where p.id = p_student_id
       and p.role = 'student'
       and p.teacher_id = p_actor_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN');
  end if;

  update public.device_sessions
     set is_active = false, revoked_at = now(), revoked_by = p_actor_id
   where user_id = p_student_id and is_active = true;

  get diagnostics v_count = row_count;

  insert into public.device_login_attempts (user_id, device_id, outcome, reason)
  select p_student_id, coalesce(ds.device_id, 'all'), 'reset', 'teacher_reset'
    from (select device_id from public.device_sessions
           where user_id = p_student_id and is_active = false
             and revoked_by = p_actor_id
             and revoked_at > now() - interval '1 minute'
           limit 1) ds;

  return jsonb_build_object('ok', true, 'revoked', v_count);
end $$;

-- ---------------------------------------------------------------------------
-- Attempt lifecycle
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
  v_attempt    public.exercise_attempts%rowtype;
  v_no         integer;
  v_total      integer;
  v_course     uuid;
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

  -- Only graded tasks count: `intro` cards are teaching material, they are
  -- never answered and must not lower the score.
  select count(*) into v_total
    from public.exercises e
   where e.lesson_id = p_lesson_id
     and e.module = p_module
     and e.is_active
     and e.type <> 'intro';

  if v_total = 0 then
    return jsonb_build_object('ok', false, 'code', 'NO_EXERCISES');
  end if;

  -- Abandon dangling attempts so progress statistics stay clean.
  update public.exercise_attempts
     set status = 'abandoned'
   where student_id = p_student_id and lesson_id = p_lesson_id
     and module = p_module and status = 'in_progress';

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
    'started_at', v_attempt.started_at
  );
end $$;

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

  select
    count(*),
    coalesce(sum(case when a.is_correct then 1 else 0 end), 0),
    coalesce(sum(a.points_awarded), 0)
  into v_answered, v_correct, v_points
  from public.exercise_answers a
  where a.attempt_id = p_attempt_id;

  if v_total > 0 then
    v_score := round((v_correct::numeric / v_total) * 100, 2);
  end if;

  v_completed := v_score >= 70;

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

-- ---------------------------------------------------------------------------
-- Privileges: these are server-side only.
-- ---------------------------------------------------------------------------
revoke all on function public.app_register_device(uuid, text, text, text, text) from public;
revoke all on function public.app_reset_student_devices(uuid, uuid) from public;
revoke all on function public.app_start_attempt(uuid, uuid, text, text) from public;
revoke all on function public.app_finalize_attempt(uuid) from public;

revoke all on function public.app_register_device(uuid, text, text, text, text) from anon, authenticated;
revoke all on function public.app_reset_student_devices(uuid, uuid) from anon, authenticated;
revoke all on function public.app_start_attempt(uuid, uuid, text, text) from anon, authenticated;
revoke all on function public.app_finalize_attempt(uuid) from anon, authenticated;

grant execute on function public.app_register_device(uuid, text, text, text, text) to service_role;
grant execute on function public.app_reset_student_devices(uuid, uuid) to service_role;
grant execute on function public.app_start_attempt(uuid, uuid, text, text) to service_role;
grant execute on function public.app_finalize_attempt(uuid) to service_role;
