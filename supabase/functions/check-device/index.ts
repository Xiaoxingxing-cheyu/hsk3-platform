/**
 * Edge Function: check-device
 *
 * Read-only status endpoint used by the client on boot and by the profile
 * screen. It reports whether THIS browser is still bound, without leaking
 * other devices' identifiers beyond what the user may see.
 */
import { adminClient, getCaller } from '../_shared/clients.ts'
import { fail, ok, preflight, readJson } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return preflight(req)
  if (req.method !== 'POST') return fail(req, 'METHOD_NOT_ALLOWED', 'POST only', 405)

  const caller = await getCaller(req)
  if (!caller) return fail(req, 'UNAUTHORIZED', 'Требуется вход / 需要登录', 401)

  const body = await readJson(req)
  const deviceId = String(body.device_id ?? '').trim()
  if (!deviceId) return fail(req, 'INVALID_DEVICE', 'device_id is required', 400)

  const admin = adminClient()
  const { data: rows, error } = await admin
    .from('device_sessions')
    .select('device_id, is_active, revoked_at, last_seen_at')
    .eq('user_id', caller.user.id)

  if (error) return fail(req, 'QUERY_FAILED', error.message, 500)

  const current = (rows ?? []).find((r) => r.device_id === deviceId)
  const limit = caller.role === 'teacher' ? 5 : 2
  const activeCount = (rows ?? []).filter((r) => r.is_active && !r.revoked_at).length

  return ok(req, {
    bound: Boolean(current && current.is_active && !current.revoked_at),
    active_count: activeCount,
    limit,
    last_seen_at: current?.last_seen_at ?? null,
  })
})
