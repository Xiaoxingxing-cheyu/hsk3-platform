/** Shared formatting helpers (dates, scores, tone numbers). */
export function formatDate(value, locale = 'ru-RU') {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value))
  } catch {
    return String(value)
  }
}

export function formatDateShort(value, locale = 'ru-RU') {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' }).format(
      new Date(value),
    )
  } catch {
    return String(value)
  }
}

export function formatPercent(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '—'
  return `${Math.round(Number(value))}%`
}

/**
 * Russian plural form for a count (1 урок / 2 урока / 5 уроков).
 * Used in UI copy where the number changes: hardcoding "уроков" produces
 * visibly wrong text like "1 уроков".
 */
export function pluralRu(count, one, few, many) {
  const n = Math.abs(Number(count) || 0)
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

/** English plural form for a count (1 lesson / 2 lessons). */
export function pluralEn(count, one, many) {
  return Number(count) === 1 ? one : (many ?? `${one}s`)
}

/** Human wording for a 0-100 score. */
export function scoreTone(value) {
  const n = Number(value)
  if (Number.isNaN(n)) return 'muted'
  if (n >= 80) return 'green'
  if (n >= 60) return 'amber'
  return 'red'
}

export const MODULE_LABELS = {
  preview: { ru: 'Предварительное изучение', en: 'Pre-study', zh: '课前预习' },
  video: { ru: 'Видеоурок', en: 'Video lesson', zh: '课程视频' },
  review: { ru: 'Повторение', en: 'Review', zh: '课后复习' },
  exam: { ru: 'Итоговый тест', en: 'Lesson test', zh: '综合测试' },
}

export const STATUS_LABELS = {
  not_started: { ru: 'Не начато', zh: '未开始' },
  in_progress: { ru: 'В процессе', zh: '进行中' },
  completed: { ru: 'Завершено', zh: '已完成' },
}
