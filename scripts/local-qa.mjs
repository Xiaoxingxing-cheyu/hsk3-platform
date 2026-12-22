/**
 * Disposable QA student for local testing.
 *
 *   node scripts/local-qa.mjs create   — only make sure the account + course exist
 *   node scripts/local-qa.mjs reset    — (default) also clear progress, attempts,
 *                                        XP, streak and bound devices
 *
 * The account is `qa_local` / `QAlocal2026!` and only ever touches the
 * new-hsk1 course. It is safe to run against the shared production database.
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const action = (process.argv[2] || 'reset').toLowerCase()
const username = process.env.QA_USERNAME || 'qa_local'
const password = process.env.QA_PASSWORD || 'QAlocal2026!'
const courseCode = process.env.QA_COURSE || 'new-hsk1'
const track = process.env.QA_TRACK === 'ru' ? 'ru' : 'en'
const displayName = process.env.QA_NAME || (track === 'ru' ? 'QA RU' : 'QA Local')

const url = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !serviceKey) {
  console.error('✗ Нужны VITE_SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY в .env.local')
  process.exit(1)
}
const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

const { data: teacher, error: teacherError } = await admin
  .from('profiles')
  .select('id')
  .eq('username', 'teacher')
  .maybeSingle()
if (teacherError || !teacher) {
  console.error('✗ Профиль преподавателя не найден:', teacherError?.message || 'teacher')
  process.exit(1)
}

const { data: course, error: courseError } = await admin
  .from('courses')
  .select('id')
  .eq('code', courseCode)
  .maybeSingle()
if (courseError || !course) {
  console.error(`✗ Курс ${courseCode} не найден — выполните npm run seed`)
  process.exit(1)
}

let profile = null
{
  const { data } = await admin.from('profiles').select('id').eq('username', username).maybeSingle()
  profile = data
}

if (!profile) {
  const created = await admin.auth.admin.createUser({
    email: `${username}@hsk3.local`,
    password,
    email_confirm: true,
    user_metadata: { username, role: 'student', teacher_id: teacher.id, display_name: displayName, locale: track },
  })
  if (created.error) {
    console.error('✗ Не удалось создать QA-ученика:', created.error.message)
    process.exit(1)
  }
  profile = { id: created.data.user.id }
  console.log(`· Создан QA-ученик ${username}`)
} else {
  console.log(`· QA-ученик ${username} уже существует`)
}

const studentId = profile.id
const { error: trackError } = await admin
  .from('profiles')
  .update({ locale: track, display_name: displayName })
  .eq('id', studentId)
if (trackError) console.warn('! Не удалось установить трек:', trackError.message)

const { data: assigned } = await admin
  .from('student_courses')
  .select('id')
  .eq('student_id', studentId)
  .eq('course_id', course.id)
  .maybeSingle()
if (!assigned) {
  const { error } = await admin
    .from('student_courses')
    .insert({ student_id: studentId, course_id: course.id, assigned_by: teacher.id })
  if (error) console.warn('! Не удалось назначить курс:', error.message)
  else console.log(`· Назначен курс ${courseCode}`)
}

if (action === 'reset') {
  for (const [table, column] of [
    ['exercise_attempts', 'student_id'],
    ['lesson_progress', 'student_id'],
    ['learning_events', 'student_id'],
    ['device_sessions', 'user_id'],
  ]) {
    const { error } = await admin.from(table).delete().eq(column, studentId)
    if (error) console.warn(`! ${table}: ${error.message}`)
  }
  const { error } = await admin
    .from('profiles')
    .update({ xp_total: 0, streak_days: 0, last_activity_on: null })
    .eq('id', studentId)
  if (error) console.warn('! profiles reset:', error.message)
  console.log('· Прогресс, попытки, XP и устройства очищены')
}

console.log('\nQA-ученик для локальных тестов:')
console.log(`  логин:    ${username}`)
console.log(`  пароль:   ${password}`)
console.log(`  курс:     ${courseCode}`)
console.log(`  трек:     ${track} (аккаунт может войти только через /${track}/login)`)
console.log(`  вход:     /${track}/login (локальный предпросмотр или прод)`)
console.log('  сброс:    npm run local:reset (QA_TRACK=ru QA_USERNAME=qa_ru для RU)')
