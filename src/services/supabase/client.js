/**
 * Supabase browser client.
 *
 * Security notes:
 *  - Only the anon key is used here (public by design).
 *  - Every request carries the `x-device-id` header. Row Level Security uses
 *    it to confirm that this browser still owns an active device session, so
 *    a rejected third device cannot read course data even if it holds a JWT.
 */
import { createClient } from '@supabase/supabase-js'
import { env } from '../../config/env.js'
import { getDeviceId } from '../../features/devices/deviceId.js'

export class SupabaseNotConfiguredError extends Error {
  constructor() {
    super(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local',
    )
    this.name = 'SupabaseNotConfiguredError'
    this.code = 'SUPABASE_NOT_CONFIGURED'
  }
}

let cached = null

/** Lazily created singleton. Returns `null` when the env is incomplete. */
export function getSupabaseClient() {
  if (!env.isConfigured) return null
  if (cached) return cached

  cached = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storageKey: 'hsk3.auth',
    },
    global: {
      headers: {
        'x-device-id': getDeviceId(),
      },
    },
  })
  return cached
}

/** Throws a typed error instead of crashing with "cannot read of null". */
export function requireSupabaseClient() {
  const client = getSupabaseClient()
  if (!client) throw new SupabaseNotConfiguredError()
  return client
}
