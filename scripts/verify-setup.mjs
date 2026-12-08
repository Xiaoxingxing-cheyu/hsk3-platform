#!/usr/bin/env node
/**
 * Post-setup self-check.
 *
 * Verifies that:
 *   - environment variables are present
 *   - the Supabase REST API answers
 *   - migrations were applied (tables exist)
 *   - the answer-key table is NOT readable with the anon key (RLS works)
 *   - Edge Functions are deployed (they answer 401 instead of 404)
 *   - the sample course was seeded
 *
 * Usage: npm run verify
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

async function main() {
  console.log('\n=== Проверка настройки / Setup verification ===\n')

  check('VITE_SUPABASE_URL', Boolean(url), url ? url : 'не задан в .env.local')
  check(
    'VITE_SUPABASE_ANON_KEY',
    Boolean(anonKey && anonKey.length > 30),
    anonKey ? `${anonKey.slice(0, 12)}…` : 'не задан',
  )
  check(
    'SUPABASE_SERVICE_ROLE_KEY',
    Boolean(serviceKey),
    serviceKey ? 'задан (только для скриптов)' : 'не задан — seed/verify ограничены',
  )

  if (!url || !anonKey) {
    printSummary()
    process.exit(1)
  }

  const anon = createClient(url, anonKey, { auth: { persistSession: false } })

  // 1. API reachable + tables exist
  const { error: coursesError } = await anon.from('courses').select('id').limit(1)
  check('REST API доступен', !coursesError, coursesError?.message ?? '')

  // 2. Answer keys must be unreadable for anon
  const { error: keysError } = await anon.from('exercise_keys').select('exercise_id').limit(1)
  check(
    'exercise_keys защищена от anon',
    Boolean(keysError),
    keysError ? `ожидаемо: ${keysError.code || keysError.message}` : 'ОТКРЫТА — проверьте миграции!',
  )

  // 3. Edge Functions deployed (expect 401, not 404)
  try {
    const res = await fetch(`${url}/functions/v1/check-device`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    check('check-device развёрнута', res.status === 401, `HTTP ${res.status}`)
  } catch (err) {
    check('check-device развёрнута', false, err.message)
  }

  try {
    const res = await fetch(`${url}/functions/v1/register-device`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    })
    check('register-device развёрнута', res.status === 401, `HTTP ${res.status}`)
  } catch (err) {
    check('register-device развёрнута', false, err.message)
  }

  if (serviceKey) {
    const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

    const [{ count: courseCount }, { count: lessonCount }, { count: exerciseCount }, { count: keyCount }] =
      await Promise.all([
        admin.from('courses').select('id', { count: 'exact', head: true }),
        admin.from('lessons').select('id', { count: 'exact', head: true }),
        admin.from('exercises').select('id', { count: 'exact', head: true }),
        admin.from('exercise_keys').select('exercise_id', { count: 'exact', head: true }),
      ])

    check('Курсы загружены', (courseCount ?? 0) > 0, `курсов: ${courseCount ?? 0}`)
    check('Уроки загружены', (lessonCount ?? 0) > 0, `уроков: ${lessonCount ?? 0}`)
    check('Задания загружены', (exerciseCount ?? 0) > 0, `заданий: ${exerciseCount ?? 0}`)
    check('Ключи ответов загружены', (keyCount ?? 0) > 0, `ключей: ${keyCount ?? 0}`)
    check(
      'Каждое задание имеет ключ',
      (keyCount ?? 0) >= (exerciseCount ?? 0) - 0,
      `${keyCount ?? 0} / ${exerciseCount ?? 0}`,
    )

    const { count: teacherCount } = await admin
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .eq('role', 'teacher')
    check('Есть хотя бы один преподаватель', (teacherCount ?? 0) > 0, `преподавателей: ${teacherCount ?? 0}`)
  }

  printSummary()
  if (results.some((r) => !r.ok)) process.exit(1)
}

function printSummary() {
  const failed = results.filter((r) => !r.ok)
  console.log(`\n--- Итог / Summary ---`)
  console.log(`Проверок: ${results.length}, успешно: ${results.length - failed.length}, ошибок: ${failed.length}`)
  if (failed.length === 0) {
    console.log('Всё готово. Запустите: npm run dev\n')
  } else {
    console.log('Что сделать: см. DEPLOYMENT.md, раздел «Пошаговая настройка».')
    failed.forEach((f) => console.log(`  • ${f.name}: ${f.detail}`))
    console.log('')
  }
}

main().catch((err) => {
  console.error(`\n✗ Проверка прервана: ${err.message}\n`)
  process.exit(1)
})
