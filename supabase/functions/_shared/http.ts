/**
 * Shared HTTP helpers for Edge Functions.
 *
 * CORS is restricted to the configured app origins when ALLOWED_ORIGINS is set
 * (comma separated). Without it, `*` is used - authentication is carried by the
 * Authorization header, never by cookies, so wildcard CORS does not expose
 * credentials.
 */

const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean)

export function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') ?? ''
  const allowOrigin = allowed.length === 0 ? '*' : allowed.includes(origin) ? origin : allowed[0]
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-device-id',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export function jsonResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(req), 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export function ok(req: Request, data: Record<string, unknown> = {}): Response {
  return jsonResponse(req, { ok: true, ...data })
}

/** Stable error envelope consumed by `src/services/supabase/functions.js`. */
export function fail(
  req: Request,
  code: string,
  message: string,
  status = 400,
  details: Record<string, unknown> | null = null,
): Response {
  return jsonResponse(req, { ok: false, error: { code, message, details } }, status)
}

export function preflight(req: Request): Response {
  return new Response(null, { status: 204, headers: corsHeaders(req) })
}

export async function readJson(req: Request): Promise<Record<string, any>> {
  try {
    const body = await req.json()
    return body && typeof body === 'object' ? body : {}
  } catch {
    return {}
  }
}
