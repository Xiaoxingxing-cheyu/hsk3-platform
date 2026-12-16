import './env.mjs'
import { chromium } from 'playwright-core'
import { createClient } from '@supabase/supabase-js'

const log = (...a) => console.log(a.join(' '))
const admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true })
const username = 'scan_' + Date.now().toString(36).slice(-5)
const password = 'LocaleScan1'
const BASE = (process.env.E2E_BASE_URL || process.env.SMOKE_BASE_URL || 'http://127.0.0.1:5173').replace(/\/$/, '')
let sid = null
let findings = 0
let teacherId = null
let teacherDeviceIdsBefore = new Set()
const englishWords = /\b(Home|Courses|Review|Start|Check|Continue|Correct|Try again|Sign out|Results|Profile|Student|Teacher|Loading|Listen|Stop|Next|Lesson|Pre-study|Video lesson|Attempt|Answer|Score|Enter|Password|Email|Create|Assign|Devices|Progress|Grades|Logout|Login|Welcome|Overview|Settings|Created|Actions|Name|Role|Status|Completed|In progress|Answer|Search|Save|Open|Close)\b/i

function report(row) {
  findings += 1
  log(row)
}

try {
  const { data: teacher } = await admin.from('profiles').select('id').eq('username', 'teacher').maybeSingle()
  teacherId = teacher?.id ?? null
  if (teacherId) {
    const { data: before } = await admin.from('device_sessions').select('id').eq('user_id', teacherId)
    teacherDeviceIdsBefore = new Set((before ?? []).map((row) => row.id))
  }
  const { data: course } = await admin.from('courses').select('id').eq('code', 'new-hsk1').maybeSingle()
  const { data: lesson } = await admin.from('lessons').select('id').eq('course_id', course.id).eq('ordinal', 1).maybeSingle()
  const created = await admin.auth.admin.createUser({
    email: `${username}@hsk3.local`, password, email_confirm: true,
    user_metadata: { username, role: 'student', teacher_id: teacher.id, display_name: username },
  })
  sid = created.data.user.id
  await admin.from('student_courses').insert({ student_id: sid, course_id: course.id, assigned_by: teacher.id })

  const teacherRoutes = ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/assignments', '/teacher/progress', '/teacher/grades', '/teacher/devices', '/teacher/students/new']
  const studentRoutes = ['/student', '/student/courses', `/student/courses/${course.id}`, `/student/lessons/${lesson.id}`, `/student/lessons/${lesson.id}/video`, '/student/grades', '/student/profile']

  async function scanText(page, locale, label) {
    const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ')
    if (locale === 'en') {
      const cyr = text.match(/[А-Яа-яЁё][А-Яа-яЁё\s.,!?«»—–-]{2,}/g) || []
      if (cyr.length) report(`[EN/${label}] ${JSON.stringify(cyr.slice(0, 8))}`)
    } else {
      const eng = [...new Set((text.match(new RegExp(englishWords.source, 'gi')) || []))]
      if (eng.length) report(`[RU/${label}] ${JSON.stringify(eng.slice(0, 8))}`)
    }
  }

  async function loginAndScan(locale, role) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } })
    const page = await ctx.newPage()
    // login page itself (anonymous)
    await page.goto(`${BASE}/${locale}/login`, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    await scanText(page, locale, 'login page')
    await page.fill('#login-identifier', role === 'teacher' ? 'teacher' : username)
    await page.fill('#login-password', role === 'teacher' ? 'HSK3teacher2026x7Kq' : password)
    await page.click('button[type="submit"]')
    await page.waitForTimeout(1200)

    const routes = role === 'teacher' ? teacherRoutes : studentRoutes
    for (const route of routes) {
      await page.goto(`${BASE}/${locale}${route}`, { waitUntil: 'networkidle' })
      await page.waitForTimeout(700)
      await scanText(page, locale, `${role} ${route}`)
    }

    if (role === 'student') {
      // preview cards (3 teaching cards, then stop before the first graded task)
      await page.goto(`${BASE}/${locale}/student/lessons/${lesson.id}/preview`, { waitUntil: 'networkidle' })
      await page.waitForSelector('.ex', { timeout: 15000 })
      for (let i = 0; i < 3; i++) {
        await page.waitForTimeout(300)
        const text = (await page.locator('.ex').innerText()).replace(/\s+/g, ' ')
        if (locale === 'en') {
          if (/[А-Яа-яЁё]/.test(text)) report(`[EN/student preview card ${i}] ${text.slice(0, 160)}`)
        } else {
          const eng = [...new Set((text.match(new RegExp(englishWords.source, 'gi')) || []))]
          if (eng.length) report(`[RU/student preview card ${i}] ${JSON.stringify(eng)} ${text.slice(0, 120)}`)
        }
        await page.locator('.runner__actions button').click()
        await page.waitForTimeout(500)
      }

      // open up review + exam to scan their first card
      for (const module of ['preview', 'review']) {
        await admin.from('lesson_progress').upsert(
          { student_id: sid, lesson_id: lesson.id, module, status: 'completed', completion_pct: 100, best_score: 100, xp_earned: 0 },
          { onConflict: 'student_id,lesson_id,module' },
        )
      }
      for (const module of ['review', 'exam']) {
        await page.goto(`${BASE}/${locale}/student/lessons/${lesson.id}/${module}`, { waitUntil: 'networkidle' })
        await page.waitForSelector('.ex', { timeout: 20000 })
        await page.waitForTimeout(500)
        const text = (await page.locator('.ex').innerText()).replace(/\s+/g, ' ')
        if (locale === 'en') {
          if (/[А-Яа-яЁё]/.test(text)) report(`[EN/student ${module} card] ${text.slice(0, 160)}`)
        } else {
          const eng = [...new Set((text.match(new RegExp(englishWords.source, 'gi')) || []))]
          if (eng.length) report(`[RU/student ${module} card] ${JSON.stringify(eng)} ${text.slice(0, 120)}`)
        }
      }
    }
    await ctx.close()
  }

  await loginAndScan('en', 'teacher')
  await loginAndScan('ru', 'teacher')
  await loginAndScan('en', 'student')
  await loginAndScan('ru', 'student')
  log(`SCAN DONE findings=${findings}`)
  process.exitCode = findings ? 1 : 0
} catch (e) {
  report('SCAN ERROR ' + e.message + ' | ' + (e.stack || '').split('\n').slice(0, 3).join(' '))
} finally {
  await browser.close().catch(() => {})
  if (sid) {
    await admin.from('lesson_progress').delete().eq('student_id', sid)
    await admin.from('exercise_attempts').delete().eq('student_id', sid)
    await admin.auth.admin.deleteUser(sid)
  }
  // Free the teacher slots used by this scan (the teacher limit is 5).
  if (teacherId) {
    const { data: rows } = await admin.from('device_sessions').select('id').eq('user_id', teacherId)
    const created = (rows ?? []).map((row) => row.id).filter((id) => !teacherDeviceIdsBefore.has(id))
    if (created.length) await admin.from('device_sessions').delete().in('id', created)
  }
}
