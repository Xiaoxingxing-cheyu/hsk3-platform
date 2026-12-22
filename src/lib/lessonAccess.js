/**
 * Lesson chaining rule: Lesson N+1 opens only after Lesson N's exam is
 * completed with at least 80 points.  The rule is the same on both tracks.
 */
export const LESSON_LOCK_MESSAGE = {
  ru: 'Чтобы открыть следующий урок, наберите не менее 80 баллов за экзамен предыдущего урока!',
  en: 'To unlock the next lesson, score at least 80 on the previous lesson’s exam!',
  zh: '需要将上一课的考试成绩达到80分以上哦！',
}

export function lessonLockMessage(locale) {
  const head = locale === 'en' ? LESSON_LOCK_MESSAGE.en : LESSON_LOCK_MESSAGE.ru
  return `${head} / ${LESSON_LOCK_MESSAGE.zh}`
}

export function examPassed(row) {
  return row?.status === 'completed' && Number(row?.best_score ?? 0) >= 80
}

/** Pinyin-composition cards belong to HSK 1–2 only; HSK 3+ links omit them. */
export function pinyinVisibleForLevel(courseLevel) {
  return !(Number(courseLevel) >= 3)
}

/** @param {Array} lessons lessons of the same course, sorted or unsorted */
export function isLessonLocked(lesson, lessons = [], progressRows = []) {
  if (!lesson || Number(lesson.ordinal) <= 1) return false
  const previous = lessons
    .filter((candidate) => Number(candidate.ordinal) < Number(lesson.ordinal))
    .sort((a, b) => Number(b.ordinal) - Number(a.ordinal))[0]
  if (!previous) return false
  const exam = progressRows.find(
    (row) => row.lesson_id === previous.id && row.module === 'exam',
  )
  return !examPassed(exam)
}
