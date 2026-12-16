import './env.mjs'
import { chromium } from 'playwright-core'
import { createClient } from '@supabase/supabase-js'
import { mkdirSync } from 'node:fs'

const BASE = (process.env.E2E_BASE_URL || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5173').replace(/\/$/, '')
const log = (...a) => console.log(a.join(' '))
mkdirSync('.tmp/shots', { recursive: true })
let failures = 0
function check(name, ok, extra = '') {
  if (!ok) failures += 1
  log(`${ok ? '✓' : '✗'} ${name}${extra ? ' — ' + extra : ''}`)
}

const admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true })
let sid = null
try {
  const username = 'retry_' + Date.now().toString(36).slice(-5)
  const password = 'RetryFlow1'
  const { data: teacher } = await admin.from('profiles').select('id').eq('username', 'teacher').maybeSingle()
  const { data: course } = await admin.from('courses').select('id').eq('code', 'new-hsk1').maybeSingle()
  const { data: lesson } = await admin.from('lessons').select('id').eq('course_id', course.id).eq('ordinal', 1).maybeSingle()
  const created = await admin.auth.admin.createUser({
    email: `${username}@hsk3.local`, password, email_confirm: true,
    user_metadata: { username, role: 'student', teacher_id: teacher.id, display_name: username },
  })
  sid = created.data.user.id
  await admin.from('student_courses').insert({ student_id: sid, course_id: course.id, assigned_by: teacher.id })

  const { data: previewExercises } = await admin
    .from('exercises')
    .select('id, type, ordinal, prompt, options, media')
    .eq('lesson_id', lesson.id)
    .eq('module', 'preview')
    .eq('is_active', true)
    .order('ordinal')
  const { data: keys } = await admin
    .from('exercise_keys')
    .select('exercise_id, answer')
    .in('exercise_id', previewExercises.map((e) => e.id))
  const keyById = Object.fromEntries(keys.map((k) => [k.exercise_id, k.answer]))
  const promptOf = (ex) => ex.prompt?.en ?? ex.prompt?.ru ?? ''

  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } })
  await ctx.addInitScript(() => {
    // Fake speech synthesis so we can observe start/stop.
    window.__speechState = { spoken: [], cancels: 0, playing: false }
    class FakeUtterance {
      constructor(text) { this.text = text; this.lang = ''; this.rate = 1; this.pitch = 1; this.onend = null; this.onerror = null }
    }
    window.SpeechSynthesisUtterance = FakeUtterance
    try {
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [],
          speak: (u) => {
            window.__speechState.playing = true
            window.__speechState.spoken.push(u.text)
            u.__timer = setTimeout(() => {
              if (window.__speechState.playing) {
                window.__speechState.playing = false
                u.onend?.()
              }
            }, 1200)
          },
          cancel: () => {
            window.__speechState.playing = false
            window.__speechState.cancels += 1
          },
        },
      })
    } catch (e) { window.__speechError = String(e) }
    // Fake speech recognition: report a transcript we set right before clicking.
    class FakeRecognition {
      start() {
        setTimeout(() => {
          const text = window.__recognitionText || '你好'
          this.onresult?.({ results: [[{ transcript: text }]] })
          this.onend?.()
        }, 30)
      }
      stop() { this.onend?.() }
    }
    window.SpeechRecognition = FakeRecognition
    window.webkitSpeechRecognition = FakeRecognition
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => log('PAGEERROR:', e.message))
  page.on('console', (m) => { if (m.type() === 'error') log('CONSOLE.ERROR:', m.text().slice(0, 300)) })

  await page.goto(`${BASE}/en/login`, { waitUntil: 'networkidle' })
  await page.fill('#login-identifier', username)
  await page.fill('#login-password', password)
  await page.click('button[type="submit"]')
  await page.waitForURL(/\/student$/, { timeout: 20000 })
  await page.goto(`${BASE}/en/student/lessons/${lesson.id}/preview`, { waitUntil: 'networkidle' })
  await page.waitForSelector('.ex', { timeout: 20000 })

  const queue = previewExercises.map((exercise) => ({ exercise, redo: false }))
  let pos = 0
  const counter = async () => (await page.locator('.runner__meta > span').first().innerText()).replace(/\s+/g, ' ').trim()
  const speech = () => page.evaluate(() => window.__speechState)
  const waitCounter = async () => {
    const expected = `${pos + 1} / ${queue.length}`
    await page.waitForFunction(
      (want) => {
        const el = document.querySelector('.runner__meta > span')
        return el && el.textContent.replace(/\s+/g, ' ').trim() === want
      },
      expected,
      { timeout: 15000 },
    )
  }
  const clickPrimary = async () => {
    const btn = page.locator('.runner__actions button')
    await btn.click({ timeout: 8000 })
  }
  const waitFeedback = async () => {
    await page.waitForSelector('.feedback', { timeout: 20000 })
  }
  const waitNextOrResult = async () => {
    await page.waitForFunction(
      () => {
        const btn = document.querySelector('.runner__actions button')
        return !btn || !btn.disabled || document.querySelector('.feedback') || document.querySelector('.result') || document.querySelector('.config-screen')
      },
      { timeout: 20000 },
    ).catch(() => {})
  }

  let testedMatchUnpair = false
  async function answerCorrectly(ex) {
    const key = keyById[ex.id]
    switch (ex.type) {
      case 'choice': {
        const idx = ex.options.findIndex((o) => o.id === key.correct_option_id)
        await page.locator('.option').nth(idx).click()
        break
      }
      case 'tone':
        await page.locator('.tone-chip').nth(Number(key.tone) - 1).click()
        break
      case 'match': {
        const lefts = ex.options.filter((o) => o.side === 'left').map((o) => o.id)
        const rights = ex.options.filter((o) => o.side === 'right').map((o) => o.id)
        const leftCol = page.locator('.grid.grid--2 .stack').nth(0)
        const rightCol = page.locator('.grid.grid--2 .stack').nth(1)
        for (const leftId of lefts) {
          const rightId = key.map[leftId]
          await leftCol.locator('.option').nth(lefts.indexOf(leftId)).click()
          await rightCol.locator('.option').nth(rights.indexOf(rightId)).click()
        }
        if (!testedMatchUnpair) {
          testedMatchUnpair = true
          const chainCount = () => leftCol.locator('.option').filter({ hasText: '🔗' }).count()
          const rightIdx0 = rights.indexOf(key.map[lefts[0]])
          const totalChains = await chainCount()
          // un-pair from the LEFT side (the paired item must stay clickable)
          await leftCol.locator('.option').nth(0).click()
          const afterLeftUnpair = await chainCount()
          check(
            'match: paired left item can be unpaired, not only selected',
            afterLeftUnpair === totalChains - 1,
            `${totalChains} -> ${afterLeftUnpair}`,
          )
          await leftCol.locator('.option').nth(0).click()
          await rightCol.locator('.option').nth(rightIdx0).click()
          // un-pair from the RIGHT side
          const beforeRight = await chainCount()
          await rightCol.locator('.option').nth(rightIdx0).click()
          const afterRightUnpair = await chainCount()
          check(
            'match: paired right item can be unpaired too',
            afterRightUnpair === beforeRight - 1,
            `${beforeRight} -> ${afterRightUnpair}`,
          )
          // re-pair starting from the right side (selection on either side)
          await rightCol.locator('.option').nth(rightIdx0).click()
          await leftCol.locator('.option').nth(0).click()
          check('match: re-pair restores the full set', (await chainCount()) === beforeRight)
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

  // ---- 1. objectives intro ------------------------------------------------
  check('first card is intro', queue[0].exercise.type === 'intro')
  await clickPrimary()
  pos = 1
  await waitCounter()

  // ---- 2. dialogue: audio toggle + stop on Continue -----------------------
  let s = await speech()
  const spokenBefore = s.spoken.length
  await page.getByRole('button', { name: /Listen to the dialogue/i }).click()
  await page.waitForTimeout(150)
  s = await speech()
  check('dialogue audio starts', s.spoken.length > spokenBefore, `spoken=${s.spoken.length}`)
  await page.getByRole('button', { name: /Stop/ }).click()
  await page.waitForTimeout(150)
  s = await speech()
  check('second click stops dialogue audio', s.cancels >= 1, `cancels=${s.cancels}`)

  // start again, then leave the card while it is still playing
  await page.getByRole('button', { name: /Listen to the dialogue/i }).click()
  await page.waitForTimeout(150)
  const cancelsBeforeContinue = (await speech()).cancels
  const spokenBeforeContinue = (await speech()).spoken.length
  await clickPrimary()
  pos = 2
  await waitCounter()
  await page.waitForTimeout(600)
  s = await speech()
  check('Continue stops audio', s.cancels > cancelsBeforeContinue, `cancels ${cancelsBeforeContinue} -> ${s.cancels}`)
  check('no extra lines spoken after Continue', s.spoken.length === spokenBeforeContinue, `spoken=${s.spoken.length}`)

  // ---- 3. word card: no Cyrillic, per-word listen toggle ------------------
  const wordCardText = (await page.locator('.ex').innerText()).replace(/\s+/g, ' ')
  check('EN word card has no Russian', !/[А-Яа-яЁё]/.test(wordCardText), wordCardText.slice(0, 80))
  const speakBtn = page.locator('.speak-btn').first()
  await speakBtn.click()
  await page.waitForTimeout(120)
  check('word listen button plays', (await speakBtn.getAttribute('class')).includes('is-playing'))
  await speakBtn.click()
  await page.waitForTimeout(120)
  check('word listen button stops on second click', !(await speakBtn.getAttribute('class')).includes('is-playing'))

  // ---- 4. first graded task: wrong -> retry -> wrong -> answer + queue ----
  await clickPrimary()
  pos = 3
  await waitCounter()
  const firstEx = queue[3].exercise
  const firstKey = keyById[firstEx.id]
  const correctIdx = firstEx.options.findIndex((o) => o.id === firstKey.correct_option_id)
  const wrongIdx = correctIdx === 0 ? 1 : 0
  const correctText = firstEx.options[correctIdx].text

  await page.locator('.option').nth(wrongIdx).click()
  await clickPrimary()
  await waitFeedback()
  check('wrong #1: no correct answer shown', (await page.locator('.feedback__answer').count()) === 0)
  check('wrong #1: no explanation shown', (await page.locator('.feedback__body').count()) === 0)
  check('wrong #1: feedback says Try again', /Try again/i.test(await page.locator('.feedback__title').innerText()))

  await clickPrimary() // Continue -> retry same task
  await page.waitForFunction(() => document.querySelectorAll('.feedback').length === 0, { timeout: 10000 })
  check('retry: still the same task', (await counter()) === '4 / 28', await counter())
  check('retry: colours cleared', (await page.locator('.option.is-selected').count()) === 0)
  check('retry: options enabled again', (await page.locator('.option.is-wrong').count()) === 0)

  await page.locator('.option').nth(wrongIdx).click()
  await clickPrimary()
  await waitFeedback()
  const answerBox = page.locator('.feedback__answer')
  check('wrong #2: correct answer shown', (await answerBox.count()) === 1 && (await answerBox.innerText()).includes(correctText), await answerBox.innerText().catch(() => ''))
  await clickPrimary() // Continue -> next task, current appended at the end
  pos = 4
  queue.push({ exercise: firstEx, redo: true })
  await waitCounter()
  check('after wrong #2: moved on and grew the queue', (await counter()) === '5 / 29', await counter())

  // ---- 5. finish the rest correctly; wrong task comes back at the end -----
  let sawRetryBanner = false
  let sawInputMethodPrompt = false
  while (pos < queue.length) {
    const { exercise: ex, redo } = queue[pos]

    if (ex.type === 'intro') {
      await clickPrimary()
      pos += 1
      if (pos < queue.length) await waitCounter()
      continue
    }

    if (redo && !sawRetryBanner) {
      check('redo task shows the retry banner', /Let's take another look/i.test(await page.locator('.retry-banner').innerText()) && /让我们再看一下/.test(await page.locator('.retry-banner').innerText()), await page.locator('.retry-banner').innerText())
      sawRetryBanner = true
      check('redo task is the first question', ex.id === firstEx.id)
    }

    if (ex.type === 'input' && ['hanzi', 'pinyin'].includes(ex.prompt?.input_mode)) {
      const promptText = await page.locator('.ex__prompt').innerText()
      if (/input method|with your keyboard/i.test(promptText)) sawInputMethodPrompt = true
    }

    await answerCorrectly(ex)
    await clickPrimary()
    await waitFeedback()
    const fbTitle = (await page.locator('.feedback__title').innerText()).replace(/\s+/g, ' ')
    if (!/Correct answer/.test(fbTitle)) {
      // A wrong answer here would loop the task again; record and fail loudly.
      log(`✗ unexpected wrong answer on ${ex.type} ${ex.id} — ${fbTitle}`)
      failures += 1
      break
    }
    await clickPrimary() // Continue
    pos += 1
    if (pos >= queue.length) {
      await page.waitForSelector('.result, .config-screen', { timeout: 25000 })
      break
    }
    await waitCounter()
  }
  check('typed hanzi/pinyin prompts ask for the input method', sawInputMethodPrompt)
  check('wrong task came back at the end with banner', sawRetryBanner)
  check('no error boundary at the end', (await page.locator('.config-screen').count()) === 0)
  await page.waitForTimeout(800)
  check('summary screen appears', (await page.locator('.result').count()) === 1)
  if (await page.locator('.result').count()) {
    const resultText = (await page.locator('.result').innerText()).replace(/\s+/g, ' ')
    log('RESULT:', resultText.slice(0, 500))
    check(
      'preview result has no score / XP block',
      (await page.locator('.result__score').count()) === 0 &&
        (await page.locator('.result__stats').count()) === 0,
    )
    check('EN result has no Russian', !/[А-Яа-яЁё]/.test(resultText), resultText.slice(0, 100))
    check(
      'preview result lists all 20 tasks',
      (await page.locator('.result .review-row').count()) === 20,
      `${await page.locator('.result .review-row').count()} rows`,
    )
    await page.screenshot({ path: '.tmp/shots/40-retry-result-en.png', fullPage: true })
  }

  // ---- DB: progress + attempt saved ---------------------------------------
  const { data: prog } = await admin
    .from('lesson_progress')
    .select('status, completion_pct, best_score, xp_earned')
    .eq('student_id', sid)
    .eq('lesson_id', lesson.id)
    .eq('module', 'preview')
    .maybeSingle()
  check(
    'preview progress completed without XP',
    prog?.status === 'completed' && prog?.completion_pct === 100 && prog?.xp_earned === 0,
    JSON.stringify(prog),
  )
  const { data: attempt } = await admin
    .from('exercise_attempts')
    .select('status, total_questions, answered_count, correct_count, score_pct, xp_earned')
    .eq('student_id', sid)
    .eq('lesson_id', lesson.id)
    .eq('module', 'preview')
    .order('attempt_no', { ascending: false })
    .limit(1)
    .maybeSingle()
  check(
    'preview attempt saved: 20/20, unscored, not inflated by retries',
    attempt?.status === 'completed' &&
      attempt?.total_questions === 20 &&
      attempt?.correct_count === 20 &&
      attempt?.answered_count === 20 &&
      attempt?.xp_earned === 0,
    JSON.stringify(attempt),
  )

  // ---- RU track: no English lemmas in the content cards -------------------
  const ruCtx = await browser.newContext({ viewport: { width: 1100, height: 900 }, locale: 'ru-RU' })
  const ruPage = await ruCtx.newPage()
  await ruPage.goto(`${BASE}/ru/login`, { waitUntil: 'networkidle' })
  await ruPage.fill('#login-identifier', username)
  await ruPage.fill('#login-password', password)
  await ruPage.click('button[type="submit"]')
  await ruPage.waitForURL(/\/student$/, { timeout: 20000 })
  await ruPage.goto(`${BASE}/ru/student/lessons/${lesson.id}/preview`, { waitUntil: 'networkidle' })
  await ruPage.waitForSelector('.ex', { timeout: 20000 })
  // skip objectives + dialogue -> word card
  for (let i = 0; i < 2; i++) {
    await ruPage.locator('.runner__actions button').click()
    await ruPage.waitForTimeout(400)
  }
  await ruPage.waitForTimeout(400)
  const ruWordText = (await ruPage.locator('.ex').innerText()).replace(/\s+/g, ' ')
  log('RU WORD CARD:', ruWordText.slice(0, 200))
  check('RU word card has Russian meaning', /привет/.test(ruWordText))
  check('RU word card has no English meaning', !/\bhello\b/i.test(ruWordText))
  check('RU dialogue/intro got no English dictionary labels', !/\b(New word|New words|Read the dialogue)\b/.test(ruWordText))
  await ruCtx.close()
} catch (e) {
  failures += 1
  log('SCRIPT ERROR:', e.message, '|', (e.stack || '').split('\n').slice(0, 5).join(' '))
} finally {
  await browser.close().catch(() => {})
  if (sid) {
    await admin.from('lesson_progress').delete().eq('student_id', sid)
    await admin.from('exercise_attempts').delete().eq('student_id', sid)
    await admin.auth.admin.deleteUser(sid)
  }
  log(`DONE failures=${failures}`)
  process.exitCode = failures ? 1 : 0
}
