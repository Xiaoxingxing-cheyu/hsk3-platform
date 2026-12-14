import { describe, expect, it } from 'vitest'
import {
  gradeAnswer,
  normalizePinyin,
  normalizeText,
  similarity,
  toneSignature,
} from '../supabase/functions/_shared/grading.ts'

/** Helpers to build minimal exercise/key fixtures. */
function ex(type, extra = {}) {
  return {
    id: 'ex-1',
    lesson_id: 'lesson-1',
    module: 'review',
    ordinal: 1,
    type,
    prompt: extra.prompt ?? {},
    options: extra.options ?? [],
    media: {},
    points: extra.points ?? 10,
  }
}

function key(answer) {
  return { answer, explanation_ru: 'Объяснение', explanation_zh: '解释' }
}

describe('normalisation', () => {
  it('strips pinyin tone marks', () => {
    expect(normalizePinyin('xué')).toBe('xue')
    expect(normalizePinyin('xuéxiào')).toBe('xuexiao')
    expect(normalizePinyin('XUE2')).toBe('xue')
  })

  it('extracts tone signatures from marks and digits', () => {
    expect(toneSignature('xué')).toBe('2')
    expect(toneSignature('xue2')).toBe('2')
    expect(toneSignature('xuéxiào')).toBe('24')
    expect(toneSignature('xue2xiao4')).toBe('24')
    expect(toneSignature('xue')).toBe('')
  })

  it('normalises hanzi and Russian text', () => {
    expect(normalizeText('  我是学生。 ')).toBe('我是学生')
    expect(normalizeText('Я студент.')).toBe('ястудент')
  })

  it('computes similarity for speech matching', () => {
    expect(similarity('我是学生', '我是学生')).toBe(1)
    expect(similarity('我是学生', '我是学')).toBeGreaterThan(0.7)
    expect(similarity('我是学生', '你好')).toBeLessThan(0.5)
  })
})

describe('choice', () => {
  const exercise = ex('choice', {
    options: [
      { id: 'a', text: 'xué' },
      { id: 'b', text: 'xuè' },
    ],
  })
  const k = key({ correct_option_id: 'a' })

  it('accepts the correct option', () => {
    const result = gradeAnswer(exercise, k, { option_id: 'a' })
    expect(result.isCorrect).toBe(true)
    expect(result.pointsAwarded).toBe(10)
    expect(result.correctAnswer.display).toBe('xué')
  })

  it('rejects a wrong option and awards no points', () => {
    const result = gradeAnswer(exercise, k, { option_id: 'b' })
    expect(result.isCorrect).toBe(false)
    expect(result.pointsAwarded).toBe(0)
    expect(result.correctAnswer.display).toBe('xué')
  })

  it('rejects an empty answer', () => {
    expect(gradeAnswer(exercise, k, {}).isCorrect).toBe(false)
  })
})

describe('tone', () => {
  const exercise = ex('tone')
  const k = key({ tone: 2 })

  it('accepts the second tone', () => {
    const result = gradeAnswer(exercise, k, { tone: 2 })
    expect(result.isCorrect).toBe(true)
    expect(result.correctAnswer.display).toBe('2 ˊ')
  })

  it('rejects the fourth tone', () => {
    expect(gradeAnswer(exercise, k, { tone: 4 }).isCorrect).toBe(false)
  })
})

describe('pinyin input', () => {
  const exercise = ex('input', { prompt: { input_mode: 'pinyin' } })
  const k = key({ accepted: ['xué', 'xue2'] })

  it('accepts tone marks', () => {
    expect(gradeAnswer(exercise, k, { text: 'xué' }).isCorrect).toBe(true)
  })

  it('accepts numeric tones', () => {
    expect(gradeAnswer(exercise, k, { text: 'xue2' }).isCorrect).toBe(true)
  })

  it('accepts toneless input', () => {
    expect(gradeAnswer(exercise, k, { text: 'xue' }).isCorrect).toBe(true)
  })

  it('rejects a wrong tone', () => {
    expect(gradeAnswer(exercise, k, { text: 'xue4' }).isCorrect).toBe(false)
  })

  it('rejects unrelated syllables', () => {
    expect(gradeAnswer(exercise, k, { text: 'shi' }).isCorrect).toBe(false)
  })
})

describe('hanzi input', () => {
  const exercise = ex('input', { prompt: { input_mode: 'hanzi' } })
  const k = key({ accepted: ['学'] })

  it('accepts the exact hanzi', () => {
    expect(gradeAnswer(exercise, k, { text: '学' }).isCorrect).toBe(true)
  })

  it('accepts hanzi with punctuation/whitespace', () => {
    expect(gradeAnswer(exercise, k, { text: ' 学。 ' }).isCorrect).toBe(true)
  })

  it('rejects a different hanzi', () => {
    expect(gradeAnswer(exercise, k, { text: '习' }).isCorrect).toBe(false)
  })
})

describe('translation input', () => {
  const exercise = ex('input', { prompt: { input_mode: 'ru' } })
  const k = key({ accepted: ['я студент', 'я студентка'] })

  it('ignores case and punctuation', () => {
    expect(gradeAnswer(exercise, k, { text: 'Я студент.' }).isCorrect).toBe(true)
  })

  it('accepts a listed synonym', () => {
    expect(gradeAnswer(exercise, k, { text: 'я студентка' }).isCorrect).toBe(true)
  })

  it('rejects an unrelated translation', () => {
    expect(gradeAnswer(exercise, k, { text: 'я учитель' }).isCorrect).toBe(false)
  })
})

describe('order', () => {
  const exercise = ex('order', {
    options: [
      { id: 'b1', text: '学生' },
      { id: 'b2', text: '。' },
      { id: 'b3', text: '我' },
      { id: 'b4', text: '是' },
    ],
  })
  const k = key({ order: ['b3', 'b4', 'b1', 'b2'] })

  it('accepts the correct order', () => {
    const result = gradeAnswer(exercise, k, { order: ['b3', 'b4', 'b1', 'b2'] })
    expect(result.isCorrect).toBe(true)
    expect(result.correctAnswer.display).toBe('我是学生。')
  })

  it('rejects a wrong order', () => {
    expect(gradeAnswer(exercise, k, { order: ['b1', 'b3', 'b4', 'b2'] }).isCorrect).toBe(false)
  })

  it('rejects a partial order', () => {
    expect(gradeAnswer(exercise, k, { order: ['b3', 'b4'] }).isCorrect).toBe(false)
  })
})

describe('match', () => {
  const exercise = ex('match', {
    options: [
      { id: 'L1', side: 'left', text: '学生' },
      { id: 'L2', side: 'left', text: '学校' },
      { id: 'R1', side: 'right', text: 'ученик' },
      { id: 'R2', side: 'right', text: 'школа' },
    ],
  })
  const k = key({ map: { L1: 'R1', L2: 'R2' } })

  it('accepts a complete correct matching', () => {
    const result = gradeAnswer(exercise, k, {
      pairs: [
        { left: 'L1', right: 'R1' },
        { left: 'L2', right: 'R2' },
      ],
    })
    expect(result.isCorrect).toBe(true)
    expect(result.pointsAwarded).toBe(10)
  })

  it('rejects an incomplete matching', () => {
    expect(gradeAnswer(exercise, k, { pairs: [{ left: 'L1', right: 'R1' }] }).isCorrect).toBe(false)
  })

  it('rejects crossed pairs', () => {
    const result = gradeAnswer(exercise, k, {
      pairs: [
        { left: 'L1', right: 'R2' },
        { left: 'L2', right: 'R1' },
      ],
    })
    expect(result.isCorrect).toBe(false)
  })
})

describe('speech', () => {
  const exercise = ex('speech', { prompt: { say: '我是学生' } })
  const k = key({ target: '我是学生', min_similarity: 0.8 })

  it('accepts an exact transcript', () => {
    expect(gradeAnswer(exercise, k, { transcript: '我是学生' }).isCorrect).toBe(true)
  })

  it('accepts a transcript with punctuation', () => {
    expect(gradeAnswer(exercise, k, { transcript: '我是学生。' }).isCorrect).toBe(true)
  })

  it('rejects unrelated speech', () => {
    expect(gradeAnswer(exercise, k, { transcript: '你好吗' }).isCorrect).toBe(false)
  })

  it('rejects an empty transcript', () => {
    expect(gradeAnswer(exercise, k, { transcript: '' }).isCorrect).toBe(false)
  })
})

describe('intro cards', () => {
  it('never awards points and never blocks progress', () => {
    const result = gradeAnswer(ex('intro'), key({}), {})
    expect(result.isCorrect).toBe(true)
    expect(result.pointsAwarded).toBe(0)
  })
})

describe('dual-track (ru / en) grading', () => {
  const choice = ex('choice', {
    prompt: { option_format: 'text' },
    options: [
      { id: 'a', text_ru: 'учитель', text_en: 'teacher' },
      { id: 'b', text_ru: 'ученик', text_en: 'student' },
    ],
  })

  it('localised option text is used for the correct-answer display', () => {
    const k = key({ correct_option_id: 'a' })
    expect(gradeAnswer(choice, k, { option_id: 'a' }, 'ru').correctAnswer.display).toBe('учитель')
    expect(gradeAnswer(choice, k, { option_id: 'a' }, 'en').correctAnswer.display).toBe('teacher')
  })

  it('falls back to text_ru when text_en is missing', () => {
    const exRuOnly = ex('choice', { options: [{ id: 'a', text_ru: 'только русский' }] })
    const result = gradeAnswer(exRuOnly, key({ correct_option_id: 'a' }), { option_id: 'a' }, 'en')
    expect(result.correctAnswer.display).toBe('только русский')
  })

  it('translation input accepts answers in the learner language', () => {
    const translate = ex('input', { prompt: { input_mode: 'native' } })
    const k = key({ accepted_ru: ['спасибо'], accepted_en: ['thank you'] })
    expect(gradeAnswer(translate, k, { text: 'thank you' }, 'en').isCorrect).toBe(true)
    expect(gradeAnswer(translate, k, { text: 'Спасибо!' }, 'ru').isCorrect).toBe(true)
    expect(gradeAnswer(translate, k, { text: 'спасибо' }, 'en').isCorrect).toBe(false)
    expect(gradeAnswer(translate, k, { text: 'thank you' }, 'ru').isCorrect).toBe(false)
  })

  it('hanzi input does not depend on the track', () => {
    const typed = ex('input', { prompt: { input_mode: 'hanzi' } })
    const k = key({ accepted: ['好'] })
    expect(gradeAnswer(typed, k, { text: '好' }, 'ru').isCorrect).toBe(true)
    expect(gradeAnswer(typed, k, { text: '好' }, 'en').isCorrect).toBe(true)
  })

  it('returns all three explanations', () => {
    const k = {
      answer: { correct_option_id: 'a' },
      explanation_ru: 'RU',
      explanation_zh: 'ZH',
      explanation_en: 'EN',
    }
    const result = gradeAnswer(choice, k, { option_id: 'a' }, 'en')
    expect(result.explanation).toEqual({ ru: 'RU', zh: 'ZH', en: 'EN' })
  })

  it('matching display is localised', () => {
    const match = ex('match', {
      options: [
        { id: 'L1', side: 'left', text: '老师' },
        { id: 'R1', side: 'right', text_ru: 'учитель', text_en: 'teacher' },
      ],
    })
    const k = key({ map: { L1: 'R1' } })
    const result = gradeAnswer(match, k, { pairs: [{ left: 'L1', right: 'R1' }] }, 'en')
    expect(result.isCorrect).toBe(true)
    expect(result.correctAnswer.display).toBe('老师 → teacher')
  })
})
