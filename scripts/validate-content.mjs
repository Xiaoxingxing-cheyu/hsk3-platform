#!/usr/bin/env node
/**
 * Validate lesson JSON before importing it.
 *
 * Usage:
 *   npm run content:check                 # checks supabase/seed/lessons/*.json
 *   npm run content:check -- path/to.json # checks a single file
 *
 * Catches the mistakes that would otherwise break grading at runtime:
 * a missing answer key, a choice key that matches no option, a match/order
 * answer referencing unknown options, or a prompt without Russian text.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DEFAULT_DIR = join(ROOT, 'supabase', 'seed', 'lessons')
const STUDY_TYPES = new Set(['intro', 'stroke', 'pinyin', 'dictation'])
const KNOWN_TYPES = new Set([
  ...STUDY_TYPES,
  'choice', 'tone', 'match', 'order', 'input', 'speech',
])
const KNOWN_MODULES = new Set(['preview', 'review', 'exam'])

const target = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_DIR
const files = statSync(target).isDirectory()
  ? readdirSync(target).filter((f) => f.endsWith('.json')).map((f) => join(target, f))
  : [target]

let errors = 0
let totalTasks = 0

function fail(file, message) {
  errors += 1
  console.error(`  ✗ ${file}: ${message}`)
}

for (const file of files) {
  const name = file.replace(ROOT + '\\', '').replace(ROOT + '/', '')
  let data
  try {
    data = JSON.parse(readFileSync(file, 'utf8'))
  } catch (err) {
    fail(name, `невалидный JSON — ${err.message}`)
    continue
  }

  if (!data.course?.code) fail(name, 'нет course.code')
  if (!Array.isArray(data.lessons) || data.lessons.length === 0) {
    fail(name, 'lessons пуст')
    continue
  }

  const seenOrdinals = new Set()
  console.log(`\n• ${name} — ${data.course?.title_ru ?? '?'}`)

  for (const lesson of data.lessons) {
    if (!lesson.ordinal) fail(name, 'у урока нет ordinal')
    if (seenOrdinals.has(lesson.ordinal)) fail(name, `дублируется ordinal ${lesson.ordinal}`)
    seenOrdinals.add(lesson.ordinal)

    for (const [module, list] of Object.entries(lesson.modules ?? {})) {
      if (!KNOWN_MODULES.has(module)) fail(name, `неизвестный модуль "${module}"`)
      if (!Array.isArray(list)) {
        fail(name, `modules.${module} должен быть массивом`)
        continue
      }
      totalTasks += list.length

      list.forEach((ex, index) => {
        const where = `${module}[${index + 1}]`
        if (!KNOWN_TYPES.has(ex.type)) fail(name, `${where}: неизвестный type "${ex.type}"`)
        if (!ex.prompt?.ru) fail(name, `${where}: нет prompt.ru`)
        if (!ex.prompt?.en) fail(name, `${where}: нет prompt.en (английский трек)`)
        if (!STUDY_TYPES.has(ex.type) && !ex.answer) fail(name, `${where}: нет answer (обязателен)`)

        if (ex.type === 'choice') {
          const ids = new Set((ex.options ?? []).map((o) => o.id))
          if (!ids.has(ex.answer?.correct_option_id)) {
            fail(name, `${where}: correct_option_id не найден среди options`)
          }
        }
        if (ex.type === 'match') {
          const ids = new Set((ex.options ?? []).map((o) => o.id))
          const map = ex.answer?.map ?? {}
          if (Object.keys(map).length === 0) fail(name, `${where}: пустая карта соответствий`)
          for (const [left, right] of Object.entries(map)) {
            if (!ids.has(left)) fail(name, `${where}: неизвестный левый id ${left}`)
            if (!ids.has(right)) fail(name, `${where}: неизвестный правый id ${right}`)
          }
        }
        if (ex.type === 'order') {
          const ids = new Set((ex.options ?? []).map((o) => o.id))
          const order = ex.answer?.order ?? []
          if (order.length === 0) fail(name, `${where}: пустой порядок`)
          if (order.length !== ids.size) fail(name, `${where}: порядок использует не все слова`)
          for (const token of order) if (!ids.has(token)) fail(name, `${where}: неизвестный токен ${token}`)
        }
        if (ex.type === 'input') {
          const mode = ex.prompt?.input_mode ?? 'hanzi'
          if (mode === 'native') {
            if (!(ex.answer?.accepted_ru ?? []).length) fail(name, `${where}: native input без accepted_ru`)
            if (!(ex.answer?.accepted_en ?? []).length) fail(name, `${where}: native input без accepted_en`)
          } else if (!(ex.answer?.accepted ?? []).length) {
            fail(name, `${where}: пустой accepted`)
          }
        }
        if (ex.type === 'speech') {
          const target = String(ex.answer?.target ?? '')
          if (!target) {
            fail(name, `${where}: нет target`)
          } else if ((target.match(/[\u3400-\u9fff]/g) || []).length < 2) {
            fail(
              name,
              `${where}: speech target "${target}" contains fewer than 2 Han characters — single-character recognition is unstable`,
            )
          }
        }
      })

      console.log(`   ${module}: ${list.length} заданий`)
    }
  }
}

console.log(`\nВсего заданий: ${totalTasks}`)
if (errors > 0) {
  console.error(`\n✗ Найдено ошибок: ${errors}. Исправьте JSON перед npm run seed.\n`)
  process.exit(1)
}
console.log('✓ Содержание корректно.\n')
