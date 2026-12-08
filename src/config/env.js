/**
 * Environment configuration.
 *
 * Only variables prefixed with `VITE_` are exposed to the browser by Vite.
 * The service_role key must NEVER be put in a VITE_ variable: it would be
 * inlined into the JavaScript bundle and handed to every visitor.
 */

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim()
const rawAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
const rawAuthDomain = (import.meta.env.VITE_AUTH_EMAIL_DOMAIN || '').trim()

/**
 * Teachers create students with a short username instead of an email address.
 * Supabase Auth still requires an email, so the platform maps usernames to a
 * synthetic, non-routable address: `<username>@hsk3.local`.
 * Students never see or type this address.
 */
export const AUTH_EMAIL_DOMAIN = rawAuthDomain || 'hsk3.local'

function looksLikeHttpUrl(value) {
  try {
    const u = new URL(value)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch {
    return false
  }
}

export const env = {
  supabaseUrl: rawUrl,
  supabaseAnonKey: rawAnonKey,
  authEmailDomain: AUTH_EMAIL_DOMAIN,
  /**
   * `true` when both public Supabase values are present and look valid.
   * The app renders a setup screen instead of crashing when this is false.
   */
  isConfigured:
    looksLikeHttpUrl(rawUrl) &&
    rawAnonKey.length > 30 &&
    !rawAnonKey.toLowerCase().includes('your-'),
}

export const APP_NAME_RU = 'HSK 3.0 — китайский язык'
export const APP_NAME_ZH = 'HSK 3.0 汉语学习平台'

/** Convert a login identifier (username or email) into an auth email. */
export function toAuthEmail(identifier) {
  const value = (identifier || '').trim().toLowerCase()
  if (!value) return ''
  if (value.includes('@')) return value
  return `${value}@${AUTH_EMAIL_DOMAIN}`
}

/** Display a login identifier back to the user without the synthetic domain. */
export function fromAuthEmail(email) {
  if (!email) return ''
  const suffix = `@${AUTH_EMAIL_DOMAIN}`
  return email.endsWith(suffix) ? email.slice(0, -suffix.length) : email
}
