/**
 * Focused module runner shell (preview / review / exam).
 * Renders outside the main navigation shell so the learner stays focused.
 */
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { ExerciseRunner } from '../../components/lesson/ExerciseRunner.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getCourse, getLesson, listExercises } from '../../services/supabase/courses.js'
import { listMyProgress } from '../../services/supabase/progress.js'
import { useLocale } from '../../i18n/index.jsx'
import { MODULE_LABELS } from '../../lib/format.js'
import { isLessonLocked, LESSON_LOCK_MESSAGE } from '../../lib/lessonAccess.js'

export function ModuleRunnerPage({ module }) {
  const { lessonId } = useParams()
  const locale = useLocale()
  const navigate = useNavigate()
  const [runKey, setRunKey] = useState(0)
  const [backRequestCount, setBackRequestCount] = useState(0)

  const { data, loading, error, reload } = useAsync(async () => {
    const lesson = await getLesson(lessonId)
    if (!lesson) return { lesson: null, course: null, exercises: [], progress: {}, lessonLocked: true }
    const [course, progressRows, exercises] = await Promise.all([
      getCourse(lesson.course_id),
      listMyProgress(),
      listExercises(lessonId, module, lesson.course?.level),
    ])
    const lessonLocked = isLessonLocked(lesson, course?.lessons ?? [], progressRows)
    const progress = {}
    for (const row of progressRows) {
      if (row.lesson_id === lessonId) progress[row.module] = row
    }
    return { lesson, course, exercises, progress, lessonLocked }
  }, [lessonId, module])

  const backToLesson = () => navigate(`/student/lessons/${lessonId}`)
  const label = MODULE_LABELS[module] || MODULE_LABELS.preview

  // Deep-link guard: the same order as on the lesson page. Even if the
  // student types the URL by hand, a locked module does not open.
  const previewDone = data?.progress?.preview?.status === 'completed'
  const reviewRow = data?.progress?.review
  const reviewPassed =
    reviewRow?.status === 'completed' && Number(reviewRow?.best_score ?? 0) > 80
  const moduleLocked = module === 'review' ? !previewDone : module === 'exam' ? !reviewPassed : false
  const locked = Boolean(data?.lessonLocked) || moduleLocked
  const runnerActive = Boolean(
    !loading && !error && data?.lesson && !locked && data.exercises.length > 0,
  )
  const lockRu =
    module === 'review'
      ? 'Сначала завершите предварительное изучение'
      : 'Пожалуйста, поднимите балл за повторение выше 80!'
  const lockEn =
    module === 'review'
      ? 'Please complete the pre-study first'
      : 'Please raise your Review score above 80!'
  const lockZh =
    module === 'review' ? '请先完成课前预习' : '请将课后复习模块的分数提高到80分以上哦！'

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--c-paper)', display: 'flex', flexDirection: 'column' }}>
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 40,
          background: 'var(--c-card)',
          borderBottom: '1px solid var(--c-line)',
        }}
      >
        <div
          style={{
            maxWidth: 760,
            margin: '0 auto',
            padding: '10px 16px',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <button
            type="button"
            onClick={() => {
              if (runnerActive) setBackRequestCount((count) => count + 1)
              else backToLesson()
            }}
            aria-label="Назад / 返回"
            className="btn btn--ghost btn--sm"
            style={{ minHeight: 36, padding: '4px 12px' }}
          >
            ←
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 'var(--fs-sm)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {(locale === 'en' ? (data?.lesson?.title_en ?? data?.lesson?.title_ru) : data?.lesson?.title_ru) ||
                (locale === 'en' ? 'Lesson' : 'Урок')}
            </div>
            <div className="bi__zh" lang="zh">
              {data?.lesson?.title_zh || ''}
            </div>
          </div>
          <span className="badge">
            <Bi ru={label.ru} en={label.en} zh={label.zh} inline />
          </span>
        </div>
      </div>

      <div style={{ flex: 1, padding: '16px 16px 0', width: '100%', maxWidth: 760, margin: '0 auto' }}>
        {loading ? (
          <LoadingScreen ru="Готовим задания…" zh="正在准备练习…" />
        ) : error ? (
          <ErrorState message={error.message} onRetry={reload} />
        ) : !data.lesson ? (
          <EmptyState emoji="🔒" ru="Урок недоступен" zh="无法访问该课程">
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate('/student/courses')}>
              <BtnLabel ru="К моим курсам" zh="返回我的课程" />
            </button>
          </EmptyState>
        ) : data.lessonLocked ? (
          <EmptyState
            emoji="🔒"
            ru={LESSON_LOCK_MESSAGE.ru}
            en={LESSON_LOCK_MESSAGE.en}
            zh={LESSON_LOCK_MESSAGE.zh}
          >
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => navigate(`/student/courses/${data.lesson.course_id}`)}>
              <BtnLabel ru="К курсу" en="Back to course" zh="返回课程" />
            </button>
          </EmptyState>
        ) : data.exercises.length === 0 ? (
          <EmptyState emoji="🧩" ru="В этом модуле пока нет заданий" zh="此模块暂无练习">
            <button type="button" className="btn btn--ghost btn--sm" onClick={backToLesson}>
              <BtnLabel ru="К уроку" zh="返回课程" />
            </button>
          </EmptyState>
        ) : locked ? (
          <EmptyState emoji="🔒" ru={lockRu} en={lockEn} zh={lockZh}>
            <button type="button" className="btn btn--ghost btn--sm" onClick={backToLesson}>
              <BtnLabel ru="К уроку" zh="返回课程" />
            </button>
          </EmptyState>
        ) : (
          <ExerciseRunner
            key={runKey}
            lesson={data.lesson}
            module={module}
            exercises={data.exercises}
            backRequest={backRequestCount}
            onExit={backToLesson}
            onRepeat={() => setRunKey((k) => k + 1)}
            backTo={`/student/lessons/${lessonId}`}
          />
        )}
      </div>
    </div>
  )
}
