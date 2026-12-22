#!/usr/bin/env node
/**
 * Database integration test — runs the REAL migrations against an embedded
 * PostgreSQL (PGlite, WebAssembly) and asserts the security-critical rules.
 *
 * Usage: npm run test:db
 *
 * Why this exists: the SQL is the security boundary (RLS, device quota, score
 * computation). Testing it with mocks would prove nothing. This script
 * executes supabase/migrations/*.sql verbatim and then attacks the schema the
 * way a student or a rogue teacher could.
 *
 * Differences from hosted Supabase (documented, not hidden):
 *  - PGlite has no `citext` / `pgcrypto` contrib extensions, so the harness
 *    defines `citext` as a text domain and relies on PostgreSQL's built-in
 *    `gen_random_uuid()` (available since PG 13; Supabase has both extensions).
 *  - Supabase normally installs DEFAULT PRIVILEGES for new tables; this
 *    harness deliberately does NOT, to prove that the migrations are
 *    self-sufficient (works even if "Grant API access to new tables
 *    automatically" was disabled at project creation).
 *  - `auth.users`, `auth.uid()` are shimmed to match Supabase's contract.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS = join(ROOT, 'supabase', 'migrations')

const results = []
function check(name, passed, detail = '') {
  results.push({ name, passed, detail })
  const icon = passed ? '✓' : '✗'
  console.log(`${icon} ${name}${detail ? ` — ${detail}` : ''}`)
}

const db = await PGlite.create()

/* ------------------------------------------------------------------ */
/* Supabase environment shims                                          */
/* ------------------------------------------------------------------ */
async function bootstrap() {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;

    create schema if not exists auth;

    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      created_at timestamptz not null default now()
    );

    create or replace function auth.uid() returns uuid
    language plpgsql stable as $$
    declare raw text;
    begin
      raw := current_setting('request.jwt.claims', true);
      if raw is null or raw = '' then return null; end if;
      return nullif(raw::jsonb ->> 'sub', '')::uuid;
    end $$;

    create or replace function auth.role() returns text
    language sql stable as $$
      select nullif(coalesce(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role', '')
    $$;

    -- PGlite lacks citext; a text domain keeps the schema valid.
    create domain citext as text;

    -- Deliberately DO NOT install Supabase's DEFAULT PRIVILEGES here: this
    -- simulates a project created with "Grant API access to new tables
    -- automatically" switched OFF. The migrations must grant what they need
    -- explicitly, which is what these tests then verify.
    grant usage on schema public to anon, authenticated;
  `)
}

function migrationSql(file) {
  const raw = readFileSync(file, 'utf8')
  // Strip the extension statements that PGlite cannot provide.
  return raw.replace(/create extension[^;]*;/gi, '')
}

async function applyMigrations() {
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql'))
    .sort()

  for (const file of files) {
    const sql = migrationSql(join(MIGRATIONS, file))
    try {
      await db.exec(sql)
      check(`миграция ${file}`, true)
    } catch (err) {
      check(`миграция ${file}`, false, err.message)
      throw err
    }
  }

  // Supabase grants are emulated through DEFAULT PRIVILEGES in bootstrap(),
  // so the migrations' own REVOKE statements keep their effect here.
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */
/**
 * Run `fn` as the JWT-authenticated role. Always rolled back: used for read
 * checks and for negative tests (attempted privilege escalation must not
 * leave traces).
 */
async function asUser(userId, deviceId, fn) {
  await db.exec('begin')
  try {
    await db.exec('set local role authenticated')
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: userId, role: 'authenticated' }),
    ])
    await db.query(`select set_config('request.headers', $1, true)`, [
      JSON.stringify(deviceId ? { 'x-device-id': deviceId } : {}),
    ])
    return await fn()
  } finally {
    await db.exec('rollback')
  }
}

/**
 * Run `fn` as `service_role` (Edge Function context) and COMMIT, so device
 * bindings, attempts and scores persist for the following assertions.
 */
async function asService(fn) {
  await db.exec('begin')
  try {
    await db.exec('set local role service_role')
    const result = await fn()
    await db.exec('commit')
    return result
  } catch (err) {
    await db.exec('rollback')
    throw err
  }
}

async function one(sql, params = []) {
  const res = await db.query(sql, params)
  return res.rows[0]
}

async function expectError(promise, code) {
  try {
    await promise
    return false
  } catch (err) {
    return code ? String(err.message).includes(code) : true
  }
}

/* ------------------------------------------------------------------ */
/* Fixtures                                                            */
/* ------------------------------------------------------------------ */
async function createTeacher(username) {
  const user = await one(
    `insert into auth.users (email, raw_user_meta_data)
     values ($1, $2) returning id`,
    [
      `${username}@example.test`,
      JSON.stringify({ username, role: 'teacher', display_name: username }),
    ],
  )
  return user.id
}

async function createStudent(username, teacherId) {
  const user = await one(
    `insert into auth.users (email, raw_user_meta_data)
     values ($1, $2) returning id`,
    [
      `${username}@example.test`,
      JSON.stringify({
        username,
        role: 'student',
        teacher_id: teacherId,
        display_name: username,
      }),
    ],
  )
  return user.id
}

/* ------------------------------------------------------------------ */
/* Tests                                                               */
/* ------------------------------------------------------------------ */
async function main() {
  console.log('\n=== Тест базы данных / Database integration test ===\n')
  await bootstrap()
  await applyMigrations()

  const teacherA = await createTeacher('teacher_a')
  const teacherB = await createTeacher('teacher_b')
  const student = await createStudent('student_01', teacherA)
  const otherStudent = await createStudent('student_02', teacherB)

  // profile trigger + role from metadata
  const profile = await one(`select role, username, teacher_id from profiles where id = $1`, [student])
  check(
    'триггер создаёт профиль с ролью student',
    profile?.role === 'student' && profile?.username === 'student_01',
    `role=${profile?.role}, username=${profile?.username}`,
  )

  const teacherProfile = await one(`select role from profiles where id = $1`, [teacherA])
  check('метаданные teacher дают роль teacher', teacherProfile?.role === 'teacher')

  // ---- device quota -------------------------------------------------
  const d1 = await asService(() =>
    one(`select app_register_device($1, 'device-aaaaaaaa-1', 'PC', 'ua', 'login') as r`, [student]),
  )
  const d2 = await asService(() =>
    one(`select app_register_device($1, 'device-bbbbbbbb-2', 'Phone', 'ua', 'login') as r`, [student]),
  )
  const d3 = await asService(() =>
    one(`select app_register_device($1, 'device-cccccccc-3', 'Tablet', 'ua', 'login') as r`, [student]),
  )

  check('1-е устройство разрешено', d1?.r?.ok === true && d1?.r?.status === 'created')
  check('2-е устройство разрешено', d2?.r?.ok === true)
  check(
    '3-е устройство отклонено (DEVICE_LIMIT)',
    d3?.r?.ok === false && d3?.r?.code === 'DEVICE_LIMIT',
    `bound=${d3?.r?.bound_count}/${d3?.r?.limit}`,
  )

  const bound = await one(
    `select count(*)::int as c from device_sessions where user_id = $1 and is_active and revoked_at is null`,
    [student],
  )
  check('в базе ровно 2 активных устройства', bound.c === 2, `count=${bound.c}`)

  // re-login on a bound device refreshes instead of consuming a slot
  const again = await asService(() =>
    one(`select app_register_device($1, 'device-aaaaaaaa-1', 'PC', 'ua', 'login') as r`, [student]),
  )
  check('повторный вход с привязанного устройства не тратит слот', again?.r?.status === 'existing')

  // logout frees the slot
  await asService(() =>
    one(`select app_register_device($1, 'device-bbbbbbbb-2', 'Phone', 'ua', 'logout') as r`, [student]),
  )
  const afterLogout = await asService(() =>
    one(`select app_register_device($1, 'device-cccccccc-3', 'Tablet', 'ua', 'login') as r`, [student]),
  )
  check('выход освобождает слот для нового устройства', afterLogout?.r?.ok === true)

  // ---- content fixtures ---------------------------------------------
  const course = await one(
    `insert into courses (code, level, title_ru, title_zh, is_published)
     values ('test-course', 1, 'Курс', '课程', true) returning id`,
  )
  const hiddenCourse = await one(
    `insert into courses (code, level, title_ru, title_zh, is_published)
     values ('hidden-course', 1, 'Скрытый', '隐藏', true) returning id`,
  )
  const lesson = await one(
    `insert into lessons (course_id, ordinal, title_ru, title_zh, is_published)
     values ($1, 1, 'Урок 1', '第一课', true) returning id`,
    [course.id],
  )
  await db.query(`insert into student_courses (student_id, course_id, assigned_by) values ($1,$2,$3)`, [
    student,
    course.id,
    teacherA,
  ])

  // 3 graded exercises + 1 intro card
  const exercises = []
  for (const [i, type] of ['choice', 'input', 'intro'].entries()) {
    const ex = await one(
      `insert into exercises (lesson_id, module, ordinal, type, prompt, options, points)
       values ($1, 'review', $2, $3, $4, $5, 10) returning id`,
      [lesson.id, i + 1, type, JSON.stringify({ ru: `Задание ${i + 1}`, zh: '' }), JSON.stringify([{ id: 'a', text: 'x' }])],
    )
    exercises.push(ex.id)
    await db.query(`insert into exercise_keys (exercise_id, answer) values ($1, $2)`, [
      ex.id,
      JSON.stringify(type === 'input' ? { accepted: ['学'] } : { correct_option_id: 'a' }),
    ])
  }

  // ---- RLS: unassigned course and no-device access -------------------
  const noDevice = await asUser(student, null, () =>
    one(`select count(*)::int as c from courses`),
  )
  check('без активного устройства курсы не видны', noDevice.c === 0, `rows=${noDevice.c}`)

  const withDevice = await asUser(student, 'device-aaaaaaaa-1', () =>
    one(`select count(*)::int as c from courses`),
  )
  check('с привязанным устройством виден только назначенный курс', withDevice.c === 1, `rows=${withDevice.c}`)

  const otherCourse = await asUser(student, 'device-aaaaaaaa-1', () =>
    one(`select count(*)::int as c from courses where id = $1`, [hiddenCourse.id]),
  )
  check('неназначенный курс недоступен', otherCourse.c === 0)

  const deniedKey = await asUser(student, 'device-aaaaaaaa-1', async () => {
    try {
      await db.query(`select answer from exercise_keys limit 1`)
      return false
    } catch {
      return true
    }
  })
  check('exercise_keys недоступна студенту даже с устройством', deniedKey)

  // ---- RLS: privilege escalation ------------------------------------
  const roleChangeBlocked = await asUser(student, 'device-aaaaaaaa-1', async () => {
    try {
      await db.query(`update profiles set role = 'teacher' where id = $1`, [student])
      return false
    } catch {
      return true
    }
  })
  check('студент не может повысить себе роль', roleChangeBlocked)

  const xpBlocked = await asUser(student, 'device-aaaaaaaa-1', async () => {
    try {
      await db.query(`update profiles set xp_total = 99999 where id = $1`, [student])
      return false
    } catch {
      return true
    }
  })
  check('студент не может начислить себе XP', xpBlocked)

  const displayNameOk = await asUser(student, 'device-aaaaaaaa-1', async () => {
    try {
      await db.query(`update profiles set display_name = 'Новое имя' where id = $1`, [student])
      return true
    } catch {
      return false
    }
  })
  check('студент может изменить только display_name', displayNameOk)

  const gradeWriteBlocked = await asUser(student, 'device-aaaaaaaa-1', async () => {
    try {
      await db.query(
        `insert into exercise_attempts (student_id, lesson_id, module, attempt_no, score_pct)
         values ($1,$2,'review',99,100)`,
        [student, lesson.id],
      )
      return false
    } catch {
      return true
    }
  })
  check('студент не может вставить себе результат', gradeWriteBlocked)

  const assignmentBlocked = await asUser(student, 'device-aaaaaaaa-1', async () => {
    try {
      await db.query(`insert into student_courses (student_id, course_id) values ($1,$2)`, [
        student,
        hiddenCourse.id,
      ])
      return false
    } catch {
      return true
    }
  })
  check('студент не может назначить себе курс', assignmentBlocked)

  // ---- teacher isolation --------------------------------------------
  const teacherView = await asUser(teacherA, null, () =>
    db.query(`select id from profiles where role = 'student'`),
  )
  const visibleIds = teacherView.rows.map((r) => r.id)
  check(
    'преподаватель видит только своих студентов',
    visibleIds.includes(student) && !visibleIds.includes(otherStudent),
    `видно ${visibleIds.length}`,
  )

  const crossStudent = await asUser(teacherA, null, () =>
    one(`select count(*)::int as c from lesson_progress where student_id = $1`, [otherStudent]),
  )
  check('преподаватель не читает прогресс чужого студента', crossStudent.c === 0)

  const resetOther = await asService(() =>
    one(`select app_reset_student_devices($1, $2) as r`, [otherStudent, teacherA]),
  )
  check('преподаватель не может сбросить устройства чужого студента', resetOther?.r?.ok === false)

  // ---- attempt lifecycle & scoring ----------------------------------
  const start = await asService(() =>
    one(`select app_start_attempt($1, $2, 'review', 'device-aaaaaaaa-1') as r`, [student, lesson.id]),
  )
  check(
    'старт попытки считает только оцениваемые задания (intro не в счёте)',
    start?.r?.ok === true && start?.r?.total_questions === 2,
    `total=${start?.r?.total_questions}`,
  )

  const attemptId = start.r.attempt_id

  // StrictMode / double click / refresh must not create a second attempt.
  const startAgain = await asService(() =>
    one(`select app_start_attempt($1, $2, 'review', 'device-aaaaaaaa-1') as r`, [student, lesson.id]),
  )
  check(
    'повторный старт продолжает ту же попытку (resume)',
    startAgain?.r?.attempt_id === attemptId && startAgain?.r?.resumed === true,
    `resumed=${startAgain?.r?.resumed}`,
  )
  await db.query(
    `insert into exercise_answers (attempt_id, exercise_id, student_id, submitted_answer, is_correct, points_awarded)
     values ($1,$2,$3,$4,true,10)`,
    [attemptId, exercises[0], student, JSON.stringify({ option_id: 'a' })],
  )
  await db.query(
    `insert into exercise_answers (attempt_id, exercise_id, student_id, submitted_answer, is_correct, points_awarded)
     values ($1,$2,$3,$4,false,0)`,
    [attemptId, exercises[1], student, JSON.stringify({ text: '习' })],
  )

  const finalized = await asService(() =>
    one(`select app_finalize_attempt($1) as r`, [attemptId]),
  )
  check(
    'итоговый балл считается по серверу: 1 из 2 = 50%',
    finalized?.r?.score_pct === 50 && finalized?.r?.correct_count === 1,
    `score=${finalized?.r?.score_pct} correct=${finalized?.r?.correct_count}`,
  )

  const xpRow = await one(`select xp_total, streak_days from profiles where id = $1`, [student])
  check(
    'XP начислен, серия дней установлена',
    xpRow.xp_total === 10 && xpRow.streak_days === 1,
    `xp=${xpRow.xp_total} streak=${xpRow.streak_days}`,
  )

  const again2 = await asService(() => one(`select app_finalize_attempt($1) as r`, [attemptId]))
  check('повторное завершение попытки не начисляет XP дважды', again2?.r?.already_completed === true)

  const progress = await one(
    `select status, completion_pct, attempts_count from lesson_progress
     where student_id = $1 and lesson_id = $2 and module = 'review'`,
    [student, lesson.id],
  )
  check(
    'прогресс при 50% остаётся in_progress',
    progress?.status === 'in_progress' && progress?.attempts_count === 1,
    `status=${progress?.status}`,
  )

  const event = await one(
    `select count(*)::int as c from learning_events where student_id = $1`,
    [student],
  )
  check('учебные события записаны', event.c >= 2, `events=${event.c}`)

  // ---- per-module scoring rules (preview / review / exam) -------------
  const ruleLesson = await one(
    `insert into lessons (course_id, ordinal, title_ru, title_zh, is_published)
     values ($1, 2, 'Правила', '规则', true) returning id`,
    [course.id],
  )
  async function addRuleExercises(module, count) {
    const ids = []
    for (let i = 1; i <= count; i++) {
      const ex = await one(
        `insert into exercises (lesson_id, module, ordinal, type, prompt, options, points)
         values ($1, $2, $3, 'choice', '{"ru":"x","zh":""}'::jsonb, '[]'::jsonb, 10)
         returning id`,
        [ruleLesson.id, module, i],
      )
      ids.push(ex.id)
    }
    return ids
  }
  async function addRuleAttempt(module) {
    const started = await asService(() =>
      one(`select app_start_attempt($1, $2, $3, 'device-aaaaaaaa-1') as r`, [
        student,
        ruleLesson.id,
        module,
      ]),
    )
    return started.r.attempt_id
  }
  async function addRuleAnswer(attemptId, exerciseId, { correct, everWrong, points }) {
    await db.query(
      `insert into exercise_answers
         (attempt_id, exercise_id, student_id, submitted_answer, is_correct, ever_wrong, points_awarded)
       values ($1, $2, $3, '{}'::jsonb, $4, $5, $6)`,
      [attemptId, exerciseId, student, correct, Boolean(everWrong), points ?? 0],
    )
  }
  async function finalizeRuleAttempt(attemptId) {
    const done = await asService(() =>
      one(`select app_finalize_attempt($1) as r`, [attemptId]),
    )
    return done.r
  }
  async function ruleProgress(module) {
    return one(
      `select status, completion_pct, xp_earned, best_score from lesson_progress
       where student_id = $1 and lesson_id = $2 and module = $3`,
      [student, ruleLesson.id, module],
    )
  }

  // Preview: not completed until every final answer is correct, and unscored.
  const previewRuleEx = await addRuleExercises('preview', 2)
  const xpBeforePreview = (await one(`select xp_total from profiles where id = $1`, [student])).xp_total
  const previewFailAttempt = await addRuleAttempt('preview')
  await addRuleAnswer(previewFailAttempt, previewRuleEx[0], { correct: true })
  await addRuleAnswer(previewFailAttempt, previewRuleEx[1], { correct: false, everWrong: true })
  const previewFail = await finalizeRuleAttempt(previewFailAttempt)
  const previewFailProgress = await ruleProgress('preview')
  check(
    'предпросмотр: с неверным ответом модуль не завершён',
    previewFail?.ok === true &&
      previewFailProgress?.status !== 'completed' &&
      previewFailProgress?.xp_earned === 0,
    `status=${previewFailProgress?.status} xp=${previewFailProgress?.xp_earned}`,
  )

  const previewOkAttempt = await addRuleAttempt('preview')
  await addRuleAnswer(previewOkAttempt, previewRuleEx[0], { correct: true, everWrong: true })
  await addRuleAnswer(previewOkAttempt, previewRuleEx[1], { correct: true })
  const previewOk = await finalizeRuleAttempt(previewOkAttempt)
  const previewOkProgress = await ruleProgress('preview')
  const xpAfterPreview = (await one(`select xp_total from profiles where id = $1`, [student])).xp_total
  check(
    'предпросмотр: завершён только когда все ответы в итоге верны, XP=0',
    previewOk?.ok === true &&
      previewOkProgress?.status === 'completed' &&
      previewOkProgress?.xp_earned === 0 &&
      xpAfterPreview === xpBeforePreview,
    `status=${previewOkProgress?.status} xp=${previewOkProgress?.xp_earned} profile_xp=${xpAfterPreview}`,
  )

  // Review: a question that was ever wrong is never counted; pass is > 80.
  const reviewRuleEx = await addRuleExercises('review', 5)
  const reviewLowAttempt = await addRuleAttempt('review')
  for (let i = 0; i < 5; i++) {
    await addRuleAnswer(reviewLowAttempt, reviewRuleEx[i], {
      // 4 first-try correct + 1 corrected: is_correct=true but ever_wrong=true
      correct: true,
      everWrong: i === 4,
      points: i === 4 ? 0 : 10,
    })
  }
  const reviewLow = await finalizeRuleAttempt(reviewLowAttempt)
  const reviewLowProgress = await ruleProgress('review')
  check(
    'повторение: исправленная ошибка не засчитывается (4/5 = 80, не пройдено)',
    reviewLow?.ok === true &&
      reviewLow?.score_pct === 80 &&
      reviewLow?.correct_count === 4 &&
      reviewLowProgress?.status === 'in_progress' &&
      reviewLow?.xp_earned === 40,
    `score=${reviewLow?.score_pct} correct=${reviewLow?.correct_count} status=${reviewLowProgress?.status} xp=${reviewLow?.xp_earned}`,
  )

  const reviewPassAttempt = await addRuleAttempt('review')
  for (let i = 0; i < 5; i++) {
    await addRuleAnswer(reviewPassAttempt, reviewRuleEx[i], { correct: true, points: 10 })
  }
  const reviewPass = await finalizeRuleAttempt(reviewPassAttempt)
  const reviewPassProgress = await ruleProgress('review')
  check(
    'повторение: 5/5 = 100 > 80, модуль пройден',
    reviewPass?.ok === true &&
      reviewPass?.score_pct === 100 &&
      reviewPassProgress?.status === 'completed',
    `score=${reviewPass?.score_pct} status=${reviewPassProgress?.status}`,
  )

  // Exam: a wrong (or ever-wrong) question contributes no points/score.
  const examRuleEx = await addRuleExercises('exam', 4)
  const examRuleAttempt = await addRuleAttempt('exam')
  await addRuleAnswer(examRuleAttempt, examRuleEx[0], { correct: true, points: 10 })
  await addRuleAnswer(examRuleAttempt, examRuleEx[1], { correct: true, points: 10 })
  await addRuleAnswer(examRuleAttempt, examRuleEx[2], { correct: false, everWrong: true, points: 0 })
  await addRuleAnswer(examRuleAttempt, examRuleEx[3], {
    correct: true,
    everWrong: true,
    points: 0,
  })
  const examRule = await finalizeRuleAttempt(examRuleAttempt)
  check(
    'тест: ошибочный/переделанный вопрос не засчитан (2/4 = 50, XP=20)',
    examRule?.ok === true &&
      examRule?.score_pct === 50 &&
      examRule?.correct_count === 2 &&
      examRule?.xp_earned === 20,
    `score=${examRule?.score_pct} correct=${examRule?.correct_count} xp=${examRule?.xp_earned}`,
  )

  // Exam pass mark is now 80 (not 70): 75 stays in progress, 100 completes.
  const exam75Attempt = await addRuleAttempt('exam')
  await addRuleAnswer(exam75Attempt, examRuleEx[0], { correct: true, points: 10 })
  await addRuleAnswer(exam75Attempt, examRuleEx[1], { correct: true, points: 10 })
  await addRuleAnswer(exam75Attempt, examRuleEx[2], { correct: true, points: 10 })
  await addRuleAnswer(exam75Attempt, examRuleEx[3], { correct: false, everWrong: true, points: 0 })
  const exam75 = await finalizeRuleAttempt(exam75Attempt)
  const exam75Progress = await ruleProgress('exam')
  check(
    'тест: 75 баллов недостаточно для следующего урока',
    exam75?.score_pct === 75 && exam75Progress?.status === 'in_progress',
    `score=${exam75?.score_pct} status=${exam75Progress?.status}`,
  )
  const exam100Attempt = await addRuleAttempt('exam')
  for (let i = 0; i < 4; i++) {
    await addRuleAnswer(exam100Attempt, examRuleEx[i], { correct: true, points: 10 })
  }
  const exam100 = await finalizeRuleAttempt(exam100Attempt)
  const exam100Progress = await ruleProgress('exam')
  check(
    'тест: 100 баллов — порог 80 пройден, следующий урок открыт',
    exam100?.score_pct === 100 && exam100Progress?.status === 'completed',
    `score=${exam100?.score_pct} status=${exam100Progress?.status}`,
  )

  // Study cards never contribute to answered/correct totals even if an API
  // client tries to submit an answer for them.
  const studyPreview = await one(
    `insert into exercises (lesson_id, module, ordinal, type, prompt, options, media, points)
     values ($1, 'preview', 3, 'stroke', '{}'::jsonb, '[]'::jsonb, '{}'::jsonb, 10)
     returning id`,
    [ruleLesson.id],
  )
  const previewWithCardStart = await asService(() =>
    one(`select app_start_attempt($1, $2, 'preview', 'device-aaaaaaaa-1') as r`, [
      student,
      ruleLesson.id,
    ]),
  )
  check(
    'новая карточка笔顺 не входит в количество оцениваемых заданий',
    previewWithCardStart?.r?.total_questions === 2,
    `total=${previewWithCardStart?.r?.total_questions}`,
  )
  const previewWithCardAttempt = previewWithCardStart.r.attempt_id
  await addRuleAnswer(previewWithCardAttempt, previewRuleEx[0], { correct: true, points: 0 })
  await addRuleAnswer(previewWithCardAttempt, previewRuleEx[1], { correct: true, points: 0 })
  await addRuleAnswer(previewWithCardAttempt, studyPreview.id, { correct: true, points: 10 })
  const previewWithCard = await finalizeRuleAttempt(previewWithCardAttempt)
  check(
    'ответ на учебную карточку не завышает итог (2/2 = 100)',
    previewWithCard?.score_pct === 100 &&
      previewWithCard?.total_questions === 2 &&
      previewWithCard?.correct_count === 2 &&
      previewWithCard?.answered_count === 2,
    `score=${previewWithCard?.score_pct} total=${previewWithCard?.total_questions} correct=${previewWithCard?.correct_count} answered=${previewWithCard?.answered_count}`,
  )

  // ---- device reset by owner teacher --------------------------------
  const reset = await asService(() =>
    one(`select app_reset_student_devices($1, $2) as r`, [student, teacherA]),
  )
  check('преподаватель может сбросить устройства своего студента', reset?.r?.ok === true)

  const activeAfterReset = await one(
    `select count(*)::int as c from device_sessions where user_id = $1 and is_active and revoked_at is null`,
    [student],
  )
  check('после сброса активных устройств нет', activeAfterReset.c === 0, `count=${activeAfterReset.c}`)

  const lockedOut = await asUser(student, 'device-aaaaaaaa-1', () =>
    one(`select count(*)::int as c from courses`),
  )
  check('после сброса устройство теряет доступ к данным', lockedOut.c === 0)

  // ---- teacher device limit ------------------------------------------
  for (let i = 1; i <= 5; i++) {
    await asService(() =>
      one(`select app_register_device($1, $2, 'PC', 'ua', 'login') as r`, [
        teacherA,
        `teacher-device-${i}-xxxx`,
      ]),
    )
  }
  const teacherSixth = await asService(() =>
    one(`select app_register_device($1, 'teacher-device-6-xxxx', 'PC', 'ua', 'login') as r`, [teacherA]),
  )
  check(
    'преподаватель ограничен 5 устройствами',
    teacherSixth?.r?.ok === false && teacherSixth?.r?.limit === 5,
    `bound=${teacherSixth?.r?.bound_count}/${teacherSixth?.r?.limit}`,
  )

  // ---- cannot start an unassigned lesson ------------------------------
  const notAssigned = await asService(() =>
    one(`select app_start_attempt($1, $2, 'review', null) as r`, [otherStudent, lesson.id]),
  )
  check(
    'нельзя начать урок, который не назначен',
    notAssigned?.r?.ok === false && notAssigned?.r?.code === 'NOT_ASSIGNED',
    `code=${notAssigned?.r?.code}`,
  )

  // ---- summary -------------------------------------------------------
  const failed = results.filter((r) => !r.passed)
  console.log(`\n--- Итог / Summary ---`)
  console.log(`Проверок: ${results.length}, успешно: ${results.length - failed.length}, ошибок: ${failed.length}`)
  if (failed.length > 0) {
    failed.forEach((f) => console.error(`  ✗ ${f.name}: ${f.detail}`))
    process.exitCode = 1
  } else {
    console.log('✓ База данных ведёт себя как задумано.\n')
  }
}

try {
  await main()
} catch (err) {
  console.error('\n✗ Тест прерван:', err.message)
  console.error(err.stack?.split('\n').slice(0, 6).join('\n'))
  process.exitCode = 1
} finally {
  await db.close()
}
