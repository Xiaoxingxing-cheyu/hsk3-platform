-- =============================================================================
-- HSK 3.0 platform - Row Level Security
-- Migration: 0002_rls.sql
--
-- Model
--   teacher : owns a set of students (profiles.teacher_id), manages their
--             assignments and reads their progress/results.
--   student : reads only assigned, published content + their own records.
--             Every student read additionally requires an ACTIVE device
--             session matching the `x-device-id` request header. A third
--             browser therefore cannot read course data even with a valid JWT.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Request context helpers
-- ---------------------------------------------------------------------------
create or replace function public.request_device_id()
returns text
language plpgsql
stable
as $$
declare
  raw text;
begin
  raw := current_setting('request.headers', true);
  if raw is null or raw = '' then
    return null;
  end if;
  begin
    return nullif(raw::jsonb ->> 'x-device-id', '');
  exception when others then
    return null;
  end;
end $$;

comment on function public.request_device_id() is
  'Device id sent by the browser in the x-device-id header (set by supabase-js global headers).';

create or replace function public.has_active_device()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.device_sessions ds
    where ds.user_id = auth.uid()
      and ds.is_active
      and ds.revoked_at is null
      and ds.device_id = public.request_device_id()
      -- Stale bindings expire after 120 days so slots are not lost forever.
      and ds.last_seen_at > now() - interval '120 days'
  );
$$;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.role = 'teacher'
  );
$$;

create or replace function public.owns_student(p_student uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_student
      and p.role = 'student'
      and p.teacher_id = auth.uid()
  );
$$;

create or replace function public.can_access_course(p_course uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.student_courses sc
    join public.courses c on c.id = sc.course_id
    where sc.student_id = auth.uid()
      and sc.course_id = p_course
      and c.is_published
  );
$$;

create or replace function public.can_access_lesson(p_lesson uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.lessons l
    join public.courses c on c.id = l.course_id
    where l.id = p_lesson
      and l.is_published
      and c.is_published
      and exists (
        select 1 from public.student_courses sc
        where sc.student_id = auth.uid() and sc.course_id = l.course_id
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.device_sessions       enable row level security;
alter table public.device_login_attempts enable row level security;
alter table public.courses               enable row level security;
alter table public.lessons               enable row level security;
alter table public.lesson_contents       enable row level security;
alter table public.exercises             enable row level security;
alter table public.exercise_keys         enable row level security;
alter table public.student_courses       enable row level security;
alter table public.lesson_progress       enable row level security;
alter table public.exercise_attempts     enable row level security;
alter table public.exercise_answers      enable row level security;
alter table public.learning_events       enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
for select to authenticated
using (
  id = auth.uid()
  or (public.is_teacher() and teacher_id = auth.uid())
);

drop policy if exists profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

-- Column level security: a user can only ever change their display name.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;

-- Defence in depth: even with a crafted request the role cannot change.
-- NOTE: this function must NOT be SECURITY DEFINER. Inside a SECURITY DEFINER
-- function `current_user` becomes the function owner, which would make every
-- caller look like a superuser and silently disable the checks below.
create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
as $$
begin
  -- Server-side paths (role `service_role` of Edge Functions, or
  -- SECURITY DEFINER functions owned by postgres such as
  -- app_finalize_attempt) are allowed to maintain these columns.
  -- Browser requests run as `authenticated` and are rejected below.
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'profiles.role is immutable' using errcode = '42501';
  end if;
  if new.teacher_id is distinct from old.teacher_id then
    raise exception 'profiles.teacher_id is immutable' using errcode = '42501';
  end if;
  if new.xp_total is distinct from old.xp_total
     or new.streak_days is distinct from old.streak_days
     or new.last_activity_on is distinct from old.last_activity_on then
    raise exception 'learning statistics are server-managed' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
before update on public.profiles
for each row execute function public.protect_profile_columns();

-- ---------------------------------------------------------------------------
-- device_sessions / device_login_attempts (read-only for clients)
-- ---------------------------------------------------------------------------
drop policy if exists device_sessions_select on public.device_sessions;
create policy device_sessions_select on public.device_sessions
for select to authenticated
using (
  user_id = auth.uid()
  or (public.is_teacher() and public.owns_student(user_id))
);

drop policy if exists device_login_attempts_select on public.device_login_attempts;
create policy device_login_attempts_select on public.device_login_attempts
for select to authenticated
using (
  user_id = auth.uid()
  or (public.is_teacher() and public.owns_student(user_id))
);

-- ---------------------------------------------------------------------------
-- courses
-- ---------------------------------------------------------------------------
drop policy if exists courses_select on public.courses;
create policy courses_select on public.courses
for select to authenticated
using (
  public.is_teacher()
  or (
    is_published
    and public.has_active_device()
    and public.can_access_course(id)
  )
);

drop policy if exists courses_insert on public.courses;
create policy courses_insert on public.courses
for insert to authenticated
with check (public.is_teacher());

drop policy if exists courses_update on public.courses;
create policy courses_update on public.courses
for update to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists courses_delete on public.courses;
create policy courses_delete on public.courses
for delete to authenticated
using (public.is_teacher());

-- ---------------------------------------------------------------------------
-- lessons / lesson_contents / exercises
-- ---------------------------------------------------------------------------
drop policy if exists lessons_select on public.lessons;
create policy lessons_select on public.lessons
for select to authenticated
using (
  public.is_teacher()
  or (
    is_published
    and public.has_active_device()
    and public.can_access_lesson(id)
  )
);

drop policy if exists lessons_write on public.lessons;
create policy lessons_write on public.lessons
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists lesson_contents_select on public.lesson_contents;
create policy lesson_contents_select on public.lesson_contents
for select to authenticated
using (
  public.is_teacher()
  or (public.has_active_device() and public.can_access_lesson(lesson_id))
);

drop policy if exists lesson_contents_write on public.lesson_contents;
create policy lesson_contents_write on public.lesson_contents
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

drop policy if exists exercises_select on public.exercises;
create policy exercises_select on public.exercises
for select to authenticated
using (
  public.is_teacher()
  or (
    is_active
    and public.has_active_device()
    and public.can_access_lesson(lesson_id)
  )
);

drop policy if exists exercises_write on public.exercises;
create policy exercises_write on public.exercises
for all to authenticated
using (public.is_teacher())
with check (public.is_teacher());

-- exercise_keys: RLS enabled, NO policies => nobody except service_role.
-- Double protection at the privilege level as well.
revoke all on public.exercise_keys from anon, authenticated;

-- ---------------------------------------------------------------------------
-- assignments
-- ---------------------------------------------------------------------------
drop policy if exists student_courses_select on public.student_courses;
create policy student_courses_select on public.student_courses
for select to authenticated
using (
  (student_id = auth.uid() and public.has_active_device())
  or (public.is_teacher() and public.owns_student(student_id))
);

drop policy if exists student_courses_insert on public.student_courses;
create policy student_courses_insert on public.student_courses
for insert to authenticated
with check (
  public.is_teacher()
  and public.owns_student(student_id)
  and assigned_by = auth.uid()
);

drop policy if exists student_courses_update on public.student_courses;
create policy student_courses_update on public.student_courses
for update to authenticated
using (public.is_teacher() and public.owns_student(student_id))
with check (public.is_teacher() and public.owns_student(student_id));

drop policy if exists student_courses_delete on public.student_courses;
create policy student_courses_delete on public.student_courses
for delete to authenticated
using (public.is_teacher() and public.owns_student(student_id));

-- ---------------------------------------------------------------------------
-- progress / attempts / answers / events: read-only for clients
-- ---------------------------------------------------------------------------
drop policy if exists lesson_progress_select on public.lesson_progress;
create policy lesson_progress_select on public.lesson_progress
for select to authenticated
using (
  (student_id = auth.uid() and public.has_active_device())
  or (public.is_teacher() and public.owns_student(student_id))
);

drop policy if exists exercise_attempts_select on public.exercise_attempts;
create policy exercise_attempts_select on public.exercise_attempts
for select to authenticated
using (
  (student_id = auth.uid() and public.has_active_device())
  or (public.is_teacher() and public.owns_student(student_id))
);

drop policy if exists exercise_answers_select on public.exercise_answers;
create policy exercise_answers_select on public.exercise_answers
for select to authenticated
using (
  (student_id = auth.uid() and public.has_active_device())
  or (public.is_teacher() and public.owns_student(student_id))
);

drop policy if exists learning_events_select on public.learning_events;
create policy learning_events_select on public.learning_events
for select to authenticated
using (
  (student_id = auth.uid() and public.has_active_device())
  or (public.is_teacher() and public.owns_student(student_id))
);

-- No INSERT/UPDATE/DELETE policies for these tables: all writes happen inside
-- Edge Functions that use the service_role key after validating the caller.

-- ---------------------------------------------------------------------------
-- Privileges (explicit, so the platform works regardless of the project-level
-- setting "Grant API access to new tables automatically").
--
-- Supabase normally installs DEFAULT PRIVILEGES giving anon/authenticated/
-- service_role access to tables created later. If that option is disabled at
-- project creation, new tables would have no grants at all and every query
-- would fail with "permission denied". These statements make the schema
-- self-sufficient.
-- ---------------------------------------------------------------------------
grant usage on schema public to anon, authenticated, service_role;

-- Read access is then filtered row by row by the policies above.
grant select on all tables in schema public to authenticated;

-- Content management + course assignment are the only client-side writes.
grant insert, update, delete on
  public.courses,
  public.lessons,
  public.lesson_contents,
  public.exercises,
  public.student_courses
  to authenticated;

-- Backend role used by Edge Functions and the seed script.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- Answer keys are never readable by clients (no policy + no privilege).
revoke all on public.exercise_keys from anon, authenticated;

-- A user may only edit their own display name.
revoke update on public.profiles from authenticated;
grant update (display_name) on public.profiles to authenticated;
