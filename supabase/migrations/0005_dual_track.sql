-- =============================================================================
-- HSK 3.0 platform - dual track (RU / EN)
-- Migration: 0005_dual_track.sql
--
-- The platform serves two audiences from ONE database and ONE exercise set:
--   /ru  -> Russian-speaking learners
--   /en  -> English-speaking learners
--
-- Only presentation differs. Two small additions are needed:
--   * profiles.locale        - which entry link the student uses (informational,
--                              shown to the teacher; accounts are shared)
--   * exercise_keys.explanation_en - English explanation next to the Russian one
-- =============================================================================

alter table public.profiles
  add column if not exists locale text not null default 'ru';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'profiles_locale_check'
  ) then
    alter table public.profiles
      add constraint profiles_locale_check check (locale in ('ru', 'en'));
  end if;
end $$;

alter table public.exercise_keys
  add column if not exists explanation_en text;

comment on column public.profiles.locale is
  'Entry track the student uses (ru = Russian UI, en = English UI). Accounts are shared across both links.';
comment on column public.exercise_keys.explanation_en is
  'English explanation shown on the /en track. Falls back to explanation_ru when empty.';
