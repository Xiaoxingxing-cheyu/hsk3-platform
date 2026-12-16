#!/usr/bin/env node
/**
 * Verify that every Russian UI string has an English translation.
 *
 * Usage: npm run i18n:check
 *
 * Exits non-zero when a string is missing from src/i18n/en.js, and warns about
 * stale entries (keys no longer present in the code).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import EN from '../src/i18n/en.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const SRC = join(ROOT, 'src')

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (entry.endsWith('.jsx')) out.push(full)
  }
  return out
}

const used = new Map() // ru string -> first file
for (const file of walk(SRC)) {
  const code = readFileSync(file, 'utf8')
  // Strings rendered through <Bi ru="..."> …
  for (const match of code.matchAll(/\bru="([^"]+)"/g)) {
    if (!used.has(match[1])) used.set(match[1], relative(ROOT, file))
  }
  // … FieldLabel hints and Modal titles, which are translated at runtime too.
  for (const match of code.matchAll(/\b(?:hint|titleRu)="([^"]+)"/g)) {
    if (!used.has(match[1])) used.set(match[1], relative(ROOT, file))
  }
  // … and strings passed straight to translate()/t() (nav labels, roles).
  for (const match of code.matchAll(/\b(?:translate|t)\(\s*'([^']+)'/g)) {
    if (!used.has(match[1])) used.set(match[1], relative(ROOT, file))
  }
}

// Labels that live in data arrays and are translated at runtime via t(item.ru),
// so the literal never appears in a `ru="..."` attribute.
const RUNTIME_KEYS = new Set([
  'Преподаватель',
  'Главная',
  'Результаты',
  'Курсы',
  'Назначения',
  'Оценки',
  'Устройства',
  // Defaults rendered through Bi at runtime (not literal ru="..." props).
  'Ошибка',
  'Загрузка…',
  // Fallback device label: <Bi ru={d.label || 'Устройство'} …>
  'Устройство',
])

const missing = [...used.keys()].filter((s) => !(s in EN))
const stale = Object.keys(EN).filter((s) => !used.has(s) && !RUNTIME_KEYS.has(s))

console.log(`Строк в разметке: ${used.size}`)
console.log(`Переводов в словаре: ${Object.keys(EN).length}`)
console.log(`Без перевода: ${missing.length}`)
console.log(`Лишних (нет в коде): ${stale.length}`)

if (missing.length) {
  console.log('\n--- не переведено ---')
  for (const s of missing) console.log(`  ${s}\n     (${used.get(s)})`)
}
if (stale.length) {
  console.log('\n--- устаревшие ключи ---')
  for (const s of stale) console.log(`  ${s}`)
}

if (missing.length) {
  console.error('\n✗ Добавьте переводы в src/i18n/en.js\n')
  process.exit(1)
}
console.log('\n✓ Все строки переведены.\n')
