/**
 * Student-facing course queries.
 *
 * All filtering is done by Row Level Security. The client never adds
 * `.eq('student_id', ...)` as a security measure - it is only used where it
 * makes the query cheaper. A student cannot read an unassigned course even by
 * calling the API directly.
 */
import { requireSupabaseClient } from './client.js'
import { pinyinVisibleForLevel } from '../../lib/lessonAccess.js'

function fail(context, error) {
  // eslint-disable-next-line no-console
  console.error(`[courses] ${context}`, error)
  const err = new Error(error?.message || `Не удалось выполнить запрос / 查询失败 (${context})`)
  err.code = error?.code
  err.hint = error?.hint
  throw err
}

/** Courses assigned to the signed-in student, with lesson counts. */
export async function listMyCourses() {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('student_courses')
    .select(
      `assigned_at,
       course:courses (
         id, code, level, title_ru, title_en, title_zh, subtitle_ru, subtitle_en, subtitle_zh,
         description_ru, description_en, description_zh, textbook,
         lessons (id, ordinal)
       )`,
    )
    .order('assigned_at', { ascending: false })

  if (error) fail('listMyCourses', error)
  return (data || [])
    .filter((row) => row.course)
    .map((row) => ({
      ...row.course,
      assigned_at: row.assigned_at,
      lesson_count: (row.course.lessons || []).length,
    }))
}

/** A course with its lessons (RLS returns nothing if it is not assigned). */
export async function getCourse(courseId) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('courses')
    .select(
      `id, code, level, title_ru, title_en, title_zh, subtitle_ru, subtitle_en, subtitle_zh,
       description_ru, description_en, description_zh, textbook,
       lessons (id, course_id, ordinal, title_ru, title_en, title_zh, focus_hanzi, summary_ru, summary_en, summary_zh)`,
    )
    .eq('id', courseId)
    .maybeSingle()

  if (error) fail('getCourse', error)
  if (!data) return null
  return {
    ...data,
    lessons: (data.lessons || []).slice().sort((a, b) => a.ordinal - b.ordinal),
  }
}

/** A lesson plus its public content. Correct answers are never included. */
export async function getLesson(lessonId) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('lessons')
    .select(
      `id, course_id, ordinal, title_ru, title_en, title_zh, focus_hanzi, summary_ru, summary_en, summary_zh,
       course:courses (id, code, level, title_ru, title_en, title_zh),
       contents:lesson_contents (video, version, updated_at)`,
    )
    .eq('id', lessonId)
    .maybeSingle()

  if (error) fail('getLesson', error)
  if (!data) return null

  const contents = Array.isArray(data.contents) ? data.contents[0] : data.contents
  return { ...data, video: contents?.video ?? {}, content_version: contents?.version ?? 1 }
}

/**
 * Public exercise payload for a module.
 * `exercise_keys` is a separate, completely protected table: it has RLS
 * enabled and no policy, so `authenticated` cannot read it at all.
 */
export async function listExercises(lessonId, module, courseLevel = null) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('exercises')
    .select('id, lesson_id, module, ordinal, type, prompt, options, media, points')
    .eq('lesson_id', lessonId)
    .eq('module', module)
    .eq('is_active', true)
    .order('ordinal', { ascending: true })

  if (error) fail('listExercises', error)
  // The pinyin-composition card belongs to the HSK 1/2 pronunciation stage.
  // HSK 3+ links must not show this module. Other skill content is unaffected.
  if (!pinyinVisibleForLevel(courseLevel)) {
    return (data || []).filter((exercise) => exercise.type !== 'pinyin')
  }
  return data || []
}
