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
import { EXAM_DURATION_MS } from '../../config/exam.js'

export function ExerciseRunner({ lesson, module, exercises, onFinished, onExit, onRepeat, backTo, backRequest = 0 }) {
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
  const [examDeadline, setExamDeadline] = useState(null)
  const [timeLeft, setTimeLeft] = useState(null)
  const finishingRef = useRef(false)
  const timeoutFiredRef = useRef(false)
  const finishRef = useRef(null)
  const handledBackRequestRef = useRef(backRequest)
  const pendingHeaderBackRef = useRef(false)
  const autoSaveReadyRef = useRef(false)
  const autoSaveBlockedRef = useRef(false)
  const autoSaveSnapshotRef = useRef(null)
  const autoSaveInFlightRef = useRef(false)
  const autoSavePendingRef = useRef(false)
  const autoSaveFlushRef = useRef(null)
  const lastAutoSaveErrorAtRef = useRef(0)

  const entry = queue[index]
  const current = entry?.exercise
  const isRedo = Boolean(entry?.redo)
  const total = queue.length
  const isIntro = current?.type === 'intro'
  const isExam = module === 'exam'
  const isStudyCard = ['intro', 'stroke', 'pinyin', 'dictation'].includes(current?.type)
  const answeredCount = answers.length

  // Stop any audio when the runner leaves the screen.
  useEffect(() => () => stopSpeaking(), [])

  const stateRef = useRef({ index, attemptId })
  stateRef.current = { index, attemptId }

  // Automatic draft snapshot. It is written after every settled state change,
  // so a phone pull-to-refresh or an accidental reload resumes exactly here.
  autoSaveSnapshotRef.current =
    attemptId &&
    autoSaveReadyRef.current &&
    !autoSaveBlockedRef.current &&
    !summary &&
    !fatalError
      ? {
          attemptId,
          state: {
            v: 1,
            queue: queue.map((item) => ({ id: item.exercise.id, redo: Boolean(item.redo) })),
            index,
            wrongCount,
            answers,
            xp,
            response,
            result,
          },
        }
      : null

  // ---- start the attempt on the server ---------------------------------
  useEffect(() => {
    let cancelled = false
    autoSaveReadyRef.current = false
    ;(async () => {
      try {
        const data = await callFunction('submit-exam', {
          action: 'start',
          lesson_id: lesson.id,
          module,
        })
        if (cancelled) return
        setAttemptId(data.attempt.id)
        if (module === 'exam') {
          // The platform limit is 25 minutes by default. For local short tests
          // VITE_EXAM_DURATION_MINUTES can make the UI limit earlier; never
          // exceed the server's absolute deadline.
          const startedAt = Date.parse(data.attempt?.started_at ?? '')
          const localDeadline = Number.isFinite(startedAt) ? startedAt + EXAM_DURATION_MS : NaN
          const serverDeadline = data.deadline_at ? Date.parse(data.deadline_at) : NaN
          const deadline = Number.isFinite(localDeadline)
            ? Number.isFinite(serverDeadline)
              ? Math.min(localDeadline, serverDeadline)
              : localDeadline
            : serverDeadline
          if (Number.isFinite(deadline)) setExamDeadline(deadline)
        }

        // Continue a saved preview/review snapshot (chosen "Yes, save" when
        // leaving). Queue order, retries, feedback and answers are restored.
        const saved = data.resume_state
        if (saved && saved.v === 1 && Array.isArray(saved.queue)) {
          const byId = new Map(exercises.map((e) => [e.id, e]))
          const restoredQueue = saved.queue
            .map((item) => ({ exercise: byId.get(item.id), redo: Boolean(item.redo) }))
            .filter((item) => item.exercise)
          if (restoredQueue.length > 0) {
            const nextIndex = Math.min(
              Math.max(Number(saved.index) || 0, 0),
              restoredQueue.length - 1,
            )
            setQueue(restoredQueue)
            setIndex(nextIndex)
            setWrongCount(Number(saved.wrongCount) || 0)
            setAnswers(Array.isArray(saved.answers) ? saved.answers : [])
            setXp(Number(saved.xp) || 0)
            setResponse(
              saved.response ?? emptyResponse(restoredQueue[nextIndex].exercise.type),
            )
            setResult(saved.result ?? null)
          }
        }
        autoSaveBlockedRef.current = false
        autoSaveReadyRef.current = true
      } catch (err) {
        if (cancelled) return
        setFatalError(err.message)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [lesson.id, module, exercises])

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
      if (err?.code === 'EXAM_EXPIRED') {
        await finish()
        return
      }
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function finish() {
    if (!attemptId || finishingRef.current) return
    finishingRef.current = true
    stopSpeaking()
    setBusy(true)
    setConfirmQuit(false)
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
      finishingRef.current = false
      setBusy(false)
    }
  }
  finishRef.current = finish

  async function flushAutoSave() {
    if (autoSaveInFlightRef.current) {
      autoSavePendingRef.current = true
      return
    }
    const snapshot = autoSaveSnapshotRef.current
    if (!snapshot) return
    autoSaveInFlightRef.current = true
    try {
      await callFunction('submit-exam', {
        action: 'save-progress',
        attempt_id: snapshot.attemptId,
        state: snapshot.state,
      })
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn('[autosave]', err)
      const now = Date.now()
      if (now - lastAutoSaveErrorAtRef.current > 30000) {
        lastAutoSaveErrorAtRef.current = now
        toast.error(
          locale === 'en'
            ? 'Auto-save failed. Please keep this page open and check your connection.'
            : 'Не удалось автоматически сохранить прогресс. Не закрывайте страницу и проверьте подключение.',
        )
      }
    } finally {
      autoSaveInFlightRef.current = false
      if (autoSavePendingRef.current) {
        autoSavePendingRef.current = false
        autoSaveFlushRef.current?.()
      }
    }
  }
  autoSaveFlushRef.current = flushAutoSave

  useEffect(() => {
    if (!autoSaveSnapshotRef.current) return undefined
    const timer = window.setTimeout(() => {
      autoSaveFlushRef.current?.()
    }, 300)
    return () => window.clearTimeout(timer)
  }, [attemptId, summary, fatalError, busy, index, queue, wrongCount, answers, xp, response, result])

  // Native browser confirmation for an accidental reload/close. The wording
  // is controlled by the browser; iOS/Safari may choose not to show it, which
  // is why the auto-save above is the reliable safety net.
  useEffect(() => {
    if (!attemptId || summary || fatalError) return undefined
    const onBeforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [attemptId, summary, fatalError])

  // Absolute exam deadline. A modal being open does not pause the
  // countdown; the timer is based on the server-provided started_at/deadline.
  useEffect(() => {
    if (module !== 'exam' || !examDeadline) return undefined
    const tick = () => {
      const remaining = examDeadline - Date.now()
      setTimeLeft(Math.max(0, Math.ceil(remaining / 1000)))
      if (remaining <= 0 && attemptId && !summary && !timeoutFiredRef.current) {
        timeoutFiredRef.current = true
        finishRef.current?.()
      }
    }
    tick()
    const interval = setInterval(tick, 500)
    return () => clearInterval(interval)
  }, [module, examDeadline, attemptId, summary])

  // Browser Back (including a second visit after resuming) must never quietly
  // leave a module. Keep a history guard entry and show the same save/exit
  // dialog that the in-runner ✕ button uses.
  useEffect(() => {
    if (summary || fatalError) return undefined
    const currentHref = window.location.href
    const armed = window.history.state?.__hskRunnerGuard === true
    if (!armed) {
      window.history.pushState(
        { ...(window.history.state || {}), __hskRunnerGuard: true },
        '',
        currentHref,
      )
    }
    const onPopState = () => {
      window.history.pushState(
        { ...(window.history.state || {}), __hskRunnerGuard: true },
        '',
        window.location.href,
      )
      setConfirmQuit(true)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [summary, fatalError])

  // The page header's back arrow must also open the save/exit dialog instead
  // of bypassing the runner. ModuleRunnerPage increments backRequest on click.
  useEffect(() => {
    if (backRequest === handledBackRequestRef.current) return
    handledBackRequestRef.current = backRequest
    if (summary || fatalError) {
      pendingHeaderBackRef.current = false
      onExit?.()
      return
    }
    if (!attemptId) {
      pendingHeaderBackRef.current = true
      return
    }
    setConfirmQuit(true)
  }, [backRequest, summary, fatalError, attemptId, onExit])

  useEffect(() => {
    if (pendingHeaderBackRef.current && attemptId && !summary && !fatalError) {
      pendingHeaderBackRef.current = false
      setConfirmQuit(true)
    }
  }, [attemptId, summary, fatalError])

  function primaryAction() {
    if (isStudyCard) {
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
      const ready = isStudyCard || result || isResponseComplete(current?.type, response)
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

  const canSubmit = isStudyCard || Boolean(result) || isResponseComplete(current.type, response)
  const progressValue = isStudyCard ? index : result ? index + 1 : index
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

  async function saveAndExit() {
    if (!attemptId || busy) return
    setBusy(true)
    try {
      await callFunction('submit-exam', {
        action: 'save-progress',
        attempt_id: attemptId,
        state: {
          v: 1,
          queue: queue.map((item) => ({ id: item.exercise.id, redo: Boolean(item.redo) })),
          index,
          wrongCount,
          answers,
          xp,
          response,
          result,
        },
      })
      setConfirmQuit(false)
      onExit?.()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function discardAndExit() {
    if (!attemptId || busy) return
    autoSaveBlockedRef.current = true
    autoSaveSnapshotRef.current = null
    if (isExam) timeoutFiredRef.current = true
    setBusy(true)
    try {
      await callFunction('submit-exam', { action: 'discard', attempt_id: attemptId })
      setConfirmQuit(false)
      onExit?.()
    } catch (err) {
      if (isExam) timeoutFiredRef.current = false
      autoSaveBlockedRef.current = false
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="runner">
      <div className="runner__top">
        <div className="runner__meta">
          <button
            type="button"
            className="runner__quit"
            aria-label={locale === 'en' ? 'Exit' : 'Выйти'}
            disabled={!attemptId}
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
          {isExam && timeLeft !== null ? (
            <span title={locale === 'en' ? 'Time left' : 'Оставшееся время'}>
              ⏱ {String(Math.floor(timeLeft / 60)).padStart(2, '0')}:
              {String(timeLeft % 60).padStart(2, '0')}
            </span>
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

        {current.media?.image ? (
          <img
            src={current.media.image}
            alt={localizedField(current.prompt?.image_alt ?? {}, locale) || current.prompt?.zh || ''}
            style={{
              display: 'block',
              width: '100%',
              maxWidth: 520,
              height: 'auto',
              marginBottom: 16,
              borderRadius: 12,
              border: '1px solid var(--c-line)',
            }}
          />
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
                ru={result ? 'Продолжить' : isStudyCard ? (isIntro ? 'Понятно' : 'Продолжить') : 'Проверить'}
                en={result ? 'Continue' : isStudyCard ? (isIntro ? 'Got it' : 'Continue') : 'Check'}
                zh={result ? '继续' : isStudyCard ? (isIntro ? '明白了' : '继续') : '检查'}
              />
            )}
          </button>
        </div>
      </div>

      <Modal
        open={confirmQuit}
        titleRu={isExam ? 'Выйти из текущего экзамена?' : 'Сохранить текущий прогресс?'}
        titleEn={isExam ? 'Leave the current exam?' : 'Save your progress?'}
        titleZh={isExam ? '是否退出当前考试？' : '是否保存当前进度？'}
        onClose={() => {
          if (!busy) setConfirmQuit(false)
        }}
        footer={
          isExam ? (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={busy}
                onClick={() => setConfirmQuit(false)}
              >
                <BtnLabel ru="Нет, продолжить" en="No, continue" zh="否，继续考试" />
              </button>
              <button
                type="button"
                className="btn btn--danger btn--sm"
                disabled={busy}
                onClick={discardAndExit}
              >
                <BtnLabel ru="Да, выйти" en="Yes, exit" zh="是，退出考试" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                disabled={busy}
                onClick={discardAndExit}
              >
                <BtnLabel ru="Нет, не сохранять" en="No, do not save" zh="否，不保存" />
              </button>
              <button
                type="button"
                className="btn btn--sm"
                disabled={busy}
                onClick={saveAndExit}
              >
                <BtnLabel ru="Да, сохранить" en="Yes, save" zh="是，保存" />
              </button>
            </>
          )
        }
      >
        {isExam ? (
          <p className="small muted">
            <Bi
              ru="Если выйти сейчас, результат экзамена не сохранится. Пока окно открыто, таймер продолжает идти."
              en="If you leave now, this exam result will not be saved. The timer keeps running while this dialog is open."
              zh="现在退出不会保存本次考试成绩。弹窗期间计时不会暂停。"
            />
          </p>
        ) : (
          <p className="small muted">
            <Bi
              ru="Да — сохранить прогресс и продолжить с этого места. Нет — начать этот модуль заново при следующем входе."
              en="Yes — save your progress and continue from here next time. No — start this module over when you come back."
              zh="是：保存进度，下次从这里继续。否：下次进入时从头开始。"
            />
          </p>
        )}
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
