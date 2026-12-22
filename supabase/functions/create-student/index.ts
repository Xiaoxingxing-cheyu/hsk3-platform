/**
 * Edge Function: create-student
 *
 * Creates or updates a student account. Only teachers may call it, and a
 * teacher can only manage their own students.
 *
 * The browser never sees the service_role key. The auth user is created with
 * the Admin API, the profile row is produced by the `on_auth_user_created`
 * trigger, and the teacher/student link is stored in user metadata.
 */
import { adminClient, getCaller } from '../_shared/clients.ts'
import { fail, ok, preflight, readJson } from '../_shared/http.ts'

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/
const EMAIL_DOMAIN = Deno.env.get('STUDENT_EMAIL_DOMAIN') ?? 'hsk3.local'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req)
  if (req.method !== 'POST') return fail(req, 'METHOD_NOT_ALLOWED', 'POST only', 405)

  const caller = await getCaller(req)
  if (!caller) return fail(req, 'UNAUTHORIZED', 'Требуется вход / 需要登录', 401)
  if (caller.role !== 'teacher') {
    return fail(req, 'FORBIDDEN', 'Только преподаватель может создавать студентов / 仅教师可创建学生', 403)
  }

  const body = await readJson(req)
  const action = String(body.action ?? 'create')
  const admin = adminClient()

  // ---- update an existing student ---------------------------------------
  if (action === 'update') {
    const studentId = String(body.student_id ?? '')
    if (!studentId) return fail(req, 'INVALID_REQUEST', 'student_id is required', 400)

    const { data: profile } = await admin
      .from('profiles')
      .select('id, role, teacher_id, username')
      .eq('id', studentId)
      .maybeSingle()

    if (!profile || profile.role !== 'student' || profile.teacher_id !== caller.user.id) {
      return fail(req, 'FORBIDDEN', 'Студент не принадлежит вам / 该学生不属于您', 403)
    }

    const displayName = body.display_name ? String(body.display_name).trim().slice(0, 120) : null
    if (displayName !== null) {
      const { error } = await admin.from('profiles').update({ display_name: displayName }).eq('id', studentId)
      if (error) return fail(req, 'UPDATE_FAILED', error.message, 500)
    }

    const password = body.password ? String(body.password) : ''
    if (password) {
      if (password.length < 6) {
        return fail(req, 'WEAK_PASSWORD', 'Пароль минимум 6 символов / 密码至少 6 位', 400)
      }
      const { error } = await admin.auth.admin.updateUserById(studentId, { password })
      if (error) return fail(req, 'UPDATE_FAILED', error.message, 500)
    }

    return ok(req, { student: { id: studentId, username: profile.username, display_name: displayName } })
  }

  // ---- create a new student ---------------------------------------------
  const username = String(body.username ?? '').trim().toLowerCase()
  const password = String(body.password ?? '')
  const displayName = body.display_name ? String(body.display_name).trim().slice(0, 120) : null
  const track = body.track === 'en' ? 'en' : 'ru'
  const courseIds: string[] = Array.isArray(body.course_ids) ? body.course_ids.map(String) : []

  if (!USERNAME_RE.test(username)) {
    return fail(
      req,
      'INVALID_USERNAME',
      'Логин: 3–32 символа, строчные латинские буквы, цифры, точка, дефис / 用户名需 3–32 位小写字母、数字、点或连字符',
      400,
    )
  }
  if (password.length < 6) {
    return fail(req, 'WEAK_PASSWORD', 'Пароль минимум 6 символов / 密码至少 6 位', 400)
  }

  // Pre-check for a friendly error instead of a raw unique-violation.
  const { data: existing } = await admin
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle()

  if (existing) {
    return fail(req, 'USERNAME_TAKEN', 'Логин уже занят / 该用户名已被使用', 409)
  }

  const email = `${username}@${EMAIL_DOMAIN}`
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      username,
      role: 'student',
      teacher_id: caller.user.id,
      display_name: displayName ?? username,
      locale: track,
    },
  })

  if (createError || !created?.user) {
    const message = createError?.message ?? 'createUser failed'
    if (/already|exists|duplicate/i.test(message)) {
      return fail(req, 'USERNAME_TAKEN', 'Логин уже занят / 该用户名已被使用', 409)
    }
    console.error('createUser failed', createError)
    return fail(req, 'CREATE_FAILED', message, 500)
  }

  const studentId = created.user.id

  // The account is permanently tied to one learning track. The trigger creates
  // a profile with the default locale, so apply the selected track explicitly.
  const { error: trackError } = await admin
    .from('profiles')
    .update({ locale: track })
    .eq('id', studentId)
  if (trackError) {
    console.error('could not set student track', trackError)
    return fail(req, 'TRACK_UPDATE_FAILED', trackError.message, 500)
  }

  // Assign initial courses (validated to exist and be published).
  if (courseIds.length > 0) {
    const { data: courses } = await admin
      .from('courses')
      .select('id')
      .in('id', courseIds)
      .eq('is_published', true)

    const valid = (courses ?? []).map((c) => c.id)
    if (valid.length > 0) {
      const { error: assignError } = await admin.from('student_courses').insert(
        valid.map((courseId) => ({
          student_id: studentId,
          course_id: courseId,
          assigned_by: caller.user.id,
        })),
      )
      if (assignError) console.error('assign initial courses failed', assignError)
    }
  }

  return ok(req, {
    student: {
      id: studentId,
      username,
      display_name: displayName ?? username,
      track,
      assigned_courses: courseIds.length,
    },
  })
})
