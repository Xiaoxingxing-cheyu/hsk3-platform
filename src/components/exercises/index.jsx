/**
 * Exercise renderers.
 *
 * Seven primitives cover every required task format:
 *   intro  - teaching card (ungraded)
 *   choice - single choice (hanzi / pinyin / Russian / English / listening)
 *   tone   - tone identification
 *   match  - word ↔ meaning matching
 *   order  - sentence / word ordering
 *   input  - typed answer (hanzi, pinyin, Russian, Chinese)
 *   speech - Web Speech API recognition
 *
 * The public payload never contains the answer key. Feedback is rendered only
 * from the server response (`result`), which arrives after grading.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Bi } from '../common/Bi.jsx'
import { SpeakButton } from '../common/SpeakButton.jsx'
import { localizedField, useLocale } from '../../i18n/index.jsx'
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speak,
  startRecognition,
  stopSpeaking,
} from '../../features/speech/speech.js'

const LETTERS = 'ABCDEFGH'

/** Empty response object for a task type. */
export function emptyResponse(type) {
  switch (type) {
    case 'match':
      return { pairs: [] }
    case 'order':
      return { order: [] }
    case 'input':
      return { text: '' }
    case 'speech':
      return { transcript: '' }
    case 'tone':
      return { tone: null }
    case 'choice':
      return { option_id: null }
    default:
      return {}
  }
}

/** Whether the current response can be submitted. */
export function isResponseComplete(type, response) {
  if (!response) return false
  switch (type) {
    case 'intro':
      return true
    case 'match':
      return Array.isArray(response.pairs) && response.pairs.length > 0
    case 'order':
      return Array.isArray(response.order) && response.order.length > 0
    case 'input':
      return typeof response.text === 'string' && response.text.trim().length > 0
    case 'speech':
      return typeof response.transcript === 'string' && response.transcript.trim().length > 0
    case 'tone':
      return response.tone !== null && response.tone !== undefined
    case 'choice':
      return Boolean(response.option_id)
    default:
      return false
  }
}

/* ------------------------------------------------------------------ */
/* Teaching card                                                       */
/* ------------------------------------------------------------------ */

const TONE_MARKS = { 1: 'ˉ', 2: 'ˊ', 3: 'ˇ', 4: 'ˋ' }

const TONE_NAMES = {
  1: { ru: 'первый тон', en: 'first tone', zh: '第一声' },
  2: { ru: 'второй тон', en: 'second tone', zh: '第二声' },
  3: { ru: 'третий тон', en: 'third tone', zh: '第三声' },
  4: { ru: 'четвёртый тон', en: 'fourth tone', zh: '第四声' },
  5: { ru: 'нейтральный тон', en: 'neutral tone', zh: '轻声' },
}

/**
 * Option label for the current track.
 * `text` stays the same on both tracks (hanzi / pinyin). Meaning options carry
 * `text_ru` + `text_en`; the current track wins, then the other, then `text`.
 */
export function optionLabel(opt, locale = 'ru') {
  if (!opt) return ''
  const primary = locale === 'en' ? opt.text_en ?? opt.text_ru : opt.text_ru ?? opt.text_en
  return primary ?? opt.text ?? ''
}

export function IntroCard({ exercise }) {
  const locale = useLocale()
  const p = exercise.prompt || {}
  const [playingAll, setPlayingAll] = useState(false)
  const playingAllRef = useRef(false)
  const runRef = useRef(0)

  const dialogue = p.dialogue

  // Stop speech when the card changes or leaves the screen. NOTE: two
  // consecutive intro cards are the same component type, so React keeps this
  // component mounted and only changes `exercise.id` — the id dependency is
  // what makes the "Continue stops audio" rule work for consecutive cards.
  useEffect(() => {
    runRef.current += 1
    playingAllRef.current = false
    setPlayingAll(false)
    stopSpeaking()
    return () => {
      runRef.current += 1
      playingAllRef.current = false
      stopSpeaking()
    }
  }, [exercise.id])

  // Read the whole dialogue aloud, line by line. Pressing again stops it.
  async function playDialogue() {
    const turns = dialogue?.turns || []
    if (!turns.length) return
    if (playingAllRef.current) {
      playingAllRef.current = false
      runRef.current += 1
      setPlayingAll(false)
      stopSpeaking()
      return
    }
    const run = runRef.current + 1
    runRef.current = run
    playingAllRef.current = true
    setPlayingAll(true)
    try {
      for (let i = 0; i < turns.length; i += 1) {
        if (runRef.current !== run) break
        await speak(turns[i].hanzi, { lang: 'zh-CN' })
        if (runRef.current !== run) break
        if (i < turns.length - 1) await new Promise((resolve) => setTimeout(resolve, 200))
      }
    } finally {
      if (runRef.current === run) {
        playingAllRef.current = false
        setPlayingAll(false)
      }
    }
  }

  const meaningRows = []
  if (p.meanings) {
    const text = p.meanings[locale] ?? p.meanings.ru ?? p.meanings.en
    if (text) meaningRows.push({ lang: locale === 'en' ? 'en' : 'ru', text })
  }

  return (
    <div>
      {p.hanzi ? (
        <div className="hanzi-display">
          <span className="hanzi-display__char hanzi">{p.hanzi}</span>
          <span className="row" style={{ gap: 8, alignItems: 'center' }}>
            {p.pinyin ? <span className="hanzi-display__pinyin">{p.pinyin}</span> : null}
            <SpeakButton text={p.hanzi} size="sm" />
          </span>
          {p.tone ? (
            <span className="hanzi-display__tone">
              {TONE_MARKS[p.tone] || ''} {TONE_NAMES[p.tone]?.[locale] || `тон ${p.tone}`}
              {TONE_NAMES[p.tone]?.zh ? <span lang="zh"> · {TONE_NAMES[p.tone].zh}</span> : null}
            </span>
          ) : null}
        </div>
      ) : null}

      {meaningRows.length > 0 ? (
        <div className="stack--sm stack" style={{ marginBottom: 20 }}>
          {meaningRows.map((row) => (
            <div className="row" key={row.lang}>
              <span className={`badge ${row.lang === 'en' ? 'badge--blue' : ''}`}>
                {row.lang.toUpperCase()}
              </span>
              <strong>{row.text}</strong>
            </div>
          ))}
        </div>
      ) : null}

      {Array.isArray(p.words) && p.words.length > 0 ? (
        <div className="grid grid--3" style={{ marginBottom: 20 }}>
          {p.words.map((w) => {
            const primary = w[locale] ?? w.ru ?? w.en
            return (
              <div key={w.hanzi} className="word-card" style={{ marginBottom: 0 }}>
                <span className="word-card__hanzi hanzi">{w.hanzi}</span>
                <span className="row" style={{ gap: 6, alignItems: 'center' }}>
                  <span className="word-card__pinyin pinyin">{w.pinyin}</span>
                  <SpeakButton text={w.hanzi} size="sm" />
                </span>
                <span className="word-card__meanings">
                  <span>{primary}</span>
                </span>
              </div>
            )
          })}
        </div>
      ) : null}

      {dialogue && Array.isArray(dialogue.turns) && dialogue.turns.length > 0 ? (
        <div className="dialogue">
          <div className="row row--between" style={{ alignItems: 'center' }}>
            {dialogue.title ? (
              <div className="dialogue__title">{localizedField(dialogue.title, locale)}</div>
            ) : (
              <span />
            )}
            <button
              type="button"
              className={`audio-btn audio-btn--sm ${playingAll ? 'audio-btn--playing' : ''}`}
              onClick={playDialogue}
              aria-pressed={playingAll}
            >
              🔊{' '}
              {playingAll ? (
                <Bi ru="Остановить" zh="停止" inline />
              ) : (
                <Bi ru="Прослушать диалог" zh="听对话" inline />
              )}
            </button>
          </div>
          {dialogue.context ? (
            <p className="small muted dialogue__context">{localizedField(dialogue.context, locale)}</p>
          ) : null}
          {dialogue.turns.map((turn, i) => (
            <div className="dialogue__turn" key={`${turn.speaker ?? 'x'}-${i}`}>
              <div className="dialogue__who">
                <span className="hanzi">{turn.speaker}</span>
                {turn.speaker_pinyin ? <span className="pinyin small">{turn.speaker_pinyin}</span> : null}
              </div>
              <div className="dialogue__bubble" style={{ position: 'relative', paddingRight: 44 }}>
                <div className="hanzi" style={{ fontSize: '1.2rem' }}>
                  {turn.hanzi}
                </div>
                {turn.pinyin ? <div className="pinyin small">{turn.pinyin}</div> : null}
                {turn[locale] || turn.ru ? (
                  <div className="small muted">{turn[locale] ?? turn.ru}</div>
                ) : null}
                <SpeakButton
                  text={turn.hanzi}
                  size="sm"
                  className="dialogue__speak"
                />
              </div>
            </div>
          ))}
        </div>
      ) : null}

      {p.example ? (
        <div className="card" style={{ background: '#f7fdf9', boxShadow: 'none' }}>
          <div className="xs muted" style={{ marginBottom: 6 }}>
            <Bi ru="Пример" zh="例句" inline />
          </div>
          <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
            <div className="hanzi" style={{ fontSize: '1.35rem', flex: 1 }}>
              {p.example.zh}
            </div>
            <SpeakButton text={p.example.zh} size="sm" />
          </div>
          {p.example.pinyin ? <div className="pinyin">{p.example.pinyin}</div> : null}
          <div className="small muted" style={{ marginTop: 4 }}>
            {localizedField(p.example, locale)}
          </div>
        </div>
      ) : null}

      {p.note ? (
        <div className="alert alert--info" style={{ marginTop: 16, marginBottom: 0 }}>
          <span className="alert__icon">💡</span>
          <div>
            <div>{localizedField(p.note, locale)}</div>
            {p.note.zh ? (
              <div className="bi__zh" lang="zh">
                {p.note.zh}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Study cards for the new lesson content                              */
/* ------------------------------------------------------------------ */

/**
 * Animated stroke-order card. The drawing data is bundled locally in
 * `public/hanzi-data` (hanzi-writer-data, free/open data); no paid service
 * is involved. This card is ungraded.
 */
export function StrokeOrderCard({ exercise }) {
  const locale = useLocale()
  const p = exercise.prompt || {}
  const targetRef = useRef(null)
  const writerRef = useRef(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    const el = targetRef.current
    if (!el || !p.char) return undefined
    el.innerHTML = ''
    setError(null)
    ;(async () => {
      try {
        const mod = await import('hanzi-writer')
        if (cancelled) return
        const HanziWriter = mod.default ?? mod
        const writer = HanziWriter.create(el, p.char, {
          width: 220,
          height: 220,
          padding: 12,
          showCharacter: false,
          showOutline: true,
          strokeColor: '#2f8f6b',
          outlineColor: '#cbd5d0',
          radicalColor: '#2f8f6b',
          charDataLoader: (char, onLoad, onError) => {
            fetch(`/hanzi-data/${encodeURIComponent(char)}.json`)
              .then((response) => {
                if (!response.ok) throw new Error(`stroke data ${response.status}`)
                return response.json()
              })
              .then(onLoad)
              .catch(onError)
          },
        })
        writerRef.current = writer
        writer.animateCharacter()
      } catch (err) {
        if (!cancelled) setError(err?.message || 'stroke data')
      }
    })()
    return () => {
      cancelled = true
      try {
        writerRef.current?.cancelQuiz?.()
      } catch {
        /* ignore */
      }
      el.innerHTML = ''
      writerRef.current = null
    }
  }, [p.char, exercise.id])

  const meaning = localizedField(p.meanings, locale)
  return (
    <div className="stack stack--sm" style={{ alignItems: 'center' }}>
      <div
        ref={targetRef}
        role="img"
        aria-label={`${p.char || ''} stroke order / 笔顺`}
        style={{
          width: 220,
          height: 220,
          maxWidth: '100%',
          border: '1px solid var(--c-line)',
          borderRadius: 16,
          background: '#fff',
        }}
      />
      <div className="row" style={{ gap: 10, alignItems: 'center' }}>
        <span className="pinyin" style={{ fontSize: '1.2rem' }}>
          {p.pinyin}
        </span>
        <SpeakButton text={p.char || ''} size="sm" />
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => writerRef.current?.animateCharacter()}>
          ↻ <Bi ru="Повторить" en="Replay" zh="重播笔顺" inline />
        </button>
      </div>
      {meaning ? <div className="small muted">{meaning}</div> : null}
      {error ? (
        <div className="xs muted">
          <Bi
            ru="Не удалось загрузить анимацию. Напишите иероглиф по образцу."
            en="Could not load the animation. Copy the character outline."
            zh="笔顺动画加载失败，可照着字形书写。"
          />
        </div>
      ) : null}
    </div>
  )
}

/** Pinyin initial / final / tone breakdown. Ungraded (shown on HSK 1–2 only). */
export function PinyinCard({ exercise }) {
  const locale = useLocale()
  const p = exercise.prompt || {}
  const syllables = Array.isArray(p.syllables) ? p.syllables : []
  return (
    <div>
      <div className="row" style={{ alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <span className="hanzi" style={{ fontSize: '2rem' }}>
          {p.hanzi}
        </span>
        <span className="pinyin" style={{ fontSize: '1.35rem' }}>
          {p.pinyin}
        </span>
        <SpeakButton text={p.hanzi || ''} size="sm" />
      </div>
      <div className="stack stack--sm">
        {syllables.map((s, index) => {
          const tone = Number(s.tone ?? 0)
          const toneInfo = TONE_NAMES[tone] ?? TONE_NAMES[5]
          return (
            <div key={`${s.text || index}`} className="card" style={{ boxShadow: 'none', padding: 14 }}>
              <div className="row" style={{ gap: 10, alignItems: 'center', marginBottom: 8 }}>
                {s.hanzi ? <span className="hanzi" style={{ fontSize: '1.25rem' }}>{s.hanzi}</span> : null}
                <span className="pinyin" style={{ fontWeight: 700 }}>{s.text}</span>
                <span className="small muted">{toneInfo?.[locale] ?? ''} · {toneInfo?.zh ?? ''}</span>
                <SpeakButton
                  text={s.hanzi || s.text}
                  size="sm"
                  label={`${locale === 'en' ? 'Listen' : 'Прослушать'} ${s.hanzi || s.text} (${s.text})`}
                />
              </div>
              <div className="row" style={{ gap: 14, flexWrap: 'wrap' }}>
                <span>
                  <Bi ru="Инициаль" en="Initial" zh="声母" inline />: <strong lang="en">{s.initial || '∅'}</strong>
                </span>
                <span>
                  <Bi ru="Финаль" en="Final" zh="韵母" inline />: <strong lang="en">{s.final || '—'}</strong>
                </span>
                <span>
                  <Bi ru="Тон" en="Tone" zh="声调" inline />: <strong>{tone === 5 ? '·' : tone}</strong>
                </span>
              </div>
            </div>
          )
        })}
      </div>
      {p.note ? <p className="small muted" style={{ marginTop: 12 }}>{localizedField(p.note, locale)}</p> : null}
    </div>
  )
}

/** Write characters from pinyin on scratch paper, then reveal the answer. */
export function DictationCard({ exercise }) {
  const locale = useLocale()
  const p = exercise.prompt || {}
  const [revealed, setRevealed] = useState(false)

  useEffect(() => {
    setRevealed(false)
  }, [exercise.id])

  return (
    <div className="stack stack--sm" style={{ alignItems: 'center' }}>
      <div className="pinyin" style={{ fontSize: '2rem', fontWeight: 700 }} lang="en">
        {p.pinyin}
      </div>
      {p.meanings ? (
        <div className="small muted">{localizedField(p.meanings, locale)}</div>
      ) : null}
      <button type="button" className="btn btn--secondary btn--sm" onClick={() => setRevealed((v) => !v)}>
        {revealed ? (
          <Bi ru="Скрыть ответ" en="Hide characters" zh="隐藏汉字" inline />
        ) : (
          <Bi ru="Показать иероглифы" en="Show characters" zh="查看正确汉字" inline />
        )}
      </button>
      {revealed ? (
        <div className="row" style={{ alignItems: 'center', gap: 12 }}>
          <span className="hanzi" style={{ fontSize: '2.4rem' }}>{p.hanzi}</span>
          <SpeakButton text={p.hanzi || ''} size="sm" />
        </div>
      ) : (
        <div className="xs muted">
          <Bi ru="Сначала напишите на черновике." en="Write it on scratch paper first." zh="先在草稿纸上写一写。" />
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Single choice                                                       */
/* ------------------------------------------------------------------ */

export function ChoiceExercise({ exercise, response, onChange, disabled, result, hideSolution }) {
  const locale = useLocale()
  const options = exercise.options || []
  const fmt = exercise.prompt?.option_format || 'text'
  const selectedId = response?.option_id
  const correctId = hideSolution ? null : result?.correct_answer?.correct_option_id

  return (
    <div className="options">
      {options.map((opt, i) => {
        const isSelected = selectedId === opt.id
        const isCorrect = result && correctId === opt.id
        const isWrong = result && isSelected && correctId !== opt.id
        const cls = [
          'option',
          isSelected && !result ? 'is-selected' : '',
          isCorrect ? 'is-correct' : '',
          isWrong ? 'is-wrong' : '',
        ]
          .filter(Boolean)
          .join(' ')

        return (
          <button
            key={opt.id}
            type="button"
            className={cls}
            disabled={disabled}
            aria-pressed={isSelected}
            onClick={() => onChange({ option_id: opt.id })}
          >
            <span className="option__key">{LETTERS[i] || i + 1}</span>
            <span className="option__body">
              <span className={fmt === 'hanzi' ? 'option__hanzi hanzi' : ''}>
                {optionLabel(opt, locale)}
              </span>
              {opt.pinyin ? <span className="option__sub pinyin">{opt.pinyin}</span> : null}
              {opt.sub ? <span className="option__sub">{opt.sub}</span> : null}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Tone identification                                                 */
/* ------------------------------------------------------------------ */

const TONES = [
  { tone: 1, mark: 'ˉ', ru: 'Первый тон', en: 'First tone', zh: '第一声' },
  { tone: 2, mark: 'ˊ', ru: 'Второй тон', en: 'Second tone', zh: '第二声' },
  { tone: 3, mark: 'ˇ', ru: 'Третий тон', en: 'Third tone', zh: '第三声' },
  { tone: 4, mark: 'ˋ', ru: 'Четвёртый тон', en: 'Fourth tone', zh: '第四声' },
  { tone: 5, mark: '·', ru: 'Нейтральный', en: 'Neutral tone', zh: '轻声' },
]

export function ToneExercise({ response, onChange, disabled, result, hideSolution }) {
  const locale = useLocale()
  const selected = response?.tone
  const correct = hideSolution ? null : result?.correct_answer?.tone

  return (
    <div className="tone-grid">
      {TONES.map((t) => {
        const cls = [
          'tone-chip',
          selected === t.tone && !result ? 'is-selected' : '',
          result && correct === t.tone ? 'is-correct' : '',
          result && selected === t.tone && correct !== t.tone ? 'is-wrong' : '',
        ]
          .filter(Boolean)
          .join(' ')
        return (
          <button
            key={t.tone}
            type="button"
            className={cls}
            disabled={disabled}
            aria-pressed={selected === t.tone}
            onClick={() => onChange({ tone: t.tone })}
          >
            <span className="tone-chip__mark">{t.mark}</span>
            <span>{locale === 'en' ? t.en : t.ru}</span>
            <span className="tone-chip__label" lang="zh">
              {t.zh}
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Matching                                                            */
/* ------------------------------------------------------------------ */

export function MatchExercise({ exercise, response, onChange, disabled, result, hideSolution }) {
  const locale = useLocale()
  const options = exercise.options || []
  const left = useMemo(() => options.filter((o) => o.side === 'left'), [options])
  const right = useMemo(() => options.filter((o) => o.side === 'right'), [options])

  // A selection can start on either side. Clicking a selected item again
  // deselects it; clicking a paired item (either side) unpairs it.
  const [active, setActive] = useState(null)
  const pairs = response?.pairs || []
  const map = useMemo(() => {
    const m = {}
    for (const p of pairs) m[p.left] = p.right
    return m
  }, [pairs])

  const rightUsed = new Set(pairs.map((p) => p.right))
  const rightOwner = useMemo(() => {
    const m = {}
    for (const p of pairs) m[p.right] = p.left
    return m
  }, [pairs])
  const keyMap = hideSolution ? null : result?.correct_answer?.map || null

  function pair(leftId, rightId) {
    if (!leftId || !rightId || map[leftId] || rightUsed.has(rightId)) return
    onChange({ pairs: [...pairs, { left: leftId, right: rightId }] })
    setActive(null)
  }

  function clickLeft(id) {
    if (disabled) return
    if (map[id]) {
      onChange({ pairs: pairs.filter((p) => p.left !== id) })
      setActive(null)
      return
    }
    if (active?.side === 'left' && active.id === id) {
      setActive(null)
      return
    }
    if (active?.side === 'right') {
      pair(id, active.id)
      return
    }
    setActive({ side: 'left', id })
  }

  function clickRight(id) {
    if (disabled) return
    if (rightUsed.has(id)) {
      const leftId = rightOwner[id]
      onChange({ pairs: pairs.filter((p) => p.right !== id) })
      setActive(null)
      return
    }
    if (active?.side === 'right' && active.id === id) {
      setActive(null)
      return
    }
    if (active?.side === 'left') {
      pair(active.id, id)
      return
    }
    setActive({ side: 'right', id })
  }

  function pairState(leftId) {
    if (!keyMap) return null
    const chosen = map[leftId]
    if (!chosen) return 'missing'
    return keyMap[leftId] === chosen ? 'ok' : 'bad'
  }

  return (
    <div className="grid grid--2" style={{ alignItems: 'start' }}>
      <div className="stack stack--sm">
        <span className="xs muted">
          <Bi ru="Слово" zh="词语" inline />
        </span>
        {left.map((item) => {
          const chosen = map[item.id]
          const state = pairState(item.id)
          const cls = [
            'option',
            active?.side === 'left' && active.id === item.id ? 'is-selected' : '',
            state === 'ok' ? 'is-correct' : '',
            state === 'bad' ? 'is-wrong' : '',
            chosen ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={item.id}
              type="button"
              className={cls}
              disabled={disabled}
              onClick={() => clickLeft(item.id)}
              title={
                chosen
                  ? locale === 'en'
                    ? 'Click to undo the pair'
                    : 'Нажмите, чтобы отменить пару'
                  : undefined
              }
            >
              {item.image ? (
                <img
                  src={item.image}
                  alt={optionLabel(item, locale)}
                  style={{ display: 'block', width: '100%', maxWidth: 190, borderRadius: 8, marginBottom: 6 }}
                />
              ) : null}
              <span className="option__body">
                <span className={item.image ? 'option__sub' : 'option__hanzi hanzi'}>{optionLabel(item, locale)}</span>
                {item.pinyin ? <span className="option__sub pinyin">{item.pinyin}</span> : null}
              </span>
              {chosen ? <span className="option__sub">🔗</span> : null}
            </button>
          )
        })}
      </div>

      <div className="stack stack--sm">
        <span className="xs muted">
          <Bi ru="Значение" zh="释义" inline />
        </span>
        {right.map((item) => {
          const used = rightUsed.has(item.id)
          return (
            <button
              key={item.id}
              type="button"
              className={`option ${used || (active?.side === 'right' && active.id === item.id) ? 'is-selected' : ''}`}
              disabled={disabled}
              onClick={() => clickRight(item.id)}
              title={
                used
                  ? locale === 'en'
                    ? 'Click to undo the pair'
                    : 'Нажмите, чтобы отменить пару'
                  : undefined
              }
            >
              <span className="option__body">
                <span>{optionLabel(item, locale)}</span>
                {item.sub ? <span className="option__sub">{item.sub}</span> : null}
              </span>
            </button>
          )
        })}
      </div>

      {pairs.length > 0 && !disabled ? (
        <div className="xs muted" style={{ gridColumn: '1 / -1' }}>
          <Bi
            ru="Нажмите на слово с любой стороны, чтобы отменить пару."
            zh="点击任意一侧的词语可取消配对。"
            inline
          />
        </div>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Ordering                                                            */
/* ------------------------------------------------------------------ */

export function OrderExercise({ exercise, response, onChange, disabled, result, hideSolution }) {
  const tokens = exercise.options || []
  const order = response?.order || []
  const byId = useMemo(() => Object.fromEntries(tokens.map((t) => [t.id, t])), [tokens])
  const remaining = tokens.filter((t) => !order.includes(t.id))
  const correctOrder = hideSolution ? null : result?.correct_answer?.order || null

  function add(id) {
    if (disabled) return
    onChange({ order: [...order, id] })
  }
  function remove(id) {
    if (disabled) return
    onChange({ order: order.filter((x) => x !== id) })
  }

  return (
    <div>
      <div className="sentence-slots" aria-label="Ваш ответ / 你的答案">
        {order.length === 0 ? (
          <span className="xs muted">
            <Bi ru="Нажимайте на слова ниже…" zh="点击下方词语组句…" inline />
          </span>
        ) : null}
        {order.map((id, idx) => {
          const isRight = correctOrder ? correctOrder[idx] === id : null
          const cls = [
            'token',
            'token--placed',
            correctOrder && isRight ? 'is-correct' : '',
            correctOrder && !isRight ? 'is-wrong' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <button
              key={`${id}-${idx}`}
              type="button"
              className={cls}
              disabled={disabled}
              onClick={() => remove(id)}
            >
              {byId[id]?.text ?? id}
            </button>
          )
        })}
      </div>

      <div className="word-bank">
        {remaining.map((t) => (
          <button key={t.id} type="button" className="token" disabled={disabled} onClick={() => add(t.id)}>
            {t.text}
          </button>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Typed input                                                         */
/* ------------------------------------------------------------------ */

const INPUT_STYLE = {
  hanzi: { className: 'input input--hanzi', placeholder: '用输入法输入汉字', lang: 'zh' },
  pinyin: { className: 'input input--pinyin', placeholder: 'pīnyīn', lang: 'en' },
  ru: { className: 'input', placeholder: 'Напишите по-русски', lang: 'ru' },
  en: { className: 'input', placeholder: 'Write in English', lang: 'en' },
  zh: { className: 'input input--hanzi', placeholder: '写中文句子', lang: 'zh' },
}

export function InputExercise({ exercise, response, onChange, disabled }) {
  const locale = useLocale()
  // `native` = answer in the learner's own language (Russian on /ru, English on /en)
  const rawMode = exercise.prompt?.input_mode || 'hanzi'
  const mode = rawMode === 'native' ? (locale === 'en' ? 'en' : 'ru') : rawMode
  const style = INPUT_STYLE[mode] || INPUT_STYLE.hanzi
  const hint = localizedField(exercise.prompt?.input_hint, locale)
  const ref = useRef(null)

  useEffect(() => {
    if (!disabled) ref.current?.focus()
  }, [exercise.id, disabled])

  return (
    <div>
      <input
        ref={ref}
        type="text"
        className={style.className}
        lang={style.lang}
        placeholder={style.placeholder}
        value={response?.text || ''}
        disabled={disabled}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck="false"
        onChange={(e) => onChange({ text: e.target.value })}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.preventDefault()
        }}
      />
      {hint ? (
        <p className="xs muted" style={{ marginTop: 8 }}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Speech                                                             */
/* ------------------------------------------------------------------ */

export function SpeechExercise({ exercise, response, onChange, disabled }) {
  const locale = useLocale()
  const [listening, setListening] = useState(false)
  const [error, setError] = useState(null)
  const [speaking, setSpeaking] = useState(false)
  const [manual, setManual] = useState(false)
  const speakingRef = useRef(false)
  const stopRef = useRef(null)
  const supported = isSpeechRecognitionSupported()
  const say = exercise.prompt?.say || ''

  useEffect(() => {
    return () => {
      // NOTE: startRecognition returns an object { stop }, not a function.
      stopRef.current?.stop?.()
      if (speakingRef.current) stopSpeaking()
    }
  }, [])

  useEffect(() => {
    setManual(false)
    setError(null)
    setListening(false)
    stopRef.current?.stop?.()
  }, [exercise.id])

  function switchToManual() {
    stopRef.current?.stop?.()
    setListening(false)
    setError(null)
    setManual(true)
  }

  function start() {
    if (disabled) return
    setError(null)
    setListening(true)
    stopRef.current?.stop?.()
    stopRef.current = startRecognition({
      lang: exercise.prompt?.lang || 'zh-CN',
      onResult: (text) => {
        setListening(false)
        if (text) onChange({ transcript: text })
      },
      onError: (code) => {
        setListening(false)
        setError(code)
        if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported', 'network', 'start-failed'].includes(code)) {
          setManual(true)
        }
      },
      onEnd: () => setListening(false),
    })
  }

  async function playSample() {
    if (!say) return
    if (speakingRef.current) {
      speakingRef.current = false
      setSpeaking(false)
      stopSpeaking()
      return
    }
    speakingRef.current = true
    setSpeaking(true)
    try {
      await speak(say, { lang: exercise.prompt?.lang || 'zh-CN' })
    } finally {
      speakingRef.current = false
      setSpeaking(false)
    }
  }

  return (
    <div className="speech-box">
      {say ? (
        <div className="stack stack--sm" style={{ alignItems: 'center' }}>
          <div className="hanzi" style={{ fontSize: '1.6rem' }}>
            {say}
          </div>
          {exercise.prompt?.pinyin ? <div className="pinyin">{exercise.prompt.pinyin}</div> : null}
          {(() => {
            const tr = exercise.prompt?.translation
            if (tr) return <div className="small muted">{localizedField(tr, locale)}</div>
            const legacy = locale === 'en' ? exercise.prompt?.translation_en : exercise.prompt?.translation_ru
            return legacy ? <div className="small muted">{legacy}</div> : null
          })()}
        </div>
      ) : null}

      {isSpeechSynthesisSupported() && say ? (
        <button type="button" className={`audio-btn ${speaking ? 'audio-btn--playing' : ''}`} onClick={playSample}>
          🔊 <Bi ru="Прослушать образец" zh="听示范" inline />
        </button>
      ) : null}

      {!supported || manual ? (
        <div className="alert alert--warn" style={{ marginBottom: 0, textAlign: 'left' }}>
          <span className="alert__icon">⚠️</span>
          <div>
            <div>
              {supported ? (
                <Bi
                  ru="Введите то, что вы прочитали. Ответ будет проверен."
                  en="Type what you read aloud. It will be checked."
                  zh="请输入你朗读的内容，系统会正常检查。"
                />
              ) : (
                <Bi
                  ru="Голосовое распознавание недоступно в этом браузере. Введите предложение вручную — ответ будет проверен."
                  zh="此浏览器不支持语音识别，请手动输入句子，系统仍会正常评分。"
                />
              )}
            </div>
            <input
              type="text"
              className="input input--hanzi"
              style={{ marginTop: 10 }}
              lang="zh"
              value={response?.transcript || ''}
              disabled={disabled}
              onChange={(e) => onChange({ transcript: e.target.value })}
              placeholder={locale === 'en' ? 'Type the sentence here' : 'Введите предложение здесь'}
            />
            {supported ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                style={{ marginTop: 10 }}
                disabled={disabled}
                onClick={() => setManual(false)}
              >
                <Bi ru="Вернуться к микрофону" en="Back to microphone" zh="返回语音输入" inline />
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          <button
            type="button"
            className={`mic-btn ${listening ? 'is-listening' : ''}`}
            onClick={start}
            disabled={disabled || listening}
            aria-label={locale === 'en' ? 'Start recording' : 'Начать запись'}
          >
            🎤
          </button>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            onClick={switchToManual}
            disabled={disabled}
          >
            <Bi
              ru="Не распознаётся? Введите текстом"
              en="Cannot recognize? Type it instead"
              zh="识别不出来？改为文字输入"
            />
          </button>
        </>
      )}

      {listening ? (
        <div className="small muted">
          <Bi ru="Слушаю…" zh="正在听…" inline />
        </div>
      ) : null}

      <div className="transcript" lang="zh">
        {response?.transcript || (
          <span className="xs muted">
            <Bi ru="Распознанный текст появится здесь" zh="识别结果将显示在这里" inline />
          </span>
        )}
      </div>

      {error ? (
        <div className="xs" style={{ color: 'var(--c-danger)' }}>
          {error === 'not-allowed'
            ? locale === 'en'
              ? 'Microphone access is denied. Allow it in your browser settings.'
              : 'Доступ к микрофону запрещён. Разрешите его в настройках браузера.'
            : locale === 'en'
              ? `Recognition error: ${error}`
              : `Ошибка распознавания: ${error}`}
        </div>
      ) : null}

      <div className="xs muted" style={{ maxWidth: 420 }}>
        <Bi
          ru="Это распознавание речи, а не оценка произношения: платформа сравнивает распознанный текст с образцом."
          zh="这是语音识别，不是发音评分：平台只比较识别出的文本与目标句子。"
        />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Dispatcher                                                          */
/* ------------------------------------------------------------------ */

export function ExerciseBody({ exercise, response, onChange, disabled, result, hideSolution = false }) {
  const locale = useLocale()
  switch (exercise.type) {
    case 'intro':
      return <IntroCard exercise={exercise} />
    case 'stroke':
      return <StrokeOrderCard exercise={exercise} />
    case 'pinyin':
      return <PinyinCard exercise={exercise} />
    case 'dictation':
      return <DictationCard exercise={exercise} />
    case 'choice':
      return (
        <ChoiceExercise
          exercise={exercise}
          response={response}
          onChange={onChange}
          disabled={disabled}
          result={result}
          hideSolution={hideSolution}
        />
      )
    case 'tone':
      return (
        <ToneExercise
          response={response}
          onChange={onChange}
          disabled={disabled}
          result={result}
          hideSolution={hideSolution}
        />
      )
    case 'match':
      return (
        <MatchExercise
          exercise={exercise}
          response={response}
          onChange={onChange}
          disabled={disabled}
          result={result}
          hideSolution={hideSolution}
        />
      )
    case 'order':
      return (
        <OrderExercise
          exercise={exercise}
          response={response}
          onChange={onChange}
          disabled={disabled}
          result={result}
          hideSolution={hideSolution}
        />
      )
    case 'input':
      return (
        <InputExercise exercise={exercise} response={response} onChange={onChange} disabled={disabled} />
      )
    case 'speech':
      return (
        <SpeechExercise exercise={exercise} response={response} onChange={onChange} disabled={disabled} />
      )
    default:
      return (
        <div className="alert alert--warn">
          <span className="alert__icon">⚠️</span>
          <div>
            {locale === 'en' ? 'Unknown task type: ' : 'Неизвестный тип задания: '}
            <code>{exercise.type}</code>
            <div className="bi__zh" lang="zh">
              未知题型
            </div>
          </div>
        </div>
      )
  }
}

/** Human label for the task ribbon (three languages; UI picks by track). */
export function exerciseLabel(exercise) {
  const skill = exercise.prompt?.skill
  const bySkill = {
    listening: { ru: 'Аудирование', en: 'Listening', zh: '听辨' },
    reading: { ru: 'Чтение', en: 'Reading', zh: '认读' },
    pinyin: { ru: 'Пиньинь', en: 'Pinyin', zh: '拼音' },
    tone: { ru: 'Тон', en: 'Tone', zh: '声调' },
    meaning: { ru: 'Значение', en: 'Meaning', zh: '释义' },
    vocabulary: { ru: 'Словарь', en: 'Vocabulary', zh: '词汇' },
    grammar: { ru: 'Грамматика', en: 'Grammar', zh: '语法' },
    writing: { ru: 'Письмо', en: 'Writing', zh: '书写' },
    translation: { ru: 'Перевод', en: 'Translation', zh: '翻译' },
    speaking: { ru: 'Говорение', en: 'Speaking', zh: '口语' },
    review: { ru: 'Повторение', en: 'Review', zh: '复习' },
  }
  if (skill && bySkill[skill]) return bySkill[skill]
  switch (exercise.type) {
    case 'intro':
      return { ru: 'Новая тема', en: 'New topic', zh: '新知识' }
    case 'tone':
      return bySkill.tone
    case 'match':
      return { ru: 'Соответствие', en: 'Matching', zh: '配对' }
    case 'order':
      return { ru: 'Порядок слов', en: 'Word order', zh: '语序' }
    case 'input':
      return { ru: 'Письменный ответ', en: 'Written answer', zh: '书写' }
    case 'speech':
      return bySkill.speaking
    case 'stroke':
      return { ru: 'Порядок черт', en: 'Stroke order', zh: '笔顺' }
    case 'pinyin':
      return bySkill.pinyin
    case 'dictation':
      return { ru: 'Диктант', en: 'Dictation', zh: '默写' }
    default:
      return { ru: 'Задание', en: 'Task', zh: '练习' }
  }
}
