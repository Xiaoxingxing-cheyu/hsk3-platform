/** Device session queries for the signed-in user. */
import { requireSupabaseClient } from './client.js'

export async function listMyDevices() {
  const supabase = requireSupabaseClient()
  const { data, error } = await supabase
    .from('device_sessions')
    .select('id, device_id, label, user_agent, is_active, first_seen_at, last_seen_at, revoked_at')
    .order('last_seen_at', { ascending: false })

  if (error) throw new Error(error.message)
  return data || []
}
