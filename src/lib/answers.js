/** Turn stored JSON answers into human-readable bilingual strings. */

function optionText(exercise, optionId) {
  const opt = (exercise?.options || []).find((o) => o.id === optionId)
  if (!opt) return optionId ?? '—'
  return opt.pinyin && opt.text !== opt.pinyin ? `${opt.text} (${opt.pinyin})` : opt.text
}

/** The answer the student submitted, rendered for the review screen. */
export function describeSubmitted(exercise, response) {
  if (!response) return '—'
  switch (exercise?.type) {
    case 'choice':
      return optionText(exercise, response.option_id)
    case 'tone':
      return `${response.tone} ${['', 'ˉ', 'ˊ', 'ˇ', 'ˋ', '·'][response.tone] || ''}`.trim()
    case 'order':
      return (response.order || [])
        .map((id) => (exercise.options || []).find((o) => o.id === id)?.text ?? id)
        .join('')
    case 'match':
      return (response.pairs || [])
        .map((p) => {
          const left = (exercise.options || []).find((o) => o.id === p.left)?.text ?? p.left
          const right = (exercise.options || []).find((o) => o.id === p.right)?.text ?? p.right
          return `${left} → ${right}`
        })
        .join('; ')
    case 'input':
      return response.text || '—'
    case 'speech':
      return response.transcript || '—'
    default:
      return JSON.stringify(response)
  }
}

/** The correct answer returned by the grading function after submission. */
export function describeCorrect(exercise, correctAnswer) {
  if (!correctAnswer) return null
  if (correctAnswer.display) return correctAnswer.display
  if (correctAnswer.correct_option_id) return optionText(exercise, correctAnswer.correct_option_id)
  if (correctAnswer.tone) return `${correctAnswer.tone}`
  if (correctAnswer.order) {
    return correctAnswer.order
      .map((id) => (exercise?.options || []).find((o) => o.id === id)?.text ?? id)
      .join('')
  }
  if (correctAnswer.accepted?.[0]) return correctAnswer.accepted[0]
  if (correctAnswer.target) return correctAnswer.target
  return null
}
