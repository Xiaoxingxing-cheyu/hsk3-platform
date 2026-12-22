-- =============================================================================
-- HSK 3.0 platform — one student account belongs to exactly one track
-- Migration: 0009_single_track_accounts.sql
--
-- Owner decision (17.12.2026):
--   * a student account can sign in only through its own /ru or /en link;
--   * XP, streak, devices, course assignments are therefore per account;
--   * teachers may still use both links and see only the students of the
--     current link in the teacher pages;
--   * ivanov01's existing progress belongs to the English track; the Russian
--     side has no access/data for this account.
--
-- `profiles.locale` now means the fixed learning track for students.  The
-- register-device Edge Function no longer overwrites it, and this migration
-- adds defence-in-depth to the profile column trigger.
-- =============================================================================

update public.profiles
   set locale = 'en'
 where username = 'ivanov01'
   and role = 'student';

-- Old shared-session device slots must not keep ivanov01 logged in on /ru.
delete from public.device_sessions
 where user_id = (
   select id from public.profiles where username = 'ivanov01' and role = 'student'
 );

comment on column public.profiles.locale is
  'For students: fixed learning track (ru or en). One account can only sign in through that link. Teachers may use both links.';

create or replace function public.protect_profile_columns()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;

  if new.role is distinct from old.role then
    raise exception 'profiles.role is immutable' using errcode = '42501';
  end if;
  if new.teacher_id is distinct from old.teacher_id then
    raise exception 'profiles.teacher_id is immutable' using errcode = '42501';
  end if;
  if new.locale is distinct from old.locale then
    raise exception 'profiles.locale is immutable' using errcode = '42501';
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
