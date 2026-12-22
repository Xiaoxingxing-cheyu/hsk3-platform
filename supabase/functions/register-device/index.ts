/**
 * Edge Function: register-device
 *
 * Binds this browser to the signed-in account (max 2 for students, 5 for
 * teachers) or releases the slot on logout. The quota check runs inside a
 * PostgreSQL transaction with an advisory lock, so two simultaneous logins
 * cannot exceed the limit (see app_register_device in 0003_functions.sql).
 *
 * Also used by teachers to reset all devices of one of their students.
 */
import { adminClient, getCaller } from '../_shared/clients.ts'
import { fail, ok, preflight, readJson } from '../_shared/http.ts'

const DEVICE_ID_RE = /^[A-Za-z0-9._:-]{8,128}$/

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req)
  if (req.method !== 'POST') return fail(req, 'METHOD_NOT_ALLOWED', 'POST only', 405)

  const caller = await getCaller(req)
  if (!caller) return fail(req, 'UNAUTHORIZED', 'Требуется вход / 需要登录', 401)

  const body = await readJson(req)
  const action = String(body.action ?? 'login')

  // ---- teacher resets a student's devices --------------------------------
  if (action === 'reset') {
    if (caller.role !== 'teacher') {
      return fail(req, 'FORBIDDEN', 'Только преподаватель / 仅教师可操作', 403)
    }
    const studentId = String(body.student_id ?? '')
    if (!studentId) return fail(req, 'INVALID_REQUEST', 'student_id is required', 400)

    const admin = adminClient()
    const { data, error } = await admin.rpc('app_reset_student_devices', {
      p_student_id: studentId,
      p_actor_id: caller.user.id,
    })

    if (error) {
      console.error('reset devices failed', error)
      return fail(req, 'RESET_FAILED', error.message, 500)
    }
    if (!data?.ok) {
      return fail(req, 'FORBIDDEN', 'Студент не принадлежит вам / 该学生不属于您', 403)
    }
    return ok(req, { revoked: data.revoked ?? 0 })
  }

  // ---- normal login / logout --------------------------------------------
  const deviceId = String(body.device_id ?? '').trim()
  if (!DEVICE_ID_RE.test(deviceId)) {
    return fail(req, 'INVALID_DEVICE', 'Некорректный идентификатор устройства / 设备标识无效', 400)
  }

  const admin = adminClient()
  const locale = body.locale === 'en' ? 'en' : body.locale === 'ru' ? 'ru' : null

  // A student belongs to exactly one entry track. Reject the wrong link
  // BEFORE touching device bindings, and report it as "user not found".
  if (action !== 'logout' && caller.role === 'student') {
    const { data: account, error: accountError } = await admin
      .from('profiles')
      .select('locale')
      .eq('id', caller.user.id)
      .maybeSingle()
    if (accountError) {
      console.error('could not load profile track', accountError)
      return fail(req, 'PROFILE_LOAD_FAILED', accountError.message, 500)
    }
    if (!account || locale !== account.locale) {
      return fail(
        req,
        'USER_NOT_FOUND',
        locale === 'en'
          ? 'User does not exist / 用户不存在'
          : 'Пользователь не существует / 用户不存在',
        404,
      )
    }
  }

  const { data, error } = await admin.rpc('app_register_device', {
    p_user_id: caller.user.id,
    p_device_id: deviceId,
    p_label: body.label ? String(body.label).slice(0, 120) : null,
    p_user_agent: body.user_agent ? String(body.user_agent).slice(0, 400) : null,
    p_action: action === 'logout' ? 'logout' : 'login',
  })

  if (error) {
    console.error('register device failed', error)
    return fail(req, 'DEVICE_REGISTRATION_FAILED', error.message, 500)
  }

  if (!data?.ok) {
    if (data?.code === 'DEVICE_LIMIT') {
      return fail(
        req,
        'DEVICE_LIMIT',
        'Достигнут лимит устройств / 设备数量已达上限',
        403,
        {
          limit: data.limit ?? 2,
          bound_count: data.bound_count ?? 0,
          device_id: data.device_id ?? deviceId,
        },
      )
    }
    if (data?.code === 'PROFILE_NOT_FOUND') {
      return fail(req, 'PROFILE_NOT_FOUND', 'Профиль не найден / 未找到用户资料', 404)
    }
    return fail(req, 'DEVICE_REJECTED', 'Устройство отклонено / 设备被拒绝', 403, data ?? {})
  }

  return ok(req, {
    device: {
      device_id: data.device_id ?? deviceId,
      status: data.status ?? 'active',
      bound_count: data.bound_count ?? 1,
      limit: data.limit ?? 2,
    },
  })
})
