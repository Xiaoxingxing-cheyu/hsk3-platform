import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { examPassed, isLessonLocked, pinyinVisibleForLevel } from '../src/lib/lessonAccess.js'
import { gradeAnswer } from '../supabase/functions/_shared/grading.ts'

const data = JSON.parse(
  readFileSync(resolve(process.cwd(), 'supabase/seed/lessons/new-hsk1-lesson-01.json'), 'utf8'),
)
const [lesson1, lesson2] = data.lessons
const preview = lesson1.modules.preview
const review = lesson1.modules.review
const exam = lesson1.modules.exam
const byType = (list: any[], type: string) => list.filter((exercise) => exercise.type === type)
const listening = (list: any[]) =>
  byType(list, 'choice').filter((exercise) => exercise.prompt?.skill === 'listening')

describe('new Lesson 1 content from the textbook and workbook', () => {
  it('has the requested task counts and a completely empty Lesson 2', () => {
    expect(preview).toHaveLength(80)
    expect(review).toHaveLength(70)
    expect(exam).toHaveLength(10)
    expect(lesson2.ordinal).toBe(2)
    expect(lesson2.modules.preview).toHaveLength(0)
    expect(lesson2.modules.review).toHaveLength(0)
    expect(lesson2.modules.exam).toHaveLength(0)
  })

  it('contains the new study-card types and all required practice additions', () => {
    expect(byType(preview, 'stroke')).toHaveLength(18)
    expect(byType(preview, 'pinyin')).toHaveLength(13)
    expect(byType(preview, 'intro')).toHaveLength(6)
    expect(byType(preview, 'speech')).toHaveLength(15)
    expect(listening(preview)).toHaveLength(10)
    expect(byType(review, 'speech')).toHaveLength(15)
    expect(listening(review)).toHaveLength(10)
    expect(byType(review, 'dictation')).toHaveLength(10)
  })

  it('every study card has the data its renderer needs', () => {
    for (const exercise of byType(preview, 'stroke')) {
      expect(typeof exercise.prompt.char).toBe('string')
      expect(exercise.prompt.char.length).toBe(1)
      expect(exercise.prompt.pinyin).toBeTruthy()
    }
    for (const exercise of byType(preview, 'pinyin')) {
      expect(exercise.prompt.hanzi).toBeTruthy()
      expect(Array.isArray(exercise.prompt.syllables)).toBe(true)
      for (const syllable of exercise.prompt.syllables) {
        expect(syllable).toHaveProperty('initial')
        expect(syllable).toHaveProperty('final')
        expect(syllable).toHaveProperty('tone')
      }
    }
    for (const exercise of byType(review, 'dictation')) {
      expect(exercise.prompt.pinyin).toBeTruthy()
      expect(exercise.prompt.hanzi).toBeTruthy()
    }
  })

  it('exam follows the workbook listening/read/practice types and uses the three pictures', () => {
    expect(exam).toHaveLength(10)
    expect(byType(exam, 'speech')).toHaveLength(2)
    expect(byType(exam, 'input')).toHaveLength(4)
    expect(byType(exam, 'tone')).toHaveLength(3)
    expect(byType(exam, 'match')).toHaveLength(1)
    expect(byType(exam, 'stroke')).toHaveLength(0)
    expect(byType(exam, 'pinyin')).toHaveLength(0)
    const pictures = exam[9].options.filter((option: any) => option.side === 'left')
    expect(pictures).toHaveLength(3)
    for (const picture of pictures) expect(picture.image).toMatch(/^\/images\/lesson1\//)
  })

  it('keeps every task available in both RU and EN without language holes', () => {
    for (const list of [preview, review, exam]) {
      for (const exercise of list) {
        expect(typeof exercise.prompt.ru).toBe('string')
        expect(typeof exercise.prompt.en).toBe('string')
        expect(typeof exercise.prompt.zh).toBe('string')
        expect(exercise.prompt.ru.length).toBeGreaterThan(0)
        expect(exercise.prompt.en.length).toBeGreaterThan(0)
        for (const option of exercise.options || []) {
          const hasMeaning = option.text_ru || option.text_en
          if (hasMeaning) {
            expect(option.text_ru).toBeTruthy()
            expect(option.text_en).toBeTruthy()
          }
        }
      }
    }
  })

  it('never uses an isolated single-Han-character speech-recognition target', () => {
    for (const list of [preview, review, exam]) {
      for (const exercise of list) {
        if (exercise.type !== 'speech') continue
        const target = String(exercise.answer?.target ?? '')
        const hanziCount = (target.match(/[\u3400-\u9fff]/g) || []).length
        expect(hanziCount, `speech target "${target}"`).toBeGreaterThanOrEqual(2)
      }
    }
  })
})

describe('lesson and level access rules', () => {
  const lesson1Row = { id: 'l1', ordinal: 1 }
  const lesson2Row = { id: 'l2', ordinal: 2 }

  it('requires at least 80 on the exam to pass and unlock the next lesson', () => {
    expect(examPassed(null)).toBe(false)
    expect(examPassed({ status: 'in_progress', best_score: 100 })).toBe(false)
    expect(examPassed({ status: 'completed', best_score: 79.99 })).toBe(false)
    expect(examPassed({ status: 'completed', best_score: 80 })).toBe(true)
    expect(examPassed({ status: 'completed', best_score: 100 })).toBe(true)
    expect(isLessonLocked(lesson1Row, [lesson1Row, lesson2Row], [])).toBe(false)
    expect(isLessonLocked(lesson2Row, [lesson1Row, lesson2Row], [])).toBe(true)
    expect(
      isLessonLocked(lesson2Row, [lesson1Row, lesson2Row], [
        { lesson_id: 'l1', module: 'exam', status: 'completed', best_score: 75 },
      ]),
    ).toBe(true)
    expect(
      isLessonLocked(lesson2Row, [lesson1Row, lesson2Row], [
        { lesson_id: 'l1', module: 'exam', status: 'completed', best_score: 80 },
      ]),
    ).toBe(false)
  })

  it('shows pinyin-composition cards on HSK 1/2 links only', () => {
    expect(pinyinVisibleForLevel(1)).toBe(true)
    expect(pinyinVisibleForLevel(2)).toBe(true)
    expect(pinyinVisibleForLevel(3)).toBe(false)
    expect(pinyinVisibleForLevel(4)).toBe(false)
  })
})

describe('grading new study cards', () => {
  const base = { id: 'x', lesson_id: 'l', module: 'preview', ordinal: 1, points: 10, options: [], media: {} }
  for (const type of ['stroke', 'pinyin', 'dictation']) {
    it(`${type} is always a zero-point study card`, () => {
      const result = gradeAnswer({ ...base, type, prompt: {} } as any, { answer: {} }, {})
      expect(result.isCorrect).toBe(true)
      expect(result.pointsAwarded).toBe(0)
    })
  }
})
