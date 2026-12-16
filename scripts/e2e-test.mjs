#!/usr/bin/env node
/**
 * End-to-end test against the LIVE Supabase project.
 *
 * It exercises the real stack exactly like the browser will:
 *   teacher login + device binding
 *   -> create-student Edge Function
 *   -> student login + device binding
 *   -> assigned courses visible, unassigned hidden
 *   -> start attempt, grade every preview exercise, finalize
 *   -> score, XP and progress written server-side
 *   -> third device rejected (DEVICE_LIMIT)
 *   -> answer keys unreadable by the student
 *
 * Usage: npm run test:e2e
 *
 * It creates a temporary student and deletes it at the end. The teacher
 * account is left untouched.
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const teacherUsername = process.env.E2E_TEACHER || 'teacher'
const teacherPassword = process.env.E2E_TEACHER_PASSWORD || 'HSK3teacher2026x7Kq'
const domain = process.env.STUDENT_EMAIL_DOMAIN || 'hsk3.local'

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

function clientFor(deviceId) {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { 'x-device-id': deviceId } },
  })
}

async function login(client, email, password) {
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`login ${email}: ${error.message}`)
  return data.session
}

async function registerDevice(client, deviceId, action = 'login', locale) {
  const { data, error } = await client.functions.invoke('register-device', {
    body: { device_id: deviceId, label: 'e2e test', user_agent: 'node-e2e', action, locale },
  })
  return { data, error }
}

/** Build the correct response payload for an exercise from its protected key. */
function correctResponse(exercise, key) {
  const a = key.answer ?? {}
  switch (exercise.type) {
    case 'choice':
      return { option_id: a.correct_option_id }
    case 'tone':
      return { tone: a.tone }
    case 'input': {
      // Typed answers: pinyin / hanzi use `accepted`; translations into the
      // learner's language use accepted_ru / accepted_en.
      const list = Array.isArray(a.accepted) && a.accepted.length
        ? a.accepted
        : Array.isArray(a.accepted_ru) && a.accepted_ru.length
          ? a.accepted_ru
          : a.accepted_en ?? []
      return { text: list[0] ?? '' }
    }
    case 'order':
      return { order: a.order }
    case 'match':
      return { pairs: Object.entries(a.map ?? {}).map(([left, right]) => ({ left, right })) }
    case 'speech':
      return { transcript: a.target }
    default:
      return {}
  }
}

async function main() {
  console.log('\n=== E2E тест живого проекта / Live end-to-end test ===\n')
  console.log(`Проект: ${url}\n`)

  if (!url || !anonKey || !serviceKey) {
    console.error('✗ Нужны VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY')
    process.exit(1)
  }

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  // ---- reference data ------------------------------------------------
  const { data: course } = await admin
    .from('courses')
    .select('id, code, title_ru, lessons(id, ordinal)')
    .eq('code', process.env.E2E_COURSE_CODE || 'new-hsk1')
    .maybeSingle()

  if (!course) {
    console.error('✗ Курс new-hsk1 не найден — выполните npm run seed')
    process.exit(1)
  }
  const lessonId = course.lessons.sort((a, b) => a.ordinal - b.ordinal)[0].id
  check('курс и урок найдены', Boolean(course.id && lessonId), course.title_ru)

  // ---- teacher -------------------------------------------------------
  const teacherDevice = `e2e-teacher-${Date.now().toString(36)}`
  const teacher = clientFor(teacherDevice)
  await login(teacher, `${teacherUsername}@${domain}`, teacherPassword)
  const teacherReg = await registerDevice(teacher, teacherDevice)
  check(
    'преподаватель: вход и привязка устройства',
    !teacherReg.error && teacherReg.data?.ok === true,
    teacherReg.error?.message ?? `limit=${teacherReg.data?.device?.limit}`,
  )

  // ---- create student ------------------------------------------------
  const suffix = Date.now().toString(36).slice(-5)
  const username = `e2e_${suffix}`
  const password = `E2ePass${suffix}!`
  const created = await teacher.functions.invoke('create-student', {
    body: { username, password, display_name: 'E2E Student', course_ids: [course.id] },
  })
  check(
    'create-student: аккаунт создан',
    !created.error && created.data?.ok === true,
    created.error?.message ?? username,
  )
  const studentId = created.data?.student?.id

  if (!studentId) {
    console.error('✗ Без студента продолжать нельзя')
    process.exit(1)
  }

  try {
    // ---- student login + devices ------------------------------------
    const device1 = `e2e-student-${suffix}-a`
    const device2 = `e2e-student-${suffix}-b`
    const device3 = `e2e-student-${suffix}-c`

    const student = clientFor(device1)
    await login(student, `${username}@${domain}`, password)
    // Device 1 logs in through the RUSSIAN track.
    const reg1 = await registerDevice(student, device1, 'login', 'ru')
    check('студент: устройство №1 разрешено', reg1.data?.ok === true, `bound=${reg1.data?.device?.bound_count}/2`)

    const student2 = clientFor(device2)
    await login(student2, `${username}@${domain}`, password)
    // Device 2 logs in through the ENGLISH track: the quota is shared.
    const reg2 = await registerDevice(student2, device2, 'login', 'en')
    check('студент: устройство №2 разрешено (другой трек)', reg2.data?.ok === true, `bound=${reg2.data?.device?.bound_count}/2`)

    const student3 = clientFor(device3)
    await login(student3, `${username}@${domain}`, password)
    const reg3 = await registerDevice(student3, device3, 'login', 'en')
    const limitHit = Boolean(reg3.error) || reg3.data?.ok === false
    check(
      'студент: устройство №3 отклонено несмотря на другой трек',
      limitHit,
      reg3.error?.message ?? 'unexpected success',
    )

    // rejected device must not read course data
    const deniedCourses = await student3.from('courses').select('id').limit(1)
    check(
      'отклонённое устройство не видит курсы',
      (deniedCourses.data ?? []).length === 0,
      deniedCourses.error?.message ?? 'rows=0',
    )

    // ---- RLS / content visibility -----------------------------------
    const myCourses = await student.from('courses').select('id, code')
    check('студент видит назначенный курс', (myCourses.data ?? []).length === 1, `rows=${(myCourses.data ?? []).length}`)

    const keysAttempt = await student.from('exercise_keys').select('exercise_id').limit(1)
    check(
      'студент НЕ читает exercise_keys',
      Boolean(keysAttempt.error) || (keysAttempt.data ?? []).length === 0,
      keysAttempt.error?.code ?? 'rows=0',
    )

    const progressWrite = await student
      .from('lesson_progress')
      .insert({ student_id: studentId, lesson_id: lessonId, module: 'preview', completion_pct: 100 })
    check('студент НЕ может писать прогресс напрямую', Boolean(progressWrite.error), progressWrite.error?.code ?? '')

    const roleChange = await student.from('profiles').update({ role: 'teacher' }).eq('id', studentId)
    check('студент НЕ может сменить роль', Boolean(roleChange.error), roleChange.error?.code ?? '')

    // ---- preview attempt: grade every task --------------------------
    const { data: exercises } = await student
      .from('exercises')
      .select('id, ordinal, type, prompt, options, points')
      .eq('lesson_id', lessonId)
      .eq('module', 'preview')
      .eq('is_active', true)
      .order('ordinal')

    check('задания предпросмотра загружены', (exercises ?? []).length > 0, `${(exercises ?? []).length} шт.`)

    const started = await student.functions.invoke('submit-exam', {
      body: { action: 'start', lesson_id: lessonId, module: 'preview' },
    })
    const attemptId = started.data?.attempt?.id
    check(
      'submit-exam: попытка открыта',
      !started.error && Boolean(attemptId),
      started.error?.message ?? `total=${started.data?.total_questions}`,
    )

    const { data: keyRows } = await admin
      .from('exercise_keys')
      .select('exercise_id, answer')
      .in('exercise_id', (exercises ?? []).map((e) => e.id))
    const keyByExercise = Object.fromEntries((keyRows ?? []).map((k) => [k.exercise_id, k]))

    let graded = 0
    let failures = 0
    for (const ex of exercises ?? []) {
      if (ex.type === 'intro') continue
      const key = keyByExercise[ex.id]
      if (!key) {
        failures += 1
        continue
      }
      const res = await student.functions.invoke('submit-exam', {
        body: {
          action: 'grade',
          attempt_id: attemptId,
          lesson_id: lessonId,
          module: 'preview',
          exercise_id: ex.id,
          response: correctResponse(ex, key),
        },
      })
      if (res.error || res.data?.is_correct !== true) {
        failures += 1
        console.log(`   ! ${ex.type} (${ex.ordinal}): ${res.error?.message ?? JSON.stringify(res.data).slice(0, 120)}`)
      } else {
        graded += 1
      }
    }
    check('все задания оценены сервером как верные', failures === 0, `${graded} оценено, ${failures} ошибок`)

    const finalized = await student.functions.invoke('submit-exam', {
      body: { action: 'finalize', attempt_id: attemptId, lesson_id: lessonId, module: 'preview' },
    })
    check(
      'finalize: 100% (предпросмотр без баллов, XP=0)',
      finalized.data?.score_pct === 100 && finalized.data?.xp_earned === 0,
      `score=${finalized.data?.score_pct}% xp=${finalized.data?.xp_earned}`,
    )

    const progress = await student
      .from('lesson_progress')
      .select('status, completion_pct, best_score, xp_earned')
      .eq('lesson_id', lessonId)
      .eq('module', 'preview')
      .maybeSingle()
    check(
      'прогресс записан и модуль завершён',
      progress.data?.status === 'completed' && progress.data?.completion_pct === 100,
      JSON.stringify(progress.data),
    )

    // ---- review: translation grading per track -----------------------
    const { data: reviewRows } = await student
      .from('exercises')
      .select('id, type, ordinal, prompt')
      .eq('lesson_id', lessonId)
      .eq('module', 'review')
      .eq('is_active', true)
      .order('ordinal')

    const nativeExercise = (reviewRows ?? []).find(
      (e) => e.type === 'input' && e.prompt?.input_mode === 'native',
    )
    check('в повторении есть перевод на родной язык', Boolean(nativeExercise), nativeExercise?.prompt?.ru ?? '')

    if (nativeExercise) {
      const { data: nativeKey } = await admin
        .from('exercise_keys')
        .select('answer, explanation_en, explanation_ru')
        .eq('exercise_id', nativeExercise.id)
        .maybeSingle()

      const reviewStart = await student.functions.invoke('submit-exam', {
        body: { action: 'start', lesson_id: lessonId, module: 'review' },
      })
      const reviewAttemptId = reviewStart.data?.attempt?.id

      const enText = nativeKey?.answer?.accepted_en?.[0]
      const enGrade = await student.functions.invoke('submit-exam', {
        body: {
          action: 'grade',
          attempt_id: reviewAttemptId,
          lesson_id: lessonId,
          module: 'review',
          exercise_id: nativeExercise.id,
          response: { text: enText },
          locale: 'en',
        },
      })
      check(
        'EN-трек: перевод на английский засчитан',
        !enGrade.error && enGrade.data?.is_correct === true,
        enGrade.error?.message ?? `answer="${enText}"`,
      )
      check(
        'EN-трек: объяснение пришло на английском',
        Boolean(enGrade.data?.explanation?.en),
        enGrade.data?.explanation?.en?.slice(0, 60) ?? '',
      )
      check(
        'EN-трек: display собран из английского варианта',
        Boolean(enGrade.data?.correct_answer?.display) &&
          !/[\u0400-\u04FF]/.test(enGrade.data?.correct_answer?.display ?? ''),
        enGrade.data?.correct_answer?.display ?? '',
      )

      const ruText = nativeKey?.answer?.accepted_ru?.[0]
      const ruGrade = await student.functions.invoke('submit-exam', {
        body: {
          action: 'grade',
          attempt_id: reviewAttemptId,
          lesson_id: lessonId,
          module: 'review',
          exercise_id: nativeExercise.id,
          response: { text: ruText },
          locale: 'ru',
        },
      })
      check(
        'RU-трек: перевод на русский засчитан',
        !ruGrade.error && ruGrade.data?.is_correct === true,
        ruGrade.error?.message ?? `answer="${ruText}"`,
      )

      // A review question answered wrong once never scores again, even after
      // it is corrected in the retry queue.
      const reviewChoice = (reviewRows ?? []).find((e) => e.type === 'choice')
      if (reviewChoice) {
        const { data: choiceKey } = await admin
          .from('exercise_keys')
          .select('answer')
          .eq('exercise_id', reviewChoice.id)
          .maybeSingle()
        const wrongChoice = await student.functions.invoke('submit-exam', {
          body: {
            action: 'grade',
            attempt_id: reviewAttemptId,
            lesson_id: lessonId,
            module: 'review',
            exercise_id: reviewChoice.id,
            response: { option_id: '__wrong__' },
            locale: 'en',
          },
        })
        check(
          'повторение: ошибка фиксируется (ever_wrong), баллов нет',
          wrongChoice.data?.is_correct === false &&
            wrongChoice.data?.ever_wrong === true &&
            wrongChoice.data?.points_awarded === 0,
          JSON.stringify(wrongChoice.data ?? wrongChoice.error),
        )
        const fixedChoice = await student.functions.invoke('submit-exam', {
          body: {
            action: 'grade',
            attempt_id: reviewAttemptId,
            lesson_id: lessonId,
            module: 'review',
            exercise_id: reviewChoice.id,
            response: correctResponse(reviewChoice, choiceKey),
            locale: 'en',
          },
        })
        check(
          'повторение: переделанный вопрос верный, но 0 баллов',
          fixedChoice.data?.is_correct === true &&
            fixedChoice.data?.ever_wrong === true &&
            fixedChoice.data?.points_awarded === 0,
          JSON.stringify(fixedChoice.data ?? fixedChoice.error),
        )
      }

      // Close the review attempt so no dangling in-progress rows remain.
      await student.functions.invoke('submit-exam', {
        body: { action: 'finalize', attempt_id: reviewAttemptId, lesson_id: lessonId, module: 'review' },
      })
    }

    // ---- teacher sees the result ------------------------------------
    const teacherAttempts = await teacher
      .from('exercise_attempts')
      .select('id, score_pct, status')
      .eq('student_id', studentId)
    check(
      'преподаватель видит результат студента',
      (teacherAttempts.data ?? []).some((a) => a.status === 'completed' && a.score_pct === 100),
      `${(teacherAttempts.data ?? []).length} попыток`,
    )

    // ---- teacher resets devices -------------------------------------
    const reset = await teacher.functions.invoke('register-device', {
      body: { action: 'reset', student_id: studentId },
    })
    check('преподаватель сбросил устройства студента', !reset.error && reset.data?.ok === true, `revoked=${reset.data?.revoked}`)

    const afterReset = await student.from('courses').select('id')
    check(
      'после сброса устройство теряет доступ к данным',
      (afterReset.data ?? []).length === 0,
      afterReset.error?.message ?? 'rows=0',
    )
  } finally {
    // ---- cleanup -----------------------------------------------------
    // Free the teacher device slot taken by this run (the teacher limit is 5).
    try {
      await teacher.functions.invoke('register-device', {
        body: { action: 'logout', device_id: teacherDevice, label: 'e2e test', user_agent: 'node-e2e' },
      })
    } catch {
      /* best effort */
    }
    const del = await admin.auth.admin.deleteUser(studentId)
    console.log(`\n${del.error ? '! не удалось удалить тестового студента' : '· тестовый студент удалён'}`)
  }

  const failed = results.filter((r) => !r.ok)
  console.log(`\n--- Итог ---\nПроверок: ${results.length}, успешно: ${results.length - failed.length}, ошибок: ${failed.length}`)
  if (failed.length) {
    failed.forEach((f) => console.error(`  ✗ ${f.name}: ${f.detail}`))
    process.exit(1)
  }
  console.log('✓ Сквозной сценарий работает на живом проекте.\n')
}

main().catch((err) => {
  console.error(`\n✗ E2E прерван: ${err.message}\n`)
  process.exit(1)
})
