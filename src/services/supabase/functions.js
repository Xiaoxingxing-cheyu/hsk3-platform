/**
 * Thin wrapper around Supabase Edge Function invocations.
 *
 * All protected operations (device binding, account creation, grading) run on
 * the server. This helper normalises two very different error shapes:
 *   1. transport/HTTP errors thrown by supabase-js (`FunctionsHttpError`)
 *   2. application errors returned as `{ ok: false, error: {...} }`
 * into a single `FunctionError` with a stable `code`.
 */
import { requireSupabaseClient } from './client.js'

export class FunctionError extends Error {
  constructor(code, message, details = null, status = 0) {
    super(message || code)
    this.name = 'FunctionError'
    this.code = code
    this.details = details
    this.status = status
  }
}

/**
 * @param {string} name edge function slug
 * @param {object} body JSON payload
 * @returns {Promise<any>} the parsed `data` object
 */
export async function callFunction(name, body = {}) {
  const supabase = requireSupabaseClient()

  let data
  let error
  try {
    const result = await supabase.functions.invoke(name, { body })
    data = result.data
    error = result.error
  } catch (err) {
    throw new FunctionError('NETWORK_ERROR', err?.message || 'Network error', null, 0)
  }

  if (error) {
    let payload = null
    let status = 0
    try {
      status = error.context?.status ?? 0
      const text = await error.context?.text?.()
      if (text) payload = JSON.parse(text)
    } catch {
      /* response body was not JSON - fall through to the generic message */
    }

    const code = payload?.error?.code || 'FUNCTION_ERROR'
    const message =
      payload?.error?.message ||
      // 5xx usually means the function was not deployed yet.
      (status >= 500
        ? `Server function "${name}" failed (HTTP ${status}). Check that it is deployed.`
        : error.message)
    throw new FunctionError(code, message, payload?.error?.details ?? payload, status)
  }

  if (data && data.ok === false) {
    throw new FunctionError(
      data.error?.code || 'FUNCTION_ERROR',
      data.error?.message || 'Request failed',
      data.error?.details ?? null,
      200,
    )
  }

  return data ?? {}
}
