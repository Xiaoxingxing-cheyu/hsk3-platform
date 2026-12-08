#!/usr/bin/env node
/**
 * Interactive .env.local wizard.
 *
 * Usage:
 *   npm run setup:env                 # asks for the 3 values
 *   npm run setup:env -- --yes        # overwrite without asking
 *   node scripts/setup-env.mjs --url=... --anon=... --service=...
 *
 * Why a Node script instead of .ps1: Windows PowerShell here runs with
 * ExecutionPolicy=Restricted, which blocks .ps1 files. Node has no such
 * restriction and is already a project dependency.
 *
 * The file is written next to package.json as `.env.local` (UTF-8, no BOM,
 * no quotes around values), which is exactly what Vite reads.
 */
import { existsSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline/promises'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TARGET = join(ROOT, '.env.local')

const flags = {}
for (const arg of process.argv.slice(2)) {
  const match = /^--([a-z-]+)(?:=(.*))?$/.exec(arg)
  if (match) flags[match[1]] = match[2] ?? true
}

function fail(message) {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

function normalizeUrl(value) {
  return (value || '').trim().replace(/\/+$/, '')
}

function validUrl(value) {
  return /^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(value)
}

function validKey(value, kind) {
  if (!value || value.length < 30) return false
  if (/\s/.test(value)) return false
  // Legacy JWT keys start with eyJ…; newer publishable/secret keys start
  // with sb_publishable_ / sb_secret_. Both are accepted.
  if (kind === 'anon') return /^(eyJ|sb_publishable_)/.test(value)
  return /^(eyJ|sb_secret_)/.test(value)
}

function mask(value) {
  if (!value) return '(пусто)'
  return `${value.slice(0, 10)}…${value.slice(-4)} (${value.length} символов)`
}

function existingValues() {
  if (!existsSync(TARGET)) return null
  const raw = readFileSync(TARGET, 'utf8')
  const pick = (name) => {
    const m = new RegExp(`^${name}=(.*)$`, 'm').exec(raw)
    return m ? m[1].trim() : ''
  }
  return {
    url: pick('VITE_SUPABASE_URL'),
    anon: pick('VITE_SUPABASE_ANON_KEY'),
    service: pick('SUPABASE_SERVICE_ROLE_KEY'),
  }
}

async function main() {
  console.log('\n=== HSK 3.0 — настройка подключения к Supabase / 连接配置向导 ===\n')
  console.log(`Файл / 文件: ${TARGET}\n`)
  console.log('Откройте Supabase Dashboard -> Project Settings -> API')
  console.log('（新版本面板叫 API Keys: Publishable key 对应 anon，Secret key 对应 service_role）\n')

  const previous = existingValues()
  if (previous?.anon && !flags.yes) {
    console.log('⚠ В файле уже есть значения / 文件已有配置:')
    console.log(`   URL   : ${previous.url || '(пусто)'}`)
    console.log(`   anon  : ${mask(previous.anon)}`)
    console.log(`   secret: ${mask(previous.service)}`)
    const rl0 = createInterface({ input: process.stdin, output: process.stdout })
    const answer = (await rl0.question('\nПерезаписать? / 覆盖吗? (y/N): ')).trim().toLowerCase()
    rl0.close()
    if (answer !== 'y' && answer !== 'yes' && answer !== 'д') {
      console.log('\nОтменено. Файл не изменён. / 已取消。\n')
      return
    }
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const ask = async (label, provided) => {
    if (provided && typeof provided === 'string') return provided.trim()
    const value = await rl.question(label)
    return value.trim()
  }

  const url = normalizeUrl(await ask('Project URL (https://xxxx.supabase.co): ', flags.url))
  const anon = await ask('anon public key: ', flags.anon)
  const service = await ask('service_role key (Enter — пропустить): ', flags.service)
  rl.close()

  if (!validUrl(url)) {
    fail(`URL выглядит неверно: "${url}". Ожидается https://<ref>.supabase.co`)
  }
  if (!validKey(anon, 'anon')) {
    fail('anon key выглядит неверно (ожидается eyJ… или sb_publishable_…, минимум 30 символов).')
  }
  if (service && !validKey(service, 'service')) {
    fail('service_role key выглядит неверно (ожидается eyJ… или sb_secret_…).')
  }

  if (existsSync(TARGET)) {
    const backup = `${TARGET}.backup-${Date.now()}`
    copyFileSync(TARGET, backup)
    console.log(`\nРезервная копия / 已备份: ${backup}`)
  }

  const content = `# ---------------------------------------------------------------------------
# Локальная конфигурация HSK 3.0 / 本地配置
# Сгенерировано scripts/setup-env.mjs. Не коммитится (см. .gitignore).
# ---------------------------------------------------------------------------

VITE_SUPABASE_URL=${url}
VITE_SUPABASE_ANON_KEY=${anon}
SUPABASE_SERVICE_ROLE_KEY=${service}
`

  writeFileSync(TARGET, content, { encoding: 'utf8' })

  console.log('\n✓ Записано / 已写入:')
  console.log(`   VITE_SUPABASE_URL        = ${url}`)
  console.log(`   VITE_SUPABASE_ANON_KEY   = ${mask(anon)}`)
  console.log(`   SUPABASE_SERVICE_ROLE_KEY${service ? ` = ${mask(service)}` : ' = (пропущено)'}`)
  console.log('\nСледующие шаги / 下一步:')
  console.log('   npm run check      # убедиться, что файл читается')
  if (!service) {
    console.log('   (service_role понадобится для npm run seed и create-teacher)')
  }
  console.log('   перезапустить npm run dev / 重启开发服务器')
  console.log('')
}

main().catch((err) => fail(err.message))
