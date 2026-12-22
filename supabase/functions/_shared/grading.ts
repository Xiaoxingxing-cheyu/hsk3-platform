/**
 * Pure grading logic, shared by the `submit-exam` Edge Function and the unit
 * tests (tests/grading.test.ts). No I/O here: given a public exercise, the
 * protected key and the student's response, decide correct / incorrect.
 *
 * Design notes
 *  - Pinyin accepts both tone marks (xué) and tone numbers (xue2).
 *  - Hanzi / Russian / Chinese answers are compared after normalisation
 *    (NFKC, case folding, punctuation and whitespace removed).
 *  - Speech is TEXT matching of the browser transcript, not pronunciation
 *    scoring. A small edit distance tolerance absorbs recogniser noise.
 */

export type ExerciseType =
  | 'intro'
  | 'choice'
  | 'tone'
  | 'match'
  | 'order'
  | 'input'
  | 'speech'
  | 'stroke'
  | 'pinyin'
  | 'dictation'

export interface ExerciseRow {
  id: string
  lesson_id: string
  module: string
  ordinal: number
  type: ExerciseType
  prompt: Record<string, any>
  options: any[]
  media: Record<string, any>
  points: number
}

export interface AnswerKeyRow {
  answer: Record<string, any>
  explanation_ru?: string | null
  explanation_zh?: string | null
  explanation_en?: string | null
}

export type TrackLocale = 'ru' | 'en'

export interface GradeResult {
  isCorrect: boolean
  pointsAwarded: number
  correctAnswer: Record<string, any>
  explanation: { ru: string | null; zh: string | null; en: string | null }
}

const TONE_MARKS: Record<string, string> = {
  '\u0304': '1', // macron
  '\u0301': '2', // acute
  '\u030C': '3', // caron
  '\u0300': '4', // grave
}

/** Lowercase, remove tone marks; keeps letters (incl. ü -> u). */
export function stripDiacritics(value: string): string {
  return (value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/** Extract tone numbers from digits (xue2) or diacritics (xué). */
export function toneSignature(value: string): string {
  const digits = ((value || '').match(/[1-5]/g) ?? []).join('')
  if (digits) return digits
  const marks = (value || '').normalize('NFD').match(/[\u0304\u0301\u030c\u0300]/g) ?? []
  return marks.map((m) => TONE_MARKS[m] ?? '').join('')
}

/** Canonical pinyin: toneless, lowercase, letters only. */
export function normalizePinyin(value: string): string {
  return stripDiacritics(value)
    .toLowerCase()
    .replace(/[^a-z]/g, '')
}

/** Canonical hanzi / Russian / Chinese text. */
export function normalizeText(value: string): string {
  return (value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\u3000]/g, '')
    .replace(/[.,!?;:'"“”‘’()（）\[\]{}<>《》\-–—_、。，！？；：…·]/g, '')
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0
  if (!a.length) return b.length
  if (!b.length) return a.length
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
    }
    prev = cur
  }
  return prev[b.length]
}

export function similarity(a: string, b: string): number {
  if (!a && !b) return 1
  if (!a || !b) return 0
  const max = Math.max(a.length, b.length)
  return 1 - levenshtein(a, b) / max
}

function optionText(exercise: ExerciseRow, optionId: string, locale: TrackLocale = 'ru'): string {
  const opt = (exercise.options ?? []).find((o) => o && o.id === optionId)
  if (!opt) return String(optionId ?? '')
  const primary = locale === 'en' ? opt.text_en ?? opt.text_ru : opt.text_ru ?? opt.text_en
  const text = String(primary ?? opt.text ?? '')
  return opt.pinyin && text !== opt.pinyin ? `${text} (${opt.pinyin})` : text
}

/**
 * Accepted answers for a typed task.
 * `native` means "in the learner's language": accepted_ru on the Russian track,
 * accepted_en on the English track. hanzi / pinyin / zh share one list.
 */
function acceptedFor(answer: Record<string, any>, mode: string, locale: TrackLocale): string[] {
  if (mode === 'native') {
    const localized = locale === 'en' ? answer.accepted_en : answer.accepted_ru
    if (Array.isArray(localized)) return localized.map(String)
    return Array.isArray(answer.accepted) ? answer.accepted.map(String) : []
  }
  if (mode === 'ru' || mode === 'en') {
    const localized = answer[`accepted_${mode}`]
    if (Array.isArray(localized)) return localized.map(String)
  }
  return Array.isArray(answer.accepted) ? answer.accepted.map(String) : []
}

/** Compare a pinyin answer against a list of accepted forms. */
function matchesPinyin(input: string, accepted: string[]): boolean {
  const target = normalizePinyin(input)
  if (!target) return false
  const inputTones = toneSignature(input)
  for (const candidate of accepted) {
    if (normalizePinyin(candidate) !== target) continue
    const candidateTones = toneSignature(candidate)
    // If the student omitted tones entirely, accept the toneless match.
    if (!inputTones) return true
    if (!candidateTones) return true
    if (inputTones === candidateTones) return true
  }
  return false
}

function matchesText(input: string, accepted: string[]): boolean {
  const target = normalizeText(input)
  if (!target) return false
  return accepted.some((candidate) => normalizeText(candidate) === target)
}

/**
 * Grade one answer.
 * `intro` cards are teaching material: they always "pass" and award 0 points.
 */
export function gradeAnswer(
  exercise: ExerciseRow,
  key: AnswerKeyRow,
  response: any,
  locale: TrackLocale = 'ru',
): GradeResult {
  const answer = key?.answer ?? {}
  const explanation = {
    ru: key?.explanation_ru ?? null,
    zh: key?.explanation_zh ?? null,
    en: key?.explanation_en ?? null,
  }
  const points = Number(exercise.points ?? 0)

  const result = (isCorrect: boolean, correctAnswer: Record<string, any>): GradeResult => ({
    isCorrect,
    pointsAwarded: isCorrect ? points : 0,
    correctAnswer,
    explanation,
  })

  switch (exercise.type) {
    case 'intro':
    case 'stroke':
    case 'pinyin':
    case 'dictation':
      return {
        isCorrect: true,
        pointsAwarded: 0,
        correctAnswer: {},
        explanation,
      }

    case 'choice': {
      const correctId = String(answer.correct_option_id ?? '')
      const chosen = String(response?.option_id ?? '')
      return result(chosen !== '' && chosen === correctId, {
        correct_option_id: correctId,
        display: optionText(exercise, correctId, locale),
        display_ru: optionText(exercise, correctId, 'ru'),
        display_en: optionText(exercise, correctId, 'en'),
      })
    }

    case 'tone': {
      const correctTone = Number(answer.tone ?? 0)
      const chosen = Number(response?.tone ?? 0)
      const marks: Record<number, string> = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ', 5: '·' }
      return result(chosen === correctTone, {
        tone: correctTone,
        display: `${correctTone} ${marks[correctTone] ?? ''}`.trim(),
      })
    }

    case 'match': {
      const map: Record<string, string> = answer.map ?? {}
      const pairs: Array<{ left: string; right: string }> = Array.isArray(response?.pairs) ? response.pairs : []
      const submitted: Record<string, string> = {}
      for (const pair of pairs) {
        if (pair && pair.left && pair.right) submitted[String(pair.left)] = String(pair.right)
      }
      const keys = Object.keys(map)
      const isCorrect =
        keys.length > 0 && keys.every((left) => submitted[left] === map[left]) && pairs.length === keys.length
      const buildDisplay = (loc: TrackLocale) =>
        keys
          .map((left) => `${optionText(exercise, left, loc)} → ${optionText(exercise, map[left], loc)}`)
          .join('; ')
      const display = buildDisplay(locale)
      return result(isCorrect, {
        map,
        display,
        display_ru: buildDisplay('ru'),
        display_en: buildDisplay('en'),
      })
    }

    case 'order': {
      const expected: string[] = Array.isArray(answer.order) ? answer.order.map(String) : []
      const submitted: string[] = Array.isArray(response?.order) ? response.order.map(String) : []
      const isCorrect =
        expected.length > 0 &&
        expected.length === submitted.length &&
        expected.every((token, i) => token === submitted[i])
      const display = expected.map((id) => optionText(exercise, id, locale)).join('')
      return result(isCorrect, {
        order: expected,
        display,
        display_ru: expected.map((id) => optionText(exercise, id, 'ru')).join(''),
        display_en: expected.map((id) => optionText(exercise, id, 'en')).join(''),
      })
    }

    case 'input': {
      const mode = String(exercise.prompt?.input_mode ?? 'hanzi')
      const accepted = acceptedFor(answer, mode, locale)
      const text = String(response?.text ?? '')
      const isCorrect = mode === 'pinyin' ? matchesPinyin(text, accepted) : matchesText(text, accepted)
      return result(isCorrect, { accepted, display: accepted[0] ?? '' })
    }

    case 'speech': {
      const target = String(answer.target ?? exercise.prompt?.say ?? '')
      const transcript = String(response?.transcript ?? '')
      const threshold = Number(answer.min_similarity ?? 0.8)
      const score = similarity(normalizeText(transcript), normalizeText(target))
      return result(Boolean(target) && score >= threshold, {
        target,
        display: target,
        similarity: Math.round(score * 100) / 100,
      })
    }

    default:
      return {
        isCorrect: false,
        pointsAwarded: 0,
        correctAnswer: {},
        explanation,
      }
  }
}
