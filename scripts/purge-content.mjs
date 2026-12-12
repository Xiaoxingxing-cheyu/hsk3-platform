#!/usr/bin/env node
/**
 * Delete ALL course content (courses, lessons, exercises, answer keys, progress,
 * attempts and attempts' answers).
 *
 * Usage:
 *   npm run content:purge          # dry run: shows what would be deleted
 *   npm run content:purge -- --yes # actually delete
 *
 * Why: before a new textbook replaces the sample lesson, the platform must not
 * keep the old structure. Accounts (profiles), device bindings and assignments
 * of deleted courses go away through foreign-key cascades.
 *
 * Keeps: profiles, device_sessions, device_login_attempts, auth users.
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const confirm = process.argv.includes('--yes')

if (!url || !serviceKey) {
  console.error('\n✗ Нужны VITE_SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env.local\n')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

const TABLES = [
  ['courses', 'id'],
  ['lessons', 'id'],
  ['exercises', 'id'],
  ['exercise_keys', 'exercise_id'],
  ['exercise_attempts', 'id'],
  ['exercise_answers', 'id'],
  ['lesson_progress', 'id'],
  ['student_courses', 'id'],
  ['learning_events', 'id'],
]

async function counts() {
  const out = {}
  for (const [table, column] of TABLES) {
    const { count, error } = await admin
      .from(table)
      .select(column, { count: 'exact', head: true })
    out[table] = error ? `ERR ${error.code}` : count
  }
  return out
}

function printCounts(label, data) {
  console.log(`\n${label}`)
  for (const [table] of TABLES) console.log(`  ${table.padEnd(18)} ${data[table]}`)
}

async function main() {
  console.log('\n=== Очистка содержания / Purge course content ===\n')
  console.log(`Проект: ${url}`)

  const before = await counts()
  printCounts('До очистки:', before)

  if (!confirm) {
    console.log('\nЭто был пробный запуск. Ничего не удалено.')
    console.log('Чтобы удалить: npm run content:purge -- --yes\n')
    return
  }

  // Deleting courses cascades to lessons -> exercises -> answer keys, and to
  // student_courses / lesson_progress / attempts / answers via their FKs.
  const zero = '00000000-0000-0000-0000-000000000000'

  const { error: eventsError } = await admin.from('learning_events').delete().gte('id', 0)
  if (eventsError) console.error('  ! learning_events:', eventsError.message)

  const { error: coursesError } = await admin.from('courses').delete().neq('id', zero)
  if (coursesError) {
    console.error(`\n✗ Не удалось удалить курсы: ${coursesError.message}\n`)
    process.exit(1)
  }

  const after = await counts()
  printCounts('После очистки:', after)

  const remaining = Object.entries(after).filter(([, v]) => typeof v === 'number' && v > 0)
  if (remaining.length) {
    console.log('\n⚠ Остались записи (проверьте вручную):', remaining.map(([k]) => k).join(', '))
  } else {
    console.log('\n✓ Содержание очищено. Аккаунты и устройства сохранены.')
  }
  console.log('Дальше: положите новый курс в supabase/seed/lessons/ и выполните npm run seed\n')
}

main().catch((err) => {
  console.error(`\n✗ ${err.message}\n`)
  process.exit(1)
})
