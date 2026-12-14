-- =============================================================================
-- HSK 3.0 platform - localized course / lesson titles
-- Migration: 0006_content_i18n.sql
--
-- With the new textbook the content itself is bilingual (Chinese + English) and
-- the Russian track is served from the same rows. Titles and summaries therefore
-- need an English column; Russian keeps using the existing *_ru columns.
-- =============================================================================

alter table public.courses add column if not exists title_en text;
alter table public.courses add column if not exists subtitle_en text;
alter table public.courses add column if not exists description_en text;

alter table public.lessons add column if not exists title_en text;
alter table public.lessons add column if not exists summary_en text;

comment on column public.courses.title_en is 'English title shown on the /en track (falls back to title_ru).';
comment on column public.lessons.title_en is 'English lesson title shown on the /en track.';
comment on column public.lessons.summary_en is 'English lesson summary shown on the /en track.';
