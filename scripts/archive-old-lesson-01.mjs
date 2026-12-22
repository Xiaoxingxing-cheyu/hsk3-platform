#!/usr/bin/env node
/**
 * One-off: hide the old Lesson 1 exercises (54 tasks from the first import)
 * before seeding the new textbook/workbook task set.
 *
 * We archive instead of deleting so old attempts and their history stay intact.
 * The old rows keep their IDs, get is_active=false and move to ordinal+1000,
 * freeing ordinals 1..80 for the newly seeded tasks. New exercises get new IDs.
 *
 * Safety: refuses to run when the active Lesson 1 set is not the original 54
 * tasks, so it can never accidentally archive the new content on a re-run.
 */
import './env.mjs'
import { createClient } from '@supabase/supabase-js'

const admin = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
})

const { data: course, error: courseError } = await admin
  .from('courses').select('id').eq('code', 'new-hsk1').single()
if (courseError || !course) throw new Error(`course new-hsk1: ${courseError?.message ?? 'not found'}`)

const { data: lesson, error: lessonError } = await admin
  .from('lessons').select('id').eq('course_id', course.id).eq('ordinal', 1).single()
if (lessonError || !lesson) throw new Error(`lesson 1: ${lessonError?.message ?? 'not found'}`)

const { data: active, error: activeError } = await admin
  .from('exercises').select('id, module, ordinal, type').eq('lesson_id', lesson.id).eq('is_active', true)
if (activeError) throw new Error(activeError.message)

if (active.length === 0) {
  console.log('No active exercises — old content already archived or new content not seeded yet.')
  process.exit(0)
}
if (active.length !== 54) {
  console.error(`Refusing to archive: expected the original 54 active tasks, found ${active.length}.`)
  console.error('This protects the new 160-task set from being archived by re-running this one-off script.')
  process.exit(1)
}

const { count: maxOld } = await admin
  .from('exercises').select('*', { count: 'exact', head: true })
  .eq('lesson_id', lesson.id).gte('ordinal', 1000)
if ((maxOld ?? 0) > 0) {
  console.error('Refusing: Lesson 1 already has exercises at ordinal >= 1000.')
  process.exit(1)
}

for (const item of active.sort((a, b) => b.ordinal - a.ordinal)) {
  const { error } = await admin
    .from('exercises')
    .update({ is_active: false, ordinal: item.ordinal + 1000 })
    .eq('id', item.id)
  if (error) throw new Error(`archive ${item.id}: ${error.message}`)
}

console.log(`Archived ${active.length} old Lesson 1 tasks (inactive, ordinals +1000).`)
console.log('Old attempts/answers remain attached to their original exercise IDs.')
