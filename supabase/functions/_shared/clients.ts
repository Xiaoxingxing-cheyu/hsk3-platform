/**
 * Supabase clients for Edge Functions.
 *
 *  - adminClient: service_role. Bypasses RLS. NEVER send it to the browser.
 *  - userClient:  anon key + the caller's Authorization header, so RLS applies.
 */
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2'

function env(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Missing environment variable ${name}`)
  return value
}

export function adminClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-app': 'hsk3-edge' } },
  })
}

export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get('Authorization') ?? ''
  return createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  })
}

export interface Caller {
  user: User
  role: string | null
}

/**
 * Validate the JWT and load the caller's profile role.
 * Returns null when the request is not authenticated.
 */
export async function getCaller(req: Request): Promise<Caller | null> {
  const client = userClient(req)
  const { data, error } = await client.auth.getUser()
  if (error || !data?.user) return null

  const admin = adminClient()
  const { data: profile } = await admin
    .from('profiles')
    .select('role')
    .eq('id', data.user.id)
    .maybeSingle()

  return { user: data.user, role: profile?.role ?? null }
}

/** Check that the caller still owns an active device session. */
export async function hasActiveDevice(userId: string, deviceId: string): Promise<boolean> {
  if (!deviceId) return false
  const admin = adminClient()
  const { data } = await admin
    .from('device_sessions')
    .select('id, last_seen_at')
    .eq('user_id', userId)
    .eq('device_id', deviceId)
    .eq('is_active', true)
    .is('revoked_at', null)
    .maybeSingle()
  return Boolean(data)
}
