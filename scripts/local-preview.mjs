/**
 * Local release preview.
 *
 * Builds the current working tree exactly like a production build and serves it
 * on http://localhost:4173 so the owner can click through the whole app BEFORE
 * pushing to GitHub / triggering a Netlify deploy (each Netlify production
 * deploy costs 15 credits).
 *
 * It talks to the same Supabase project as production (values come from
 * .env.local). Use the disposable QA student or a dedicated test account.
 *
 * Usage: npm run local
 *   LOCAL_PORT=4173      change the port
 *   LOCAL_NO_OPEN=1      do not open the browser automatically
 */
import { build, preview } from 'vite'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { networkInterfaces } from 'node:os'

const port = Number(process.env.LOCAL_PORT || 4173)
const host = process.env.LOCAL_HOST || '0.0.0.0'
const shouldOpen = process.env.LOCAL_NO_OPEN !== '1'

function lanIp() {
  const found = []
  for (const list of Object.values(networkInterfaces())) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) found.push(iface.address)
    }
  }
  return found[0] || null
}

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref()
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref()
    }
  } catch {
    /* opening the browser is optional */
  }
}

if (!existsSync('.env.local')) {
  console.warn('\n! .env.local не найден — приложение откроется без Supabase. Запустите npm run setup:env.\n')
}

try {
  await build()
} catch (err) {
  console.error('\n✗ Сборка не удалась:', err?.message || err)
  console.error('  Исправьте ошибку и запустите npm run local снова.')
  process.exit(1)
}

let server
try {
  server = await preview({ preview: { host, port, strictPort: true, open: false } })
} catch (err) {
  console.error(`\n✗ Не удалось запустить предпросмотр на порту ${port}:`, err?.message || err)
  console.error('  Возможно, порт занят. Закройте другой процесс или задайте LOCAL_PORT=4174.')
  process.exit(1)
}

const local = `http://localhost:${port}`
const lan = lanIp()
console.log('\n' + '='.repeat(66))
console.log('  HSK 3.0 — ЛОКАЛЬНЫЙ ПРЕДПРОСМОТР (та же сборка, что уйдёт в прод)')
console.log('='.repeat(66))
console.log(`\nС этого компьютера:`)
console.log(`  RU: ${local}/ru/login`)
console.log(`  EN: ${local}/en/login`)
if (lan) {
  console.log(`\nС телефона / другого устройства в этой же сети:`)
  console.log(`  RU: http://${lan}:${port}/ru/login`)
  console.log(`  EN: http://${lan}:${port}/en/login`)
}
console.log('\nДанные: тот же Supabase-проект, что в проде (из .env.local).')
console.log('Для теста используйте QA-ученика qa_local / QAlocal2026!')
console.log('Сбросить его прогресс: npm run local:reset (или reset-test-student.bat).')
console.log('\nОстановить предпросмотр: Ctrl+C в этом окне.')
console.log('='.repeat(66) + '\n')

if (shouldOpen) openBrowser(`${local}/ru/login`)

const shutdown = () => {
  try {
    server.httpServer.close(() => process.exit(0))
  } catch {
    process.exit(0)
  }
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
