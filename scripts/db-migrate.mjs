#!/usr/bin/env node
/**
 * Apply supabase/migrations/*.sql over a direct PostgreSQL connection.
 *
 * Usage:
 *   npm run db:migrate              # apply pending migrations
 *   npm run db:migrate -- --status  # show what is applied / pending
 *   npm run db:migrate -- --dry-run # list the plan only
 *
 * Requires SUPABASE_DB_URL in .env.local:
 *   Supabase Dashboard -> Project Settings -> Database -> Connection string
 *   Prefer "Session pooler" (port 5432) or "Direct connection".
 *   Do NOT use "Transaction pooler" (port 6543): it rejects DDL sessions.
 *
 * The connection string contains the database password. It lives in a
 * git-ignored file and is never printed by this script.
 *
 * Applied migrations are recorded in public.schema_migrations so re-running
 * the command is safe.
 */
import './env.mjs'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const MIGRATIONS_DIR = join(ROOT, 'supabase', 'migrations')
const args = process.argv.slice(2)
const statusOnly = args.includes('--status')
const dryRun = args.includes('--dry-run')

const dbUrl = process.env.SUPABASE_DB_URL || ''

function fail(message) {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

function maskUrl(value) {
  try {
    const u = new URL(value)
    return `${u.protocol}//${u.username}:***@${u.host}${u.pathname}`
  } catch {
    return '(некорректный URL)'
  }
}

function files() {
  if (!existsSync(MIGRATIONS_DIR)) fail('Папка supabase/migrations не найдена.')
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort()
}

async function main() {
  console.log('\n=== HSK 3.0 — миграции базы данных / 数据库迁移 ===\n')

  if (!dbUrl) {
    fail(`Не задан SUPABASE_DB_URL в .env.local.

Возьмите строку подключения:
  Supabase Dashboard -> Project Settings -> Database -> Connection string
  Выберите "Session pooler" (порт 5432) или "Direct connection".

Добавьте в .env.local одной строкой:
  SUPABASE_DB_URL=postgresql://postgres.abcdefghijklmnop:ВАШ_ПАРОЛЬ@aws-0-eu-central-1.pooler.supabase.com:5432/postgres`)
  }

  console.log(`Подключение / 连接: ${maskUrl(dbUrl)}`)

  // Supabase requires TLS. The pooler certificate is valid, but older local
  // CA stores may not have it, so verification is relaxed for this CLI path.
  const client = new pg.Client({
    connectionString: dbUrl,
    ssl: dbUrl.includes('sslmode=disable') ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  })

  try {
    await client.connect()
  } catch (err) {
    const hints = {
      '28P01': 'Неверный пароль базы данных / 数据库密码错误。',
      ENOTFOUND: 'Хост не найден — проверьте строку подключения / 主机名不正确。',
      ECONNREFUSED: 'Порт закрыт — используйте Session pooler (5432).',
      ETIMEDOUT: 'Таймаут соединения — проверьте интернет и файрвол.',
    }
    const hint = hints[err.code] || hints[String(err.message).includes('password') ? '28P01' : ''] || ''
    fail(`${err.message}${hint ? `\n  ${hint}` : ''}`)
  }

  console.log('✓ Соединение установлено\n')

  await client.query(`
    create table if not exists public.schema_migrations (
      name       text primary key,
      applied_at timestamptz not null default now()
    )
  `)

  const { rows } = await client.query('select name from public.schema_migrations order by name')
  const applied = new Set(rows.map((r) => r.name))
  const all = files()
  const pending = all.filter((f) => !applied.has(f))

  console.log(`Применено / 已应用: ${all.filter((f) => applied.has(f)).length} из ${all.length}`)
  all.forEach((f) => console.log(`   ${applied.has(f) ? '✓' : '·'} ${f}`))

  if (statusOnly) {
    console.log('')
    await client.end()
    return
  }

  if (pending.length === 0) {
    console.log('\nНечего применять — база актуальна. / 无待执行迁移。\n')
    await client.end()
    await printCounts(dbUrl)
    return
  }

  if (dryRun) {
    console.log(`\nБудут применены / 待执行: ${pending.join(', ')}\n`)
    await client.end()
    return
  }

  for (const file of pending) {
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8')
    process.stdout.write(`→ ${file} … `)
    try {
      // Each migration is atomic: either it applies fully or not at all.
      await client.query('begin')
      await client.query(sql)
      await client.query('insert into public.schema_migrations (name) values ($1)', [file])
      await client.query('commit')
      console.log('OK')
    } catch (err) {
      await client.query('rollback')
      console.error('ОШИБКА\n')
      console.error(`  ${err.message}`)
      if (err.position) {
        const upto = sql.slice(0, Number(err.position))
        const line = upto.split('\n').length
        console.error(`  строка ~${line} файла ${file}`)
      }
      if (err.code === '42501') {
        console.error('  Недостаточно прав: используйте строку подключения под пользователем postgres.')
      }
      await client.end()
      process.exit(1)
    }
  }

  await client.end()
  console.log('\n✓ Миграции применены / 迁移完成\n')
  await printCounts(dbUrl)
}

/** Short post-migration smoke summary (counts only, no secrets). */
async function printCounts(connectionString) {
  const c = new pg.Client({ connectionString, ssl: { rejectUnauthorized: false } })
  try {
    await c.connect()
    const tables = await c.query(`
      select table_name
        from information_schema.tables
       where table_schema = 'public' and table_type = 'BASE TABLE'
       order by table_name
    `)
    console.log(`Таблиц в public: ${tables.rowCount}`)
    const checks = [
      ['profiles', 'profiles'],
      ['courses', 'courses'],
      ['lessons', 'lessons'],
      ['exercises', 'exercises'],
      ['exercise_keys', 'exercise_keys'],
    ]
    for (const [label, table] of checks) {
      try {
        const r = await c.query(`select count(*)::int as c from public.${table}`)
        console.log(`   ${label.padEnd(16)} ${r.rows[0].c}`)
      } catch {
        /* table may not exist yet */
      }
    }
    const rls = await c.query(`
      select count(*)::int as c from pg_tables
       where schemaname = 'public' and rowsecurity = true
    `)
    console.log(`Таблиц с включённым RLS: ${rls.rows[0].c}`)
  } catch {
    /* summary is best-effort */
  } finally {
    await c.end().catch(() => {})
  }
}

main().catch((err) => fail(err.message))
