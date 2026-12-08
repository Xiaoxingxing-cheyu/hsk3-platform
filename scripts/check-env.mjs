#!/usr/bin/env node
/**
 * Local environment report (no network, no secrets printed).
 * Usage: npm run check
 */
import { existsSync, readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

function line(label, value) {
  console.log(`${label.padEnd(34, ' ')} ${value}`)
}

console.log('\n=== HSK 3.0 platform — среда / environment ===\n')
line('Node.js', process.version)
line('Платформа / platform', `${process.platform} ${process.arch}`)
line('Рабочая папка / cwd', ROOT)

const envPath = join(ROOT, '.env.local')
line('.env.local', existsSync(envPath) ? 'найден' : 'ОТСУТСТВУЕТ (нужен для запуска)')

if (existsSync(envPath)) {
  const raw = readFileSync(envPath, 'utf8')
  const hasUrl = /^VITE_SUPABASE_URL=\S+/m.test(raw)
  const hasAnon = /^VITE_SUPABASE_ANON_KEY=\S+/m.test(raw)
  const hasService = /^SUPABASE_SERVICE_ROLE_KEY=\S+/m.test(raw)
  line('VITE_SUPABASE_URL', hasUrl ? 'задан' : 'пусто')
  line('VITE_SUPABASE_ANON_KEY', hasAnon ? 'задан' : 'пусто')
  line('SUPABASE_SERVICE_ROLE_KEY', hasService ? 'задан' : 'пусто')
}

line('node_modules', existsSync(join(ROOT, 'node_modules')) ? 'установлены' : 'нет — выполните npm install')
line('dist/', existsSync(join(ROOT, 'dist')) ? 'собран' : 'не собран — npm run build')
line('Миграции', existsSync(join(ROOT, 'supabase', 'migrations', '0001_schema.sql')) ? 'на месте' : 'нет')
line('Edge Functions', existsSync(join(ROOT, 'supabase', 'functions', 'submit-exam', 'index.ts')) ? 'на месте' : 'нет')
line('Содержание курса', join('supabase', 'seed', 'lessons'))
console.log('\nСекреты не выводятся. service_role никогда не попадает в браузер.\n')
