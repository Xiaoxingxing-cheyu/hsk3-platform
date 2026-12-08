#!/usr/bin/env node
/**
 * Validate the Supabase keys in .env.local before anything depends on them.
 *
 * What it proves:
 *   1. both JWTs decode and carry the expected `role` claim (anon / service_role)
 *   2. both belong to THIS project (`ref` claim matches the URL)
 *   3. they are not expired and not identical
 *   4. the anon key can reach the Data API, and is really blocked from
 *      `exercise_keys` (RLS + privileges)
 *   5. the service key can read tables the anon key cannot
 *
 * Usage: npm run check:keys
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL || ''
const anonKey = process.env.VITE_SUPABASE_ANON_KEY || ''
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    if (!payload) return null
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
  } catch {
    return null
  }
}

function describe(payload) {
  if (!payload) return 'не JWT'
  const exp = payload.exp ? new Date(payload.exp * 1000) : null
  return `role=${payload.role}, ref=${payload.ref ?? '—'}, exp=${exp ? exp.toISOString().slice(0, 10) : '—'}`
}

const projectRef = (() => {
  try {
    return new URL(url).hostname.split('.')[0]
  } catch {
    return ''
  }
})()

console.log('\n=== Проверка ключей / API key check ===\n')
console.log(`Проект / project: ${projectRef || '(URL не задан)'}\n`)

const anonPayload = decodeJwt(anonKey)
const servicePayload = decodeJwt(serviceKey)

check('VITE_SUPABASE_ANON_KEY похож на JWT', Boolean(anonPayload), describe(anonPayload))
check('SUPABASE_SERVICE_ROLE_KEY похож на JWT', Boolean(servicePayload), describe(servicePayload))

if (anonPayload) {
  check('anon key имеет role=anon', anonPayload.role === 'anon', `role=${anonPayload.role}`)
  check(
    'anon key принадлежит этому проекту',
    anonPayload.ref === projectRef,
    `ref=${anonPayload.ref}`,
  )
  check(
    'anon key не истёк',
    !anonPayload.exp || anonPayload.exp * 1000 > Date.now(),
    anonPayload.exp ? new Date(anonPayload.exp * 1000).toISOString() : '',
  )
}

if (servicePayload) {
  check(
    'service key имеет role=service_role',
    servicePayload.role === 'service_role',
    `role=${servicePayload.role}`,
  )
  check(
    'service key принадлежит этому проекту',
    servicePayload.ref === projectRef,
    `ref=${servicePayload.ref}`,
  )
  check(
    'service key не истёк',
    !servicePayload.exp || servicePayload.exp * 1000 > Date.now(),
    servicePayload.exp ? new Date(servicePayload.exp * 1000).toISOString() : '',
  )
}

if (anonKey && serviceKey) {
  check('ключи не перепутаны (значения различаются)', anonKey !== serviceKey)
}

// ---- live checks ---------------------------------------------------------
if (anonPayload && servicePayload) {
  console.log('\n--- живая проверка / live checks ---')

  const anon = createClient(url, anonKey, { auth: { persistSession: false } })
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  // Anon must reach PostgREST (empty result is fine: RLS hides everything).
  const anonCourses = await anon.from('courses').select('id').limit(1)
  check(
    'anon key принимается Data API',
    !anonCourses.error,
    anonCourses.error ? `${anonCourses.error.code}: ${anonCourses.error.message}` : 'ok',
  )

  // The answer key table must be unreachable with the anon key.
  const anonKeys = await anon.from('exercise_keys').select('exercise_id').limit(1)
  check(
    'exercise_keys недоступна с anon key',
    Boolean(anonKeys.error) || (anonKeys.data ?? []).length === 0,
    anonKeys.error ? `ожидаемо: ${anonKeys.error.code}` : 'вернулось 0 строк',
  )

  // Service role must see what anon cannot.
  const adminKeys = await admin.from('exercise_keys').select('exercise_id', { count: 'exact', head: true })
  check(
    'service key читает защищённые таблицы',
    !adminKeys.error,
    adminKeys.error ? adminKeys.error.message : `exercise_keys: ${adminKeys.count ?? 0} строк`,
  )

  const adminProfiles = await admin.from('profiles').select('id', { count: 'exact', head: true })
  check(
    'service key читает profiles',
    !adminProfiles.error,
    adminProfiles.error ? adminProfiles.error.message : `profiles: ${adminProfiles.count ?? 0}`,
  )
}

const failed = results.filter((r) => !r.ok)
console.log(`\n--- Итог ---\nПроверок: ${results.length}, успешно: ${results.length - failed.length}, ошибок: ${failed.length}`)
if (failed.length) {
  console.log('\nЧто проверить:')
  failed.forEach((f) => console.log(`  • ${f.name}${f.detail ? ` (${f.detail})` : ''}`))
  console.log('\nЕсли role не совпадает — ключи перепутаны: anon/public должен быть в VITE_SUPABASE_ANON_KEY,')
  console.log('service_role/secret — в SUPABASE_SERVICE_ROLE_KEY.\n')
  process.exit(1)
}
console.log('Ключи корректны. Можно запускать: npm run create-teacher && npm run seed\n')
