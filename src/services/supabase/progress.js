/**
 * Progress and result queries (students see their own, teachers see their
 * students' - both enforced by RLS).
 */
import { requireSupabaseClient } from './client.js'

function fail(context, error) {
  // eslint-disable-next-line no-console
  console.error(`[progress] ${context}`, error)
  const err = new Error(error?.message || `Не удалось загрузить прогресс / 无法加载进度 (${context})`)
  err.code = error?.code
  throw err
}

/** lesson_progress rows for the current student, optionally for one course. */
export async function listMyProgress(courseId = null) {
  const supabase = requireSupabaseClient()
  let query = supabase
    .from('lesson_progress')
    .select(
      `id, lesson_id, module, status, completion_pct, xp_earned, best_score,
       attempts_count, started_at, completed_at,
       lesson:lessons (id, course_id, ordinal, title_ru, title_en, title_zh)`,
    )
    .order('started_at', { ascending: false })

  const { data, error } = await query
  if (error) fail('listMyProgress', error)
  // Filtering on an embedded resource requires `!inner` joins in PostgREST,
  // so the (small) course filter is applied on the client instead.
  const rows = data || []
  return courseId ? rows.filter((row) => row.lesson?.course_id === courseId) : rows
}

/** Aggregated results for the student's own "grades" page. */
export async function listMyAttempts({ limit = 50 } = {}) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('exercise_attempts')
    .select(
      `id, lesson_id, module, attempt_no, status, total_questions, answered_count,
       correct_count, score_pct, xp_earned, started_at, completed_at,
       lesson:lessons (id, ordinal, title_ru, title_en, title_zh,
         course:courses (id, code, title_ru, title_en, title_zh))`,
    )
    .eq('student_id', (await currentUserId()))
    .order('started_at', { ascending: false })
    .limit(limit)

  if (error) fail('listMyAttempts', error)
  return data || []
}

/** One attempt plus every answer (used for the result review screen). */
export async function getAttempt(attemptId) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('exercise_attempts')
    .select(
      `id, student_id, lesson_id, module, attempt_no, status, total_questions,
       answered_count, correct_count, score_pct, xp_earned, started_at, completed_at,
       lesson:lessons (id, ordinal, title_ru, title_en, title_zh, course:courses (id, code, title_ru, title_en, title_zh)),
       answers:exercise_answers (
         id, exercise_id, submitted_answer, is_correct, points_awarded, feedback, answered_at,
         exercise:exercises (id, ordinal, type, prompt, options)
       )`,
    )
    .eq('id', attemptId)
    .maybeSingle()

  if (error) fail('getAttempt', error)
  return data
}

/** XP / streak / activity summary for the student dashboard. */
export async function getMySummary() {
  const supabase = requireSupabaseClient()
  const uid = await currentUserId()

  const [profileRes, progressRes, attemptsRes, eventsRes] = await Promise.all([
    supabase.from('profiles').select('xp_total, streak_days, last_activity_on').eq('id', uid).maybeSingle(),
    supabase.from('lesson_progress').select('module, status, completion_pct').eq('student_id', uid),
    supabase
      .from('exercise_attempts')
      .select('module, score_pct, completed_at')
      .eq('student_id', uid)
      .eq('status', 'completed')
      .order('completed_at', { ascending: false })
      .limit(30),
    supabase
      .from('learning_events')
      .select('event_type, created_at')
      .eq('student_id', uid)
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  if (profileRes.error) fail('getMySummary/profile', profileRes.error)
  if (progressRes.error) fail('getMySummary/progress', progressRes.error)
  if (attemptsRes.error) fail('getMySummary/attempts', attemptsRes.error)
  if (eventsRes.error) fail('getMySummary/events', eventsRes.error)

  const progress = progressRes.data || []
  const attempts = attemptsRes.data || []
  const reviewAttempts = attempts.filter((a) => a.module === 'review' || a.module === 'exam')
  const avg =
    reviewAttempts.length > 0
      ? reviewAttempts.reduce((sum, a) => sum + Number(a.score_pct || 0), 0) / reviewAttempts.length
      : 0

  return {
    xp: profileRes.data?.xp_total ?? 0,
    streak: profileRes.data?.streak_days ?? 0,
    lastActivity: profileRes.data?.last_activity_on ?? null,
    previewCompleted: progress.filter((p) => p.module === 'preview' && p.status === 'completed').length,
    reviewCompleted: progress.filter((p) => p.module === 'review' && p.status === 'completed').length,
    modulesStarted: progress.length,
    averageScore: Math.round(avg * 10) / 10,
    recentAttempts: attempts.slice(0, 5),
  }
}

/** Reads the current user id from the cached session (no network round trip). */
async function currentUserId() {
  const supabase = requireSupabaseClient()
  const { data } = await supabase.auth.getUser()
  return data?.user?.id ?? null
}

export { currentUserId }
