-- =============================================================================
-- HSK 3.0 platform - resume an open attempt instead of replacing it
-- Migration: 0004_resume_attempt.sql
--
-- Why: `app_start_attempt` used to abandon any in-progress attempt and always
-- create a new one. Two concurrent `start` calls (React StrictMode mounts the
-- runner effect twice, or the user double-clicks / refreshes) therefore
-- produced two attempts: the client could hold the id of the abandoned one and
-- receive 409 ATTEMPT_CLOSED for every answer.
--
-- New behaviour: an open attempt for (student, lesson, module) is RESUMED.
-- Creation and resumption are serialised with an advisory lock, so a race can
-- never create two open attempts.
--
-- Supersedes the version shipped in 0003_functions.sql.
-- =============================================================================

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

  -- Serialise concurrent starts for the same student + lesson + module.
  perform pg_advisory_xact_lock(
    hashtextextended('attempt:' || p_student_id::text || ':' || p_lesson_id::text || ':' || p_module, 0)
  );

  -- 1. Resume an existing open attempt (refresh, double click, StrictMode).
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

  -- 2. Otherwise create a fresh attempt.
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
