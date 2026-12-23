/**
 * Teacher-side data access.
 *
 * Every query relies on RLS: a teacher can only read rows that belong to
 * students whose `teacher_id` points at them. Sensitive mutations (account
 * creation, device reset) are performed by Edge Functions with the
 * service_role key, never directly from the browser.
 */
import { requireSupabaseClient } from './client.js'
import { callFunction } from './functions.js'
import { currentUserId } from './progress.js'
import { detectRoute } from '../../i18n/index.jsx'

function fail(context, error) {
  // eslint-disable-next-line no-console
  console.error(`[teacher] ${context}`, error)
  const err = new Error(error?.message || `Не удалось загрузить данные / 无法加载数据 (${context})`)
  err.code = error?.code
  throw err
}

/** The current entry link is the fixed track for student accounts. */
function activeTrack() {
  if (typeof window === 'undefined') return 'ru'
  return detectRoute(window.location.pathname).locale
}

/** Students owned by the signed-in teacher on the current link, with attempt counters. */
export async function listStudents(track = activeTrack()) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('profiles')
    .select(
      `id, username, display_name, role, locale, xp_total, streak_days, last_activity_on, created_at,
       attempts:exercise_attempts (id, module, status, score_pct, completed_at)`,
    )
    .eq('role', 'student')
    .eq('locale', track)
    .order('created_at', { ascending: false })

  if (error) fail('listStudents', error)

  return (data || []).map((s) => {
    const attempts = s.attempts || []
    const completed = attempts.filter((a) => a.status === 'completed')
    const review = completed.filter((a) => a.module === 'review' || a.module === 'exam')
    const avg =
      review.length > 0 ? review.reduce((sum, a) => sum + Number(a.score_pct || 0), 0) / review.length : null
    return {
      id: s.id,
      username: s.username,
      display_name: s.display_name,
      locale: s.locale ?? 'ru',
      xp_total: s.xp_total,
      streak_days: s.streak_days,
      last_activity_on: s.last_activity_on,
      created_at: s.created_at,
      attempt_count: completed.length,
      average_score: avg === null ? null : Math.round(avg * 10) / 10,
      last_attempt_at: completed
        .map((a) => a.completed_at)
        .filter(Boolean)
        .sort()
        .pop() || null,
    }
  })
}

/** All published courses (teachers see them regardless of assignment). */
export async function listAllCourses() {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('courses')
    .select('id, code, level, title_ru, title_en, title_zh, subtitle_ru, subtitle_en, subtitle_zh, textbook, is_published, lessons(id)')
    .order('level', { ascending: true })
    .order('code', { ascending: true })

  if (error) fail('listAllCourses', error)
  return (data || []).map((c) => ({ ...c, lesson_count: (c.lessons || []).length }))
}

/** Course assignments for every student of this teacher. */
export async function listAssignments() {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('student_courses')
    .select('id, student_id, course_id, assigned_at, course:courses (id, title_ru, title_zh)')
    .order('assigned_at', { ascending: false })

  if (error) fail('listAssignments', error)
  return data || []
}

/** Replace the assignment set of one student (idempotent). */
export async function setStudentCourses(studentId, courseIds) {
  const supabase = requireSupabaseClient()
  const teacherId = await currentUserId()

  const { error: delError } = await supabase.from('student_courses').delete().eq('student_id', studentId)
  if (delError) fail('setStudentCourses/delete', delError)

  if (!courseIds.length) return

  const rows = courseIds.map((courseId) => ({
    student_id: studentId,
    course_id: courseId,
    assigned_by: teacherId,
  }))
  const { error } = await supabase.from('student_courses').insert(rows)
  if (error) fail('setStudentCourses/insert', error)
}

/** Create a student account through the protected Edge Function. */
export async function createStudent({ username, password, displayName, courseIds = [], track = activeTrack() }) {
  const data = await callFunction('create-student', {
    username,
    password,
    display_name: displayName || null,
    course_ids: courseIds,
    track: track === 'en' ? 'en' : 'ru',
  })
  return data.student
}

/** Update display name and/or password of a student. */
export async function updateStudent(studentId, { displayName, password }) {
  const data = await callFunction('create-student', {
    action: 'update',
    student_id: studentId,
    display_name: displayName,
    password,
  })
  return data.student
}

/** Permanently delete a student owned by the signed-in teacher. */
export async function deleteStudent(studentId, confirmUsername) {
  const data = await callFunction('delete-student', {
    student_id: studentId,
    confirm_username: confirmUsername,
  })
  return data.deleted
}

/** Revoke every device binding of a student (teacher only). */
export async function resetStudentDevices(studentId) {
  return callFunction('register-device', { action: 'reset', student_id: studentId })
}

/** Device sessions of one student. */
export async function listStudentDevices(studentId) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('device_sessions')
    .select('id, device_id, label, user_agent, is_active, first_seen_at, last_seen_at, revoked_at')
    .eq('user_id', studentId)
    .order('last_seen_at', { ascending: false })

  if (error) fail('listStudentDevices', error)
  return data || []
}

/** Progress rows of one student. */
export async function listStudentProgress(studentId) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('lesson_progress')
    .select(
      `id, lesson_id, module, status, completion_pct, xp_earned, best_score, attempts_count,
       started_at, completed_at,
       lesson:lessons (id, ordinal, title_ru, title_en, title_zh, course:courses (id, code, title_ru, title_en, title_zh))`,
    )
    .eq('student_id', studentId)
    .order('started_at', { ascending: false })

  if (error) fail('listStudentProgress', error)
  return data || []
}

/** Completed attempts of one student. */
export async function listStudentAttempts(studentId, { limit = 100 } = {}) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('exercise_attempts')
    .select(
      `id, lesson_id, module, attempt_no, status, total_questions, answered_count, correct_count,
       score_pct, xp_earned, started_at, completed_at, device_id,
       lesson:lessons (id, ordinal, title_ru, title_en, title_zh, course:courses (id, code, title_ru, title_en, title_zh))`,
    )
    .eq('student_id', studentId)
    .order('started_at', { ascending: false })
    .limit(limit)

  if (error) fail('listStudentAttempts', error)
  return data || []
}

/** Recent learning events of one student (audit trail for teachers). */
export async function listStudentEvents(studentId, { limit = 40 } = {}) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('learning_events')
    .select('id, lesson_id, event_type, payload, created_at')
    .eq('student_id', studentId)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) fail('listStudentEvents', error)
  return data || []
}

/** Per-question answers of one attempt (for the grading detail view). */
export async function getAttemptDetail(attemptId) {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('exercise_attempts')
    .select(
      `id, student_id, lesson_id, module, attempt_no, status, total_questions, answered_count,
       correct_count, score_pct, xp_earned, started_at, completed_at,
       student:profiles (id, username, display_name),
       lesson:lessons (id, ordinal, title_ru, title_en, title_zh, course:courses (id, code, title_ru, title_en, title_zh)),
       answers:exercise_answers (
         id, exercise_id, submitted_answer, is_correct, points_awarded, feedback, answered_at,
         exercise:exercises (id, ordinal, type, prompt, options)
       )`,
    )
    .eq('id', attemptId)
    .maybeSingle()

  if (error) fail('getAttemptDetail', error)
  return data
}
