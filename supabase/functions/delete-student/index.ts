/**
 * Edge Function: delete-student
 *
 * Permanently deletes one student owned by the calling teacher.
 * The auth user delete cascades to profiles and all student-owned rows
 * (course assignments, progress, attempts, answers, devices, events).
 *
 * Only an authenticated teacher can call it; the student must belong to
 * that teacher. The browser never receives the service_role key.
 */
import { adminClient, getCaller } from '../_shared/clients.ts'
import { fail, ok, preflight, readJson } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req)
  if (req.method !== 'POST') return fail(req, 'METHOD_NOT_ALLOWED', 'POST only', 405)

  const caller = await getCaller(req)
  if (!caller) return fail(req, 'UNAUTHORIZED', 'Требуется вход / 需要登录', 401)
  if (caller.role !== 'teacher') {
    return fail(req, 'FORBIDDEN', 'Только преподаватель может удалять студентов / 仅教师可删除学生', 403)
  }

  const body = await readJson(req)
  const studentId = String(body.student_id ?? '').trim()
  if (!studentId) return fail(req, 'INVALID_REQUEST', 'student_id is required / 缺少 student_id', 400)

  const admin = adminClient()
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('id, role, teacher_id, username')
    .eq('id', studentId)
    .maybeSingle()

  if (profileError) return fail(req, 'LOOKUP_FAILED', profileError.message, 500)
  if (!profile || profile.role !== 'student' || profile.teacher_id !== caller.user.id) {
    return fail(req, 'FORBIDDEN', 'Студент не принадлежит вам / 该学生不属于您', 403)
  }
  if (String(body.confirm_username ?? '').trim() !== profile.username) {
    return fail(req, 'CONFIRM_MISMATCH', 'Введите логин студента для подтверждения / 请输入学生用户名以确认', 400)
  }

  const { error: deleteError } = await admin.auth.admin.deleteUser(studentId)
  if (deleteError) {
    console.error('deleteUser failed', deleteError)
    return fail(req, 'DELETE_FAILED', deleteError.message, 500)
  }

  // profiles.id references auth.users(id) ON DELETE CASCADE. Check the row
  // really disappeared so a partial delete is never reported as success.
  const { data: remaining, error: checkError } = await admin
    .from('profiles')
    .select('id')
    .eq('id', studentId)
    .maybeSingle()
  if (checkError) return fail(req, 'DELETE_CHECK_FAILED', checkError.message, 500)
  if (remaining) {
    return fail(req, 'DELETE_INCOMPLETE', 'Профиль студента не удалён / 学生档案未删除', 500)
  }

  return ok(req, { deleted: { id: studentId, username: profile.username } })
})
