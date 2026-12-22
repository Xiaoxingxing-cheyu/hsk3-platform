#!/usr/bin/env node
/**
 * Import course content into Supabase.
 *
 * Usage:  npm run seed            (reads .env.local automatically via --env-file)
 *
 * Content lives in supabase/seed/lessons/*.json and is NOT bundled into the
 * frontend: its `answer` fields are the protected answer keys. The script uses
 * the service_role key (server-side only) and writes:
 *   courses, lessons, lesson_contents, exercises, exercise_keys
 *
 * The operation is idempotent: rows are upserted on natural keys, exercise ids
 * stay stable, and obsolete exercises are deactivated instead of deleted so
 * that existing student answers are never destroyed.
 */
import './env.mjs'
import { readFile, readdir } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')
const SEED_DIR = join(ROOT, 'supabase', 'seed', 'lessons')

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!url || !serviceKey) {
  console.error(`
✗ Не хватает переменных окружения. / Missing environment variables.

Нужно добавить в .env.local:
  VITE_SUPABASE_URL=https://<project-ref>.supabase.co
  SUPABASE_SERVICE_ROLE_KEY=<service_role key>

service_role ключ используется только этим скриптом (Node.js) и никогда не попадает в браузер.
`)
  process.exit(1)
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
})

const failures = []

function log(message) {
  console.log(message)
}

async function loadLessonFiles() {
  const files = (await readdir(SEED_DIR)).filter((f) => f.endsWith('.json'))
  const parsed = []
  for (const file of files) {
    const raw = await readFile(join(SEED_DIR, file), 'utf8')
    try {
      parsed.push({ file, data: JSON.parse(raw) })
    } catch (err) {
      throw new Error(`JSON в файле ${file} повреждён: ${err.message}`)
    }
  }
  return parsed
}

function validateLessonFile(data, file) {
  if (!data.course?.code) throw new Error(`${file}: отсутствует course.code`)
  if (!Array.isArray(data.lessons) || data.lessons.length === 0) {
    throw new Error(`${file}: lessons пуст`)
  }
  for (const lesson of data.lessons) {
    if (!lesson.ordinal) throw new Error(`${file}: у урока нет ordinal`)
    const modules = lesson.modules ?? {}
    for (const [module, list] of Object.entries(modules)) {
      if (!['preview', 'review', 'exam'].includes(module)) {
        throw new Error(`${file}: неизвестный модуль "${module}"`)
      }
      if (!Array.isArray(list)) throw new Error(`${file}: modules.${module} должен быть массивом`)
      for (const [i, ex] of list.entries()) {
        if (!ex.type) throw new Error(`${file}: ${module}[${i}] без type`)
        if (!['intro', 'stroke', 'pinyin', 'dictation'].includes(ex.type) && !ex.answer) {
          throw new Error(`${file}: ${module}[${i}] (${ex.type}) без answer`)
        }
      }
    }
  }
}

async function upsertCourse(course) {
  const payload = {
    code: course.code,
    level: course.level ?? 1,
    title_ru: course.title_ru ?? course.title_en,
    title_en: course.title_en ?? null,
    title_zh: course.title_zh,
    subtitle_ru: course.subtitle_ru ?? null,
    subtitle_en: course.subtitle_en ?? null,
    subtitle_zh: course.subtitle_zh ?? null,
    description_ru: course.description_ru ?? null,
    description_en: course.description_en ?? null,
    description_zh: course.description_zh ?? null,
    textbook: course.textbook ?? null,
    is_published: course.is_published !== false,
  }

  const { data, error } = await supabase
    .from('courses')
    .upsert(payload, { onConflict: 'code' })
    .select('id, code')
    .single()

  if (error) throw new Error(`course upsert: ${error.message}`)
  return data
}

async function upsertLesson(courseId, lesson) {
  const payload = {
    course_id: courseId,
    ordinal: lesson.ordinal,
    title_ru: lesson.title_ru ?? lesson.title_en,
    title_en: lesson.title_en ?? null,
    title_zh: lesson.title_zh,
    focus_hanzi: lesson.focus_hanzi ?? null,
    summary_ru: lesson.summary_ru ?? null,
    summary_en: lesson.summary_en ?? null,
    summary_zh: lesson.summary_zh ?? null,
    is_published: lesson.is_published !== false,
  }

  const { data, error } = await supabase
    .from('lessons')
    .upsert(payload, { onConflict: 'course_id,ordinal' })
    .select('id, ordinal')
    .single()

  if (error) throw new Error(`lesson upsert (${lesson.ordinal}): ${error.message}`)
  return data
}

async function upsertVideo(lessonId, video) {
  const { error } = await supabase.from('lesson_contents').upsert(
    {
      lesson_id: lessonId,
      video: video ?? {},
      version: 1,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'lesson_id' },
  )
  if (error) throw new Error(`lesson_contents upsert: ${error.message}`)
}

async function upsertExercises(lessonId, module, list) {
  if (list.length === 0) {
    const { error } = await supabase
      .from('exercises')
      .update({ is_active: false })
      .eq('lesson_id', lessonId)
      .eq('module', module)
      .eq('is_active', true)
    if (error) throw new Error(`exercises deactivate empty ${module}: ${error.message}`)
    return 0
  }

  const rows = list.map((ex, index) => ({
    lesson_id: lessonId,
    module,
    ordinal: index + 1,
    type: ex.type,
    prompt: ex.prompt ?? {},
    options: ex.options ?? [],
    media: ex.media ?? {},
    points: ex.points ?? 10,
    is_active: true,
  }))

  const { data, error } = await supabase
    .from('exercises')
    .upsert(rows, { onConflict: 'lesson_id,module,ordinal' })
    .select('id, ordinal')

  if (error) throw new Error(`exercises upsert (${module}): ${error.message}`)

  const idByOrdinal = new Map((data ?? []).map((row) => [row.ordinal, row.id]))

  const keys = list
    .map((ex, index) => {
      const exerciseId = idByOrdinal.get(index + 1)
      if (!exerciseId) return null
      return {
        exercise_id: exerciseId,
        answer: ex.answer ?? {},
        explanation_ru: ex.explanation?.ru ?? null,
        explanation_zh: ex.explanation?.zh ?? null,
        explanation_en: ex.explanation?.en ?? null,
      }
    })
    .filter(Boolean)

  if (keys.length > 0) {
    const { error: keyError } = await supabase
      .from('exercise_keys')
      .upsert(keys, { onConflict: 'exercise_id' })
    if (keyError) throw new Error(`exercise_keys upsert (${module}): ${keyError.message}`)
  }

  // Deactivate exercises that no longer exist in the JSON.
  const { error: deactivateError } = await supabase
    .from('exercises')
    .update({ is_active: false })
    .eq('lesson_id', lessonId)
    .eq('module', module)
    .gt('ordinal', list.length)

  if (deactivateError) throw new Error(`exercises deactivate (${module}): ${deactivateError.message}`)

  return list.length
}

async function main() {
  log(`\n=== Импорт содержания курса / Course content import ===\n`)
  log(`Supabase: ${url}`)

  const files = await loadLessonFiles()
  if (files.length === 0) {
    log('Нет файлов в supabase/seed/lessons — нечего импортировать.')
    return
  }

  for (const { file, data } of files) {
    validateLessonFile(data, file)
    log(`\n• ${file}`)

    const course = await upsertCourse(data.course)
    log(`  курс: ${data.course.title_ru} (${course.code})`)

    for (const lesson of data.lessons) {
      const row = await upsertLesson(course.id, lesson)
      await upsertVideo(row.id, lesson.video)

      let total = 0
      for (const module of ['preview', 'review', 'exam']) {
        const list = lesson.modules?.[module] ?? []
        const count = await upsertExercises(row.id, module, list)
        total += count
        log(`  урок ${lesson.ordinal} · ${module}: ${count} заданий`)
      }
      log(`  всего заданий: ${total}`)
    }
  }

  log(`\n✓ Готово. Содержание загружено.`)
  log(`  Проверьте: npm run verify\n`)
}

main().catch(async (err) => {
  failures.push(err)
  console.error(`\n✗ Ошибка импорта: ${err.message}\n`)
  if (err.message.includes('permission') || err.message.includes('policy')) {
    console.error('Подсказка: убедитесь, что миграции 0001-0003 выполнены, а ключ — service_role.')
  }
  process.exit(1)
})
