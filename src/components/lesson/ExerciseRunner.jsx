/**
 * One-task-at-a-time learning runner (preview / review / exam).
 *
 * The runner is intentionally "dumb" about correctness: every answer is sent
 * to the `submit-exam` Edge Function, which grades it server-side, stores the
 * attempt, awards XP and returns feedback. Nothing here can fake a score.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bi, BtnLabel } from '../common/Bi.jsx'
import { Modal } from '../common/Modal.jsx'
import { ProgressBar } from '../common/States.jsx'
import { useToast } from '../common/Toast.jsx'
import { ExerciseBody, emptyResponse, exerciseLabel, isResponseComplete } from '../exercises/index.jsx'
import { callFunction } from '../../services/supabase/functions.js'
import { speak, stopSpeaking } from '../../features/speech/speech.js'
import { ResultScreen } from './ResultScreen.jsx'
import { localizedField, useLocale } from '../../i18n/index.jsx'

export function ExerciseRunner({ lesson, module, exercises, onFinished, onExit, onRepeat, backTo }) {
  const toast = useToast()
  const navigate = useNavigate()
  const locale = useLocale()

  const [attemptId, setAttemptId] = useState(null)
  const [queue, setQueue] = useState(() =>
    exercises.map((exercise) => ({ exercise, redo: false })),
  )
  const [index, setIndex] = useState(0)
  const [response, setResponse] = useState(() => emptyResponse(exercises[0]?.type))
  const [result, setResult] = useState(null)
  const [wrongCount, setWrongCount] = useState(0)
  const [busy, setBusy] = useState(false)
  const [xp, setXp] = useState(0)
  const [answers, setAnswers] = useState([])
  const [confirmQuit, setConfirmQuit] = useState(false)
  const [summary, setSummary] = useState(null)
  const [fatalError, setFatalError] = useState(null)

  const entry = queue[index]
  const current = entry?.exercise
  const isRedo = Boolean(entry?.redo)
  const total = queue.length
  const isIntro = current?.type === 'intro'
  const isExam = module === 'exam'
  const answeredCount = answers.length

  // Stop any audio when the runner leaves the screen.
  useEffect(() => () => stopSpeaking(), [])

  const stateRef = useRef({ index, attemptId })
  stateRef.current = { index, attemptId }

  // ---- start the attempt on the server ---------------------------------
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const data = await callFunction('submit-exam', {
          action: 'start',
          lesson_id: lesson.id,
          module,
        })
        if (cancelled) return
        setAttemptId(data.attempt.id)
      } catch (err) {
        if (cancelled) return
        setFatalError(err.message)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [lesson.id, module])

  /** Show a queue entry, clearing all feedback and colours. */
  const advanceTo = useCallback((nextIndex, nextQueue) => {
    setResult(null)
    setWrongCount(0)
    setIndex(nextIndex)
    setResponse(emptyResponse(nextQueue[nextIndex]?.exercise?.type))
  }, [])

  async function submitAnswer() {
    if (!attemptId || !current) return
    setBusy(true)
    try {
      const data = await callFunction('submit-exam', {
        action: 'grade',
        attempt_id: attemptId,
        lesson_id: lesson.id,
        module,
        exercise_id: current.id,
        response,
        locale,
      })
      const payload = data.data ?? data
      setResult(payload)
      setXp((v) => v + (payload.points_awarded || 0))
      setAnswers((prev) => {
        const previous = prev.find((a) => a.exercise_id === current.id)
        const everWrong =
          payload.ever_wrong ?? (Boolean(previous?.ever_wrong) || !payload.is_correct)
        return [
          ...prev.filter((a) => a.exercise_id !== current.id),
          {
            exercise_id: current.id,
            ordinal: current.ordinal,
            type: current.type,
            prompt: current.prompt,
            response,
            is_correct: Boolean(payload.is_correct),
            ever_wrong: Boolean(everWrong),
            points_awarded: payload.points_awarded || 0,
            correct_answer: payload.correct_answer,
            explanation: payload.explanation,
          },
        ]
      })
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    if (!attemptId) return
    stopSpeaking()
    setBusy(true)
    try {
      const data = await callFunction('submit-exam', {
        action: 'finalize',
        attempt_id: attemptId,
        lesson_id: lesson.id,
        module,
      })
      setSummary(data.data ?? data)
      onFinished?.(data.data ?? data)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  function primaryAction() {
    if (isIntro) {
      stopSpeaking()
      if (index + 1 >= total) return finish()
      return advanceTo(index + 1, queue)
    }
    if (!result) return submitAnswer()

    // Leaving the current card: stop whatever is still being read aloud.
    stopSpeaking()

    if (result.is_correct) {
      if (index + 1 >= total) return finish()
      return advanceTo(index + 1, queue)
    }

    // Exam: no retry, no queue — just move to the next task. The wrong task
    // yields no points and is not counted in the exam score.
    if (isExam) {
      if (index + 1 >= total) return finish()
      return advanceTo(index + 1, queue)
    }

    // First mistake: stay on the same task, clear colours/feedback and retry.
    if (wrongCount < 1) {
      setResult(null)
      setWrongCount((count) => count + 1)
      setResponse(emptyResponse(current.type))
      return
    }

    // Second mistake: the correct answer is already shown in the feedback.
    // Move on and put this task at the very end of the queue — it keeps
    // returning until the student gets it right.
    const nextQueue = [...queue, { exercise: current, redo: true }]
    setQueue(nextQueue)
    advanceTo(index + 1, nextQueue)
  }

  // Enter triggers the primary action (fast keyboard flow on desktop).
  useEffect(() => {
    function onKey(e) {
      if (e.key !== 'Enter' || busy || summary || confirmQuit) return
      if (e.target instanceof HTMLTextAreaElement) return
      const ready = isIntro || result || isResponseComplete(current?.type, response)
      if (!ready) return
      e.preventDefault()
      primaryAction()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const label = useMemo(() => (current ? exerciseLabel(current) : null), [current])

  if (fatalError) {
    return (
      <div className="runner">
        <div className="alert alert--error">
          <span className="alert__icon">⚠️</span>
          <div>
            <div>
              {(locale === 'en' ? 'Could not start the lesson: ' : 'Не удалось начать занятие: ') + fatalError}
            </div>
            <div className="bi__zh" lang="zh">
              无法开始练习，请稍后再试。
            </div>
          </div>
        </div>
        <button type="button" className="btn btn--ghost" onClick={() => navigate(backTo || '/student')}>
          <BtnLabel ru="Назад" zh="返回" />
        </button>
      </div>
    )
  }

  if (summary) {
    return (
      <ResultScreen
        summary={summary}
        module={module}
        answers={answers}
        onExit={() => onExit?.()}
        onRepeat={onRepeat}
      />
    )
  }

  if (!current) {
    return (
      <div className="empty">
        <span className="empty__emoji">🫥</span>
        <Bi ru="В этом модуле пока нет заданий." zh="此模块暂无练习。" />
      </div>
    )
  }

  const canSubmit = isIntro || Boolean(result) || isResponseComplete(current.type, response)
  const progressValue = isIntro ? index : result ? index + 1 : index
  // The correct answer / explanation appear once the student has failed twice
  // on this appearance (or when the answer is correct). In the exam a wrong
  // answer only says "Incorrect": no answer reveal, no explanation, no queue.
  const revealAnswer = Boolean(result && (result.is_correct || (!isExam && wrongCount >= 1)))
  const showAnswerBox = Boolean(
    result &&
      !result.is_correct &&
      !isExam &&
      wrongCount >= 1 &&
      result.correct_answer?.display,
  )
  const feedbackTitle = result?.is_correct
    ? { ru: 'Правильный ответ', en: 'Correct answer', zh: '回答正确' }
    : isExam
      ? { ru: 'Неправильно', en: 'Incorrect', zh: '回答错误' }
      : wrongCount >= 1
        ? { ru: 'Правильный ответ', en: 'Correct answer', zh: '正确答案' }
        : { ru: 'Попробуйте ещё раз', en: 'Try again', zh: '请再试一次' }

  return (
    <div className="runner">
      <div className="runner__top">
        <div className="runner__meta">
          <button
            type="button"
            className="runner__quit"
            aria-label={locale === 'en' ? 'Exit' : 'Выйти'}
            onClick={() => setConfirmQuit(true)}
          >
            ✕
          </button>
          <span>
            {Math.min(index + 1, total)} / {total}
          </span>
          {module !== 'preview' ? (
            <span title={locale === 'en' ? 'Experience' : 'Опыт'}>⚡ {xp} XP</span>
          ) : null}
        </div>
        <ProgressBar
          value={progressValue}
          max={total}
          label={locale === 'en' ? 'Lesson progress' : 'Прогресс занятия'}
        />
      </div>

      <div className="ex">
        <div className="ex__type">
          <span>◆</span>
          {label ? <Bi ru={label.ru} en={label.en} zh={label.zh} inline /> : null}
        </div>

        {isRedo ? (
          <div className="retry-banner">
            <span aria-hidden="true">🔁</span>
            <div>
              <div>
                {locale === 'en'
                  ? "Let's take another look at the questions you got wrong."
                  : 'Давайте ещё раз посмотрим на вопросы, в которых вы ошиблись.'}
              </div>
              <div className="bi__zh" lang="zh">
                让我们再看一下之前做错的题目吧
              </div>
            </div>
          </div>
        ) : null}

        <div className="ex__prompt">
          {localizedField(current.prompt, locale)}
          {current.prompt?.zh ? (
            <span className="zh" lang="zh">
              {current.prompt.zh}
            </span>
          ) : null}
        </div>

        {current.prompt?.hint || current.prompt?.hint_ru || current.prompt?.hint_en ? (
          <p className="ex__hint">
            {current.prompt?.hint
              ? localizedField(current.prompt.hint, locale)
              : locale === 'en'
                ? current.prompt?.hint_en ?? current.prompt?.hint_ru
                : current.prompt?.hint_ru}
            {current.prompt?.hint_zh ? (
              <>
                <br />
                <span lang="zh">{current.prompt.hint_zh}</span>
              </>
            ) : null}
          </p>
        ) : null}

        {/* Listening tasks: audio is synthesized by the browser from `media.audio_text` */}
        {current.media?.audio_text ? (
          <div className="row" style={{ marginBottom: 16 }}>
            <AudioButton text={current.media.audio_text} lang={current.media.audio_lang || 'zh-CN'} />
          </div>
        ) : null}

        <ExerciseBody
          exercise={current}
          response={response}
          onChange={setResponse}
          disabled={Boolean(result) || busy}
          result={result}
          hideSolution={isExam && Boolean(result) && !result.is_correct}
        />

        {result ? (
          <div className={`feedback ${result.is_correct ? 'feedback--correct' : 'feedback--wrong'}`}>
            <div className="feedback__title">
              <span>{result.is_correct ? '✓' : '✗'}</span>
              <Bi
                ru={feedbackTitle.ru}
                en={feedbackTitle.en}
                zh={feedbackTitle.zh}
                inline
              />
            </div>
            {showAnswerBox ? (
              <div className="feedback__answer">
                <Bi ru="Верно" zh="正确答案" inline />: <strong>{result.correct_answer.display}</strong>
              </div>
            ) : null}
            {revealAnswer && (result.explanation?.ru || result.explanation?.en || result.explanation?.zh) ? (
              <div className="feedback__body">
                {localizedField(result.explanation, locale)}
                {result.explanation?.zh ? (
                  <div className="bi__zh" lang="zh">
                    {result.explanation.zh}
                  </div>
                ) : null}
              </div>
            ) : null}
            {result.is_correct && result.points_awarded > 0 ? (
              <div className="xs muted">+{result.points_awarded} XP</div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="runner__actions">
        <div className="runner__actions-inner">
          <button
            type="button"
            className="btn btn--lg"
            onClick={primaryAction}
            disabled={!canSubmit || busy || !attemptId}
          >
            {busy ? (
              <span className="spinner" aria-hidden="true" />
            ) : (
              <BtnLabel
                ru={result ? 'Продолжить' : isIntro ? 'Понятно' : 'Проверить'}
                en={result ? 'Continue' : isIntro ? 'Got it' : 'Check'}
                zh={result ? '继续' : isIntro ? '明白了' : '检查'}
              />
            )}
          </button>
        </div>
      </div>

      <Modal
        open={confirmQuit}
        titleRu="Выйти из занятия?"
        titleEn="Leave the lesson?"
        titleZh="确定退出吗？"
        onClose={() => setConfirmQuit(false)}
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setConfirmQuit(false)}>
              <BtnLabel ru="Продолжить" zh="继续" />
            </button>
            <button
              type="button"
              className="btn btn--danger btn--sm"
              onClick={() => {
                setConfirmQuit(false)
                onExit?.()
              }}
            >
              <BtnLabel ru="Выйти" zh="退出" />
            </button>
          </>
        }
      >
        <p className="small muted">
          <Bi
            ru={`Отвечено ${answeredCount} из ${total}. Прогресс сохранится, но результат не будет зачтён до завершения.`}
            en={`Answered ${answeredCount} of ${total}. Progress is kept, but the result counts only after you finish.`}
            zh={`已作答 ${answeredCount} / ${total}。进度会保留，但未完成前不会计分。`}
          />
        </p>
      </Modal>
    </div>
  )
}

/** Reusable text-to-speech button for listening tasks. Press again to stop. */
export function AudioButton({ text, lang = 'zh-CN' }) {
  const locale = useLocale()
  const [playing, setPlaying] = useState(false)
  const playingRef = useRef(false)

  useEffect(
    () => () => {
      if (playingRef.current) stopSpeaking()
    },
    [],
  )

  async function onClick() {
    if (playingRef.current) {
      playingRef.current = false
      setPlaying(false)
      stopSpeaking()
      return
    }
    playingRef.current = true
    setPlaying(true)
    try {
      await speak(text, { lang })
    } finally {
      playingRef.current = false
      setPlaying(false)
    }
  }

  return (
    <button
      type="button"
      className={`audio-btn ${playing ? 'audio-btn--playing' : ''}`}
      onClick={onClick}
      aria-pressed={playing}
      aria-label={locale === 'en' ? 'Play' : 'Прослушать'}
    >
      🔊 <Bi ru="Прослушать" zh="听音" inline />
    </button>
  )
}
