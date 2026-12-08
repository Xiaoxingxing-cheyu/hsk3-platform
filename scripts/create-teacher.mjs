#!/usr/bin/env node
/**
 * Create the first teacher account.
 *
 * Teachers are provisioned by the administrator (you), never by self-signup.
 *
 * Usage:
 *   node --env-file-if-exists=.env.local scripts/create-teacher.mjs \
 *     --username teacher --password "ChangeMe123" [--name "Анна Петрова"]
 *
 * The auth email is `<username>@hsk3.local` (a synthetic, non-routable domain)
 * so that the teacher can log in with a short username, exactly like students.
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const domain = process.env.STUDENT_EMAIL_DOMAIN || 'hsk3.local'

if (!url || !serviceKey) {
  console.error(`
✗ Нужны переменные окружения / Missing environment variables:
  VITE_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY
Добавьте их в .env.local (service_role — только для локальных скриптов).
`)
  process.exit(1)
}

function arg(name, fallback = null) {
  const index = process.argv.indexOf(`--${name}`)
  if (index === -1) return fallback
  return process.argv[index + 1] ?? fallback
}

const username = (arg('username') || '').trim().toLowerCase()
const password = arg('password') || ''
const displayName = arg('name') || username
const emailOverride = arg('email')

if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) {
  console.error('✗ Логин: 3–32 символа, строчные латинские буквы, цифры, точка, дефис.')
  process.exit(1)
}
if (password.length < 6) {
  console.error('✗ Пароль минимум 6 символов.')
  process.exit(1)
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function main() {
  console.log(`\n=== Создание преподавателя / Create teacher ===\n`)

  const email = emailOverride || `${username}@${domain}`

  const { data: existing } = await supabase
    .from('profiles')
    .select('id, role')
    .eq('username', username)
    .maybeSingle()

  if (existing) {
    console.error(`✗ Профиль с логином "${username}" уже существует (role=${existing.role}).`)
    process.exit(1)
  }

  const { data: created, error } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      username,
      role: 'teacher',
      display_name: displayName,
    },
  })

  if (error || !created?.user) {
    console.error(`✗ Не удалось создать: ${error?.message ?? 'unknown error'}`)
    process.exit(1)
  }

  // The trigger creates the profile; verify it and fix the role if needed.
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id, username, role, display_name')
    .eq('id', created.user.id)
    .maybeSingle()

  if (profileError || !profile) {
    console.error(`✗ Профиль не создан триггером: ${profileError?.message ?? 'not found'}`)
    process.exit(1)
  }

  if (profile.role !== 'teacher') {
    const { error: fixError } = await supabase
      .from('profiles')
      .update({ role: 'teacher' })
      .eq('id', created.user.id)
    if (fixError) {
      console.error(`✗ Не удалось выставить роль: ${fixError.message}`)
      process.exit(1)
    }
  }

  console.log(`✓ Преподаватель создан / Teacher created`)
  console.log(`  Логин / username : ${username}`)
  console.log(`  Пароль / password: ${password}`)
  console.log(`  Email (internal) : ${email}`)
  console.log(`  ID               : ${created.user.id}`)
  console.log(`\nВход / login: http://localhost:5173/login — введите ТОЛЬКО логин и пароль (без email)\n`)
}

main().catch((err) => {
  console.error(`✗ ${err.message}`)
  process.exit(1)
})
