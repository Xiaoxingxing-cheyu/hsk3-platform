import './env.mjs'
import { chromium } from 'playwright-core'
import { createClient } from '@supabase/supabase-js'

/**
 * UI rules regression:
 *   - review score <= 80 keeps the lesson test locked with the required prompt;
 *   - review score > 80 unlocks the test (also via direct URL guard);
 *   - in the exam a wrong answer shows only the error, does not retry and does
 *     not add the task to the end; the wrong task does not score.
 *
 * Usage: npm run test:rules
 */
const BASE = (process.env.E2E_BASE_URL || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5173').replace(/\/$/, '')
let failures = 0
function check(name, ok, extra = '') {
  if (!ok) failures += 1
  console.log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`)
}

const admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true })
let sid = null
try {
  const username = 'rules_' + Date.now().toString(36).slice(-5)
  const password = 'RulesCheck1'
  const { data: teacher } = await admin.from('profiles').select('id').eq('username', 'teacher').maybeSingle()
  const { data: course } = await admin.from('courses').select('id').eq('code', 'new-hsk1').maybeSingle()
  const { data: lesson } = await admin.from('lessons').select('id').eq('course_id', course.id).eq('ordinal', 1).maybeSingle()
  const created = await admin.auth.admin.createUser({
    email: `${username}@hsk3.local`, password, email_confirm: true,
    user_metadata: { username, role: 'student', teacher_id: teacher.id, display_name: username },
  })
  sid = created.data.user.id
  await admin.from('student_courses').insert({ student_id: sid, course_id: course.id, assigned_by: teacher.id })

  const { data: examExercises } = await admin
    .from('exercises')
    .select('id, type, ordinal, prompt, options, media')
    .eq('lesson_id', lesson.id)
    .eq('module', 'exam')
    .eq('is_active', true)
    .order('ordinal')
  const { data: keys } = await admin
    .from('exercise_keys')
    .select('exercise_id, answer')
    .in('exercise_id', examExercises.map((e) => e.id))
  const keyById = Object.fromEntries(keys.map((k) => [k.exercise_id, k.answer]))

  // Simulate completed pre-study and a completed review with only 75 points
  // (status=completed but best_score<=80 → the lesson test must stay locked).
  await admin.from('lesson_progress').upsert(
    [
      { student_id: sid, lesson_id: lesson.id, module: 'preview', status: 'completed', completion_pct: 100, best_score: 100, xp_earned: 0 },
      { student_id: sid, lesson_id: lesson.id, module: 'review', status: 'completed', completion_pct: 75, best_score: 75, xp_earned: 0 },
    ],
    { onConflict: 'student_id,lesson_id,module' },
  )

  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  await ctx.addInitScript(() => {
    window.__recognitionText = '你好'
    class FakeRecognition {
      start() {
        setTimeout(() => {
          this.onresult?.({ results: [[{ transcript: window.__recognitionText || '你好' }]] })
          this.onend?.()
        }, 30)
      }
      stop() { this.onend?.() }
    }
    window.SpeechRecognition = FakeRecognition
    window.webkitSpeechRecognition = FakeRecognition
  })
  const page = await ctx.newPage()
  page.on('pageerror', (err) => console.log('PAGEERROR:', err.message))

  await page.goto(`${BASE}/en/login`, { waitUntil: 'networkidle' })
  await page.fill('#login-identifier', username)
  await page.fill('#login-password', password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/student$/, { timeout: 20000 })
  await page.goto(`${BASE}/en/student/lessons/${lesson.id}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.module-card', { timeout: 15000 })

  check('review score 75 keeps the exam locked', (await page.locator('.btn.is-locked').count()) === 1)
  await page.locator('.btn.is-locked').first().click()
  await page.waitForSelector('.toast', { timeout: 5000 })
  const toast = (await page.locator('.toast').first().innerText()).replace(/\s+/g, ' ')
  check(
    'exam lock toast contains the required prompt',
    /raise your Review score above 80/i.test(toast) && toast.includes('请将课后复习模块的分数提高到80分以上哦！'),
    toast.slice(0, 120),
  )
  await page.waitForTimeout(1000)

  await page.goto(`${BASE}/en/student/lessons/${lesson.id}/exam`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.empty', { timeout: 15000 })
  const deep = (await page.locator('.empty').innerText()).replace(/\s+/g, ' ')
  check(
    'direct exam URL is blocked with the same prompt',
    /raise your Review score above 80/i.test(deep) && deep.includes('请将课后复习模块的分数提高到80分以上哦！'),
    deep.slice(0, 100),
  )

  // Raise the review score to 90 → exam must unlock.
  await admin
    .from('lesson_progress')
    .update({ status: 'completed', completion_pct: 100, best_score: 90 })
    .eq('student_id', sid)
    .eq('lesson_id', lesson.id)
    .eq('module', 'review')
  await page.goto(`${BASE}/en/student/lessons/${lesson.id}`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.module-card', { timeout: 15000 })
  check('review score 90 unlocks the exam', (await page.locator('.btn.is-locked').count()) === 0 && (await page.locator('a[href$="/exam"]').count()) === 1)
  await page.locator('a[href$="/exam"]').click()
  await page.waitForSelector('.ex', { timeout: 15000 })

  const first = examExercises[0]
  const firstKey = keyById[first.id]
  check('exam starts with a choice task', first.type === 'choice', first.type)
  const options = first.options
  const correctIdx = options.findIndex((o) => o.id === firstKey.correct_option_id)
  const wrongIdx = correctIdx === 0 ? 1 : 0
  await page.locator('.option').nth(wrongIdx).click()
  await page.locator('.runner__actions button').click()
  await page.waitForSelector('.feedback', { timeout: 20000 })
  const wrongTitle = (await page.locator('.feedback__title').innerText()).replace(/\s+/g, ' ')
  check('exam wrong: only an error, no Try again', /Incorrect/i.test(wrongTitle) && !/Try again/i.test(wrongTitle), wrongTitle.slice(0, 60))
  check('exam wrong: no correct answer shown', (await page.locator('.feedback__answer').count()) === 0)
  check('exam wrong: no explanation shown', (await page.locator('.feedback__body').count()) === 0)
  check('exam wrong: correct option is not highlighted', (await page.locator('.option.is-correct').count()) === 0)

  await page.locator('.runner__actions button').click() // Continue
  await page.waitForFunction(
    (want) => {
      const el = document.querySelector('.runner__meta > span')
      return el && el.textContent.replace(/\s+/g, ' ').trim() === want
    },
    `2 / ${examExercises.length}`,
    { timeout: 15000 },
  )
  check('exam wrong: Continue goes straight to the next task', true)
  check('exam wrong: no retry banner / no queue', (await page.locator('.retry-banner').count()) === 0)

  async function answerCorrectly(ex) {
    const key = keyById[ex.id]
    switch (ex.type) {
      case 'choice':
        await page.locator('.option').nth(ex.options.findIndex((o) => o.id === key.correct_option_id)).click()
        break
      case 'tone':
        await page.locator('.tone-chip').nth(Number(key.tone) - 1).click()
        break
      case 'match': {
        const lefts = ex.options.filter((o) => o.side === 'left').map((o) => o.id)
        const rights = ex.options.filter((o) => o.side === 'right').map((o) => o.id)
        const leftCol = page.locator('.grid.grid--2 .stack').nth(0)
        const rightCol = page.locator('.grid.grid--2 .stack').nth(1)
        for (const leftId of lefts) {
          await leftCol.locator('.option').nth(lefts.indexOf(leftId)).click()
          await rightCol.locator('.option').nth(rights.indexOf(key.map[leftId])).click()
        }
        break
      }
      case 'order':
        for (const id of key.order) {
          const token = ex.options.find((o) => o.id === id)
          await page.locator('.word-bank .token').filter({ hasText: token.text }).first().click()
        }
        break
      case 'input': {
        const mode = ex.prompt?.input_mode || 'hanzi'
        const list = mode === 'native' ? key.accepted_en ?? key.accepted_ru ?? [] : key.accepted ?? []
        await page.locator('.ex input[type="text"]').first().fill(list[0] ?? '')
        break
      }
      case 'speech':
        await page.evaluate((t) => { window.__recognitionText = t }, key.target)
        await page.locator('.mic-btn').click()
        await page.waitForFunction(() => {
          const el = document.querySelector('.transcript')
          return el && el.textContent.trim().length > 0
        }, { timeout: 5000 })
        break
      default:
        break
    }
  }

  for (let pos = 1; pos < examExercises.length; pos++) {
    await answerCorrectly(examExercises[pos])
    await page.locator('.runner__actions button').click()
    await page.waitForSelector('.feedback', { timeout: 20000 })
    const title = (await page.locator('.feedback__title').innerText()).replace(/\s+/g, ' ')
    check(`exam task ${pos + 1} answered correctly`, /Correct answer/.test(title), title.slice(0, 50))
    await page.locator('.runner__actions button').click()
    if (pos < examExercises.length - 1) {
      await page.waitForFunction(
        (want) => {
          const el = document.querySelector('.runner__meta > span')
          return el && el.textContent.replace(/\s+/g, ' ').trim() === want
        },
        `${pos + 2} / ${examExercises.length}`,
        { timeout: 15000 },
      )
    }
  }
  await page.waitForSelector('.result', { timeout: 25000 })
  const resultText = (await page.locator('.result').innerText()).replace(/\s+/g, ' ')
  check('exam result: 9/10 = 90%', /90%/.test(await page.locator('.result__score').innerText()) && /9\s*\/\s*10/.test(resultText), resultText.slice(0, 120))
  check('exam result: one wrong task', (await page.locator('.review-row--bad').count()) === 1)
  await page.screenshot({ path: '.tmp/shots/50-exam-result-en.png', fullPage: true })

  const { data: examAttempt } = await admin
    .from('exercise_attempts')
    .select('id, total_questions, correct_count, answered_count, score_pct, xp_earned')
    .eq('student_id', sid)
    .eq('lesson_id', lesson.id)
    .eq('module', 'exam')
    .order('attempt_no', { ascending: false })
    .limit(1)
    .maybeSingle()
  check(
    'exam saved: 10 answered, 9 correct, 90%, wrong not counted',
    examAttempt?.total_questions === 10 && examAttempt?.answered_count === 10 && examAttempt?.correct_count === 9 && Number(examAttempt?.score_pct) === 90,
    JSON.stringify(examAttempt),
  )
  const { data: firstAnswer } = await admin
    .from('exercise_answers')
    .select('is_correct, ever_wrong, points_awarded')
    .eq('attempt_id', examAttempt.id)
    .eq('exercise_id', first.id)
    .maybeSingle()
  check(
    'exam wrong task has 0 points and no retry credit',
    firstAnswer?.is_correct === false && firstAnswer?.ever_wrong === true && firstAnswer?.points_awarded === 0,
    JSON.stringify(firstAnswer),
  )
} catch (err) {
  failures += 1
  console.log('SCRIPT ERROR:', err.message, '|', (err.stack || '').split('\n').slice(0, 4).join(' '))
} finally {
  await browser.close().catch(() => {})
  if (sid) {
    await admin.from('lesson_progress').delete().eq('student_id', sid)
    await admin.from('exercise_attempts').delete().eq('student_id', sid)
    await admin.auth.admin.deleteUser(sid)
  }
  console.log(`DONE failures=${failures}`)
  process.exitCode = failures ? 1 : 0
}
