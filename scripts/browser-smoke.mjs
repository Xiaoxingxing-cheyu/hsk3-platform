#!/usr/bin/env node
/**
 * Real-browser smoke test (deployment gate).
 *
 * Drives an installed Chrome/Edge through the actual UI:
 *   login as teacher -> create a student -> logout -> login as student
 *   -> open course -> open lesson -> run the preview runner
 *   -> answer an exercise -> verify feedback
 *   -> mobile viewport check
 *
 * Captures screenshots into .tmp/shots/ and fails on any console error or
 * uncaught page exception.
 *
 * Usage: npm run test:browser   (dev server must be running)
 */
import './env.mjs'
import { chromium } from 'playwright-core'
import { mkdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SHOTS = join(ROOT, '.tmp', 'shots')
mkdirSync(SHOTS, { recursive: true })

const BASE = process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5173'
// The script can run against either track: BASE ending in /en switches the
// expected copy (and therefore also verifies the translation is applied).
const IS_EN = /\/en\/?$/.test(BASE)
const EXPECT = IS_EN
  ? {
      loginIntro: 'Sign in to your account',
      dashboard: 'Teacher dashboard',
      nav: 'My courses',
      logout: 'Sign out',
    }
  : {
      loginIntro: 'Вход в личный кабинет',
      dashboard: 'Кабинет преподавателя',
      nav: 'Мои курсы',
      logout: 'Выйти',
    }
const TEACHER = process.env.E2E_TEACHER || 'teacher'
const TEACHER_PW = process.env.E2E_TEACHER_PASSWORD || 'HSK3teacher2026x7Kq'
const domain = process.env.STUDENT_EMAIL_DOMAIN || 'hsk3.local'
const url = process.env.VITE_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

const BROWSERS = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]

const results = []
function check(name, ok, detail = '') {
  results.push({ name, ok, detail })
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`)
}

const consoleErrors = []
const pageErrors = []

async function shot(page, name) {
  const file = join(SHOTS, `${name}.png`)
  await page.screenshot({ path: file, fullPage: false })
  return file
}

async function waitForPath(page, pattern, timeout = 20000) {
  await page.waitForURL(pattern, { timeout })
}

async function main() {
  console.log('\n=== Браузерный смоук / Real-browser smoke test ===\n')
  console.log(`UI: ${BASE}\n`)

  const exe = BROWSERS.find((p) => existsSync(p))
  if (!exe) {
    console.error('✗ Не найден Chrome/Edge')
    process.exit(1)
  }
  console.log(`Браузер: ${exe}\n`)

  const admin = createClient(url, serviceKey, { auth: { persistSession: false } })

  // Free the teacher's device slots so repeated runs don't hit the limit.
  const { data: teacherProfile } = await admin
    .from('profiles')
    .select('id')
    .eq('username', TEACHER)
    .maybeSingle()
  if (teacherProfile?.id) {
    await admin
      .from('device_sessions')
      .delete()
      .eq('user_id', teacherProfile.id)
      .eq('is_active', true)
  }

  const browser = await chromium.launch({
    executablePath: exe,
    headless: true,
    args: ['--disable-dev-shm-usage'],
  })

  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ru-RU' })
  const page = await context.newPage()

  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))

  const username = `smoke_${Date.now().toString(36).slice(-5)}`
  const password = 'Smoke2026pass'

  try {
    // ---- 1. login page ---------------------------------------------
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
    await shot(page, '01-login')
    check('страница входа открывается', await page.locator('#login-identifier').isVisible())
    check(
      'двуязычный заголовок (рус сверху, кит снизу)',
      (await page.locator('.bi__zh').count()) > 0,
      `${await page.locator('.bi__zh').count()} элементов`,
    )
    check(
      IS_EN ? 'UI переведён на английский' : 'UI на русском',
      (await page.getByText(EXPECT.loginIntro, { exact: false }).count()) > 0,
      EXPECT.loginIntro,
    )

    // ---- 2. teacher login ------------------------------------------
    await page.fill('#login-identifier', TEACHER)
    await page.fill('#login-password', TEACHER_PW)
    await page.click('button[type="submit"]')
    await waitForPath(page, /\/teacher$/, 25000)
    check('вход преподавателя → /teacher', true, page.url())
    await page.waitForLoadState('networkidle')
    // Data arrives after the network goes idle; wait for the rendered hero.
    await page.waitForSelector('.hero', { timeout: 20000 })
    await shot(page, '02-teacher-home')
    const dashTexts = await page.getByText(EXPECT.dashboard, { exact: false }).count()
    check(
      'кабинет преподавателя отрисован',
      (await page.locator('.hero').count()) > 0 && dashTexts > 0,
      `${EXPECT.dashboard} (matches=${dashTexts})`,
    )

    // ---- 3. create student via UI ----------------------------------
    await page.goto(`${BASE}/teacher/students/new`, { waitUntil: 'networkidle' })
    await page.fill('#new-username', username)
    await page.fill('#new-display', 'Smoke Test Student')
    await page.fill('#new-password', password)
    await page.fill('#new-password2', password)
    const firstCourse = page.locator('input[type="checkbox"]').first()
    if (await firstCourse.count()) await firstCourse.check()
    await page.click('button[type="submit"]')
    await page.waitForSelector('.alert--success', { timeout: 20000 })
    check('создание студента через UI', true, username)
    await shot(page, '03-student-created')

    // ---- 4. logout, login as student -------------------------------
    await page.goto(`${BASE}/teacher`, { waitUntil: 'networkidle' })
    await page.click(`button:has-text("${EXPECT.logout}")`)
    await waitForPath(page, /\/login/, 20000)
    check('выход из аккаунта', true)

    await page.fill('#login-identifier', username)
    await page.fill('#login-password', password)
    await page.click('button[type="submit"]')
    await waitForPath(page, /\/student$/, 25000)
    await page.waitForLoadState('networkidle')
    check('вход студента → /student', true, page.url())
    // Data is loaded by React after the network goes idle: wait for the DOM.
    await page.waitForSelector('.card--interactive', { timeout: 20000 })
    await shot(page, '04-student-home')
    check(
      'на главной студента виден курс',
      (await page.locator('.card--interactive').count()) > 0,
      `${await page.locator('.card--interactive').count()} карточек`,
    )

    // ---- 5. course -> lesson -> preview ----------------------------
    await page.goto(`${BASE}/student/courses`, { waitUntil: 'networkidle' })
    await page.locator('.card--interactive').first().click()
    await page.waitForLoadState('networkidle')
    check('страница курса открывается', page.url().includes('/student/courses/'), page.url())
    await shot(page, '05-course')

    await page.locator('.review-row').first().click()
    await page.waitForLoadState('networkidle')
    check('страница урока открывается', page.url().includes('/student/lessons/'), page.url())
    await page.waitForSelector('.module-card', { timeout: 20000 })
    await shot(page, '06-lesson')
    check('три модуля показаны', (await page.locator('.module-card').count()) === 3, `${await page.locator('.module-card').count()} карточек`)

    // ---- learning order: review and test are locked before the pre-study ---
    const gatedCards = page.locator('.module-card.is-gated')
    check('повторение заблокировано до предпросмотра', (await gatedCards.count()) === 1)
    check('итоговый тест заблокирован до повторения', (await page.locator('.btn.is-locked').count()) === 1)
    await gatedCards.first().click()
    await page.waitForSelector('.toast', { timeout: 5000 })
    const gateToast = (await page.locator('.toast').first().innerText()).replace(/\s+/g, ' ')
    check(
      'подсказка о блокировке показана',
      /завершите предварительное|complete the pre-study/i.test(gateToast),
      gateToast.slice(0, 80),
    )
    await page.waitForTimeout(1600)

    await page.locator('.module-card').first().click()
    await page.waitForLoadState('networkidle')
    await page.waitForSelector('.ex', { timeout: 20000 })
    check('тренажёр предпросмотра запускается', true, page.url())
    await shot(page, '07-preview-intro')

    // ---- 6. answer a task with server grading ----------------------
    // A lesson starts with several teaching cards (intro). Skip them until a
    // gradable task (one with answer options) is on screen.
    let sawSpeakButton = false
    for (let i = 0; i < 10; i++) {
      const primary = page.locator('.runner__actions button')
      const label = (await primary.innerText()).replace(/\s+/g, ' ')
      if (/Понятно|Got it/.test(label)) {
        await page.waitForTimeout(300)
        if ((await page.locator('.speak-btn').count()) > 0) sawSpeakButton = true
        await primary.click()
        await page.waitForTimeout(500)
      } else {
        break
      }
    }
    check('кнопки озвучки есть на учебных карточках', sawSpeakButton)

    // The first gradable task is a choice -> pick the first option, then check.
    const options = page.locator('.option')
    await options.first().waitFor({ timeout: 15000 })
    await options.first().click()
    await page.locator('.runner__actions button').click()
    await page.waitForSelector('.feedback', { timeout: 20000 })
    const feedbackText = (await page.locator('.feedback__title').innerText()).replace(/\s+/g, ' ')
    check('сервер вернул обратную связь', feedbackText.length > 0, feedbackText.slice(0, 60))
    await shot(page, '08-feedback')

    // Feedback must be either correct or wrong, never empty/failed.
    const isCorrect = /Правильный ответ|Correct answer/.test(feedbackText)
    const isWrong = /Попробуйте|Try again/.test(feedbackText)
    if (IS_EN) {
      check(
        'обратная связь на английском',
        !/Правильный ответ|Попробуйте/.test(feedbackText),
        feedbackText.slice(0, 50),
      )
    }
    check('обратная связь распознана', isCorrect || isWrong)
    if (isWrong) {
      const answerShown = await page.locator('.feedback__answer').count()
      check('при ошибке показан верный ответ', answerShown > 0)
    }

    // Continue and verify progress advances (XP / counter).
    await page.locator('.runner__actions button').click()
    await page.waitForTimeout(800)
    const meta = (await page.locator('.runner__meta').innerText()).replace(/\s+/g, ' ')
    check('прогресс занятия двигается', /\d+\s*\/\s*\d+/.test(meta), meta.slice(0, 60))
    await shot(page, '09-next-task')

    // ---- 7. mobile viewport ---------------------------------------
    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      locale: 'ru-RU',
    })
    const mpage = await mobile.newPage()
    mpage.on('pageerror', (err) => pageErrors.push(`[mobile] ${err.message}`))
    await mpage.goto(`${BASE}/login`, { waitUntil: 'networkidle' })
    await mpage.fill('#login-identifier', username)
    await mpage.fill('#login-password', password)
    await mpage.click('button[type="submit"]')
    await waitForPath(mpage, /\/student$/, 25000)
    // Wait for React data, not just the network: the first paint is a loader.
    await mpage.waitForSelector('.hero', { timeout: 20000 })
    await mpage.waitForSelector('.card--interactive', { timeout: 20000 })
    await shot(mpage, '10-mobile-home')
    const bottomNav = await mpage.locator('.bottom-nav').isVisible()
    check('на мобильном видна нижняя навигация', bottomNav)
    check(
      'на мобильном виден курс',
      (await mpage.locator('.card--interactive').count()) > 0,
      `${await mpage.locator('.card--interactive').count()} карточек`,
    )
    const hasHorizontalScroll = await mpage.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    )
    check('нет горизонтальной прокрутки на 390px', !hasHorizontalScroll)
    await mobile.close()

    // ---- 8. role guard --------------------------------------------
    const guard = await context.newPage()
    await guard.goto(`${BASE}/teacher`, { waitUntil: 'networkidle' })
    const guardedUrl = guard.url()
    check('студент не попадает в кабинет преподавателя', /\/student/.test(guardedUrl), guardedUrl)
    await guard.close()
  } catch (err) {
    console.error(`\n✗ Смоук прерван: ${err.message}`)
    await shot(page, '99-failure').catch(() => {})
    process.exitCode = 1
  } finally {
    // ---- cleanup ---------------------------------------------------
    const { data: profile } = await admin
      .from('profiles')
      .select('id')
      .eq('username', username)
      .maybeSingle()
    if (profile?.id) {
      await admin.auth.admin.deleteUser(profile.id)
      console.log(`\n· тестовый студент ${username} удалён`)
    }
    await context.close()
    await browser.close()

    check('нет ошибок в консоли браузера', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
    check('нет необработанных исключений', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '))

    const failed = results.filter((r) => !r.ok)
    console.log(`\n--- Итог ---\nПроверок: ${results.length}, успешно: ${results.length - failed.length}, ошибок: ${failed.length}`)
    console.log(`Скриншоты: ${SHOTS}`)
    if (failed.length) {
      failed.forEach((f) => console.error(`  ✗ ${f.name}: ${f.detail}`))
      process.exitCode = 1
    } else if (process.exitCode) {
      console.error('✗ Сценарий прерван — см. ошибку выше.')
    } else {
      console.log('✓ Интерфейс работает в реальном браузере.\n')
    }
  }
}

main().catch((err) => {
  console.error(`\n✗ Смоук упал: ${err.message}\n${err.stack?.split('\n').slice(0, 5).join('\n')}`)
  process.exit(1)
})
