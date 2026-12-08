-- =============================================================================
-- HSK 3.0 platform - schema
-- Migration: 0001_schema.sql
--
-- Run order: 0001_schema.sql -> 0002_rls.sql -> 0003_functions.sql
-- All security decisions live in 0002/0003. This file only defines structures.
-- =============================================================================

create extension if not exists pgcrypto;  -- gen_random_uuid()
create extension if not exists citext;     -- case-insensitive usernames

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum ('teacher', 'student');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, holds role and teacher/student relation
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  role             public.app_role not null default 'student',
  username         citext not null unique,
  display_name     text,
  -- For students: the teacher who owns the account.
  teacher_id       uuid references public.profiles (id) on delete set null,
  xp_total         integer not null default 0 check (xp_total >= 0),
  streak_days      integer not null default 0 check (streak_days >= 0),
  last_activity_on date,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint profiles_username_len check (char_length(username::text) between 3 and 64),
  -- A teacher must not point at another teacher as their "owner".
  constraint profiles_teacher_not_self check (teacher_id is null or teacher_id <> id)
);

create index if not exists profiles_teacher_idx on public.profiles (teacher_id);
create index if not exists profiles_role_idx on public.profiles (role);

comment on table public.profiles is
  'Application profile. Role is immutable for clients: only service_role may change it.';

-- ---------------------------------------------------------------------------
-- device_sessions: max N browsers per account (2 students / 5 teachers)
-- ---------------------------------------------------------------------------
create table if not exists public.device_sessions (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  device_id     text not null,
  label         text,
  user_agent    text,
  is_active     boolean not null default true,
  first_seen_at timestamptz not null default now(),
  last_seen_at  timestamptz not null default now(),
  revoked_at    timestamptz,
  revoked_by    uuid references public.profiles (id) on delete set null,
  constraint device_sessions_device_id_len check (char_length(device_id) between 8 and 128),
  constraint device_sessions_unique_user_device unique (user_id, device_id)
);

create index if not exists device_sessions_active_idx
  on public.device_sessions (user_id)
  where is_active and revoked_at is null;

-- Audit trail of device login decisions (useful when a student claims they
-- were blocked unfairly).
create table if not exists public.device_login_attempts (
  id         bigserial primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  device_id  text not null,
  outcome    text not null check (outcome in ('granted', 'rejected', 'revoked', 'reset')),
  reason     text,
  created_at timestamptz not null default now()
);

create index if not exists device_login_attempts_user_idx
  on public.device_login_attempts (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Content: courses -> lessons -> exercises (+ protected answer keys)
-- ---------------------------------------------------------------------------
create table if not exists public.courses (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  level          smallint not null check (level between 1 and 9),
  title_ru       text not null,
  title_zh       text not null,
  subtitle_ru    text,
  subtitle_zh    text,
  description_ru text,
  description_zh text,
  textbook       text,
  is_published   boolean not null default true,
  created_by     uuid references public.profiles (id) on delete set null,
  created_at     timestamptz not null default now()
);

create table if not exists public.lessons (
  id           uuid primary key default gen_random_uuid(),
  course_id    uuid not null references public.courses (id) on delete cascade,
  ordinal      integer not null check (ordinal > 0),
  title_ru     text not null,
  title_zh     text not null,
  focus_hanzi  text,
  summary_ru   text,
  summary_zh   text,
  is_published boolean not null default true,
  created_at   timestamptz not null default now(),
  unique (course_id, ordinal)
);

create index if not exists lessons_course_idx on public.lessons (course_id, ordinal);

-- Module B placeholder: video metadata only, never the binary itself.
create table if not exists public.lesson_contents (
  lesson_id  uuid primary key references public.lessons (id) on delete cascade,
  video      jsonb not null default '{}'::jsonb,
  version    integer not null default 1,
  updated_at timestamptz not null default now()
);

-- Public, answer-free exercise payload.
create table if not exists public.exercises (
  id         uuid primary key default gen_random_uuid(),
  lesson_id  uuid not null references public.lessons (id) on delete cascade,
  module     text not null check (module in ('preview', 'review', 'exam')),
  ordinal    integer not null check (ordinal > 0),
  type       text not null check (type in ('intro', 'choice', 'tone', 'match', 'order', 'input', 'speech')),
  prompt     jsonb not null default '{}'::jsonb,
  options    jsonb not null default '[]'::jsonb,
  media      jsonb not null default '{}'::jsonb,
  points     integer not null default 10 check (points between 0 and 100),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  unique (lesson_id, module, ordinal)
);

create index if not exists exercises_lesson_module_idx
  on public.exercises (lesson_id, module, ordinal) where is_active;

-- Protected answer keys. RLS is enabled with NO policies, so `anon` and
-- `authenticated` can never read it. Only service_role (Edge Functions) can.
create table if not exists public.exercise_keys (
  exercise_id     uuid primary key references public.exercises (id) on delete cascade,
  answer          jsonb not null,
  explanation_ru  text,
  explanation_zh  text,
  updated_at      timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Assignments
-- ---------------------------------------------------------------------------
create table if not exists public.student_courses (
  id          uuid primary key default gen_random_uuid(),
  student_id  uuid not null references public.profiles (id) on delete cascade,
  course_id   uuid not null references public.courses (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  unique (student_id, course_id)
);

create index if not exists student_courses_student_idx on public.student_courses (student_id);
create index if not exists student_courses_course_idx on public.student_courses (course_id);

-- ---------------------------------------------------------------------------
-- Progress & results
-- ---------------------------------------------------------------------------
create table if not exists public.lesson_progress (
  id             uuid primary key default gen_random_uuid(),
  student_id     uuid not null references public.profiles (id) on delete cascade,
  lesson_id      uuid not null references public.lessons (id) on delete cascade,
  module         text not null check (module in ('preview', 'video', 'review', 'exam')),
  status         text not null default 'in_progress'
                 check (status in ('not_started', 'in_progress', 'completed')),
  completion_pct smallint not null default 0 check (completion_pct between 0 and 100),
  xp_earned      integer not null default 0,
  best_score     numeric(5, 2),
  attempts_count integer not null default 0,
  started_at     timestamptz not null default now(),
  completed_at   timestamptz,
  unique (student_id, lesson_id, module)
);

create index if not exists lesson_progress_student_idx on public.lesson_progress (student_id);

create table if not exists public.exercise_attempts (
  id              uuid primary key default gen_random_uuid(),
  student_id      uuid not null references public.profiles (id) on delete cascade,
  lesson_id       uuid not null references public.lessons (id) on delete cascade,
  module          text not null check (module in ('preview', 'review', 'exam')),
  attempt_no      integer not null default 1 check (attempt_no > 0),
  status          text not null default 'in_progress'
                  check (status in ('in_progress', 'completed', 'abandoned')),
  total_questions integer not null default 0,
  answered_count  integer not null default 0,
  correct_count   integer not null default 0,
  score_pct       numeric(5, 2),
  xp_earned       integer not null default 0,
  device_id       text,
  started_at      timestamptz not null default now(),
  completed_at    timestamptz,
  unique (student_id, lesson_id, module, attempt_no)
);

create index if not exists exercise_attempts_student_idx
  on public.exercise_attempts (student_id, module, started_at desc);
create index if not exists exercise_attempts_lesson_idx on public.exercise_attempts (lesson_id);

create table if not exists public.exercise_answers (
  id               uuid primary key default gen_random_uuid(),
  attempt_id       uuid not null references public.exercise_attempts (id) on delete cascade,
  exercise_id      uuid not null references public.exercises (id) on delete cascade,
  student_id       uuid not null references public.profiles (id) on delete cascade,
  submitted_answer jsonb not null default '{}'::jsonb,
  is_correct       boolean not null default false,
  points_awarded   integer not null default 0,
  feedback         jsonb not null default '{}'::jsonb,
  answered_at      timestamptz not null default now(),
  unique (attempt_id, exercise_id)
);

create index if not exists exercise_answers_student_idx
  on public.exercise_answers (student_id, answered_at desc);
create index if not exists exercise_answers_attempt_idx on public.exercise_answers (attempt_id);

create table if not exists public.learning_events (
  id         bigserial primary key,
  student_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id  uuid references public.lessons (id) on delete set null,
  event_type text not null,
  payload    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists learning_events_student_idx
  on public.learning_events (student_id, created_at desc);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists profiles_touch on public.profiles;
create trigger profiles_touch before update on public.profiles
for each row execute function public.touch_updated_at();

drop trigger if exists exercise_keys_touch on public.exercise_keys;
create trigger exercise_keys_touch before update on public.exercise_keys
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Auto-create a profile whenever an auth user is created.
-- The Edge Function passes username / role / teacher_id in user metadata.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_username citext;
  v_role     public.app_role := 'student';
  v_teacher  uuid;
  v_display  text;
begin
  v_username := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'username'), ''),
    split_part(coalesce(new.email, 'user'), '@', 1)
  )::citext;

  if (new.raw_user_meta_data ->> 'role') = 'teacher' then
    v_role := 'teacher';
  end if;

  begin
    v_teacher := nullif(new.raw_user_meta_data ->> 'teacher_id', '')::uuid;
  exception when others then
    v_teacher := null;
  end;

  v_display := nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');

  insert into public.profiles (id, role, username, display_name, teacher_id)
  values (new.id, v_role, v_username, v_display, v_teacher)
  on conflict (id) do nothing;

  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
