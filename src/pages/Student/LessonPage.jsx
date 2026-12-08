/** Lesson entry point: the three modules (preview / video / review + exam). */
import { Link, useParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getLesson, listExercises } from '../../services/supabase/courses.js'
import { listMyProgress } from '../../services/supabase/progress.js'
import { formatPercent, MODULE_LABELS } from '../../lib/format.js'

const MODULES = [
  {
    key: 'preview',
    icon: '🧩',
    tone: '',
    to: (id) => `/student/lessons/${id}/preview`,
    ru: 'Предварительное изучение',
    zh: '课前预习',
    descRu: '14 коротких заданий: иероглиф, пиньинь, тон, слова, фразы и грамматика.',
    descZh: '14 个短任务：汉字、拼音、声调、词汇、例句与语法。',
  },
  {
    key: 'video',
    icon: '🎬',
    tone: 'module-card__icon--blue',
    to: (id) => `/student/lessons/${id}/video`,
    ru: 'Видеоурок',
    zh: '课程视频',
    descRu: 'Место для записи преподавателя. Модуль будет подключён позже.',
    descZh: '教师录制的视频区域，后续开放。',
  },
  {
    key: 'review',
    icon: '🎯',
    tone: 'module-card__icon--purple',
    to: (id) => `/student/lessons/${id}/review`,
    ru: 'Повторение',
    zh: '课后复习',
    descRu: 'Полный набор упражнений с оценкой и сохранением результата.',
    descZh: '完整题型练习，自动评分并保存成绩。',
  },
]

export function LessonPage() {
  const { lessonId } = useParams()
  const { data, loading, error, reload } = useAsync(async () => {
    const lesson = await getLesson(lessonId)
    if (!lesson) return { lesson: null, progress: [], counts: {} }
    const [progress, preview, review, exam] = await Promise.all([
      listMyProgress(),
      listExercises(lessonId, 'preview'),
      listExercises(lessonId, 'review'),
      listExercises(lessonId, 'exam'),
    ])
    return {
      lesson,
      progress: progress.filter((p) => p.lesson_id === lessonId),
      counts: { preview: preview.length, review: review.length, exam: exam.length },
    }
  }, [lessonId])

  if (loading) return <LoadingScreen ru="Загружаем урок…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { lesson, progress, counts } = data
  if (!lesson) {
    return (
      <EmptyState emoji="🔒" ru="Урок недоступен" zh="无法访问该课程">
        <p className="small muted">
          <Bi ru="Возможно, курс не назначен или урок скрыт." zh="课程可能未分配或内容未发布。" />
        </p>
      </EmptyState>
    )
  }

  const byModule = progress.reduce((acc, p) => {
    acc[p.module] = p
    return acc
  }, {})

  return (
    <div>
      <Link to={`/student/courses/${lesson.course_id}`} className="small">
        ← <Bi ru="К курсу" zh="返回课程" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <span className="badge">
          <Bi ru={`Урок ${lesson.ordinal}`} zh={`第 ${lesson.ordinal} 课`} inline />
        </span>
        <h1 style={{ marginTop: 8 }}>
          <Bi ru={lesson.title_ru} zh={lesson.title_zh} />
        </h1>
        {lesson.focus_hanzi ? (
          <p className="hanzi" style={{ fontSize: '1.6rem', color: 'var(--c-primary-dark)' }}>
            {lesson.focus_hanzi}
          </p>
        ) : null}
        {lesson.summary_ru || lesson.summary_zh ? (
          <p>
            {lesson.summary_ru}
            {lesson.summary_zh ? (
              <>
                <br />
                <span className="bi__zh" lang="zh">
                  {lesson.summary_zh}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="module-grid">
        {MODULES.map((m) => {
          const st = byModule[m.key]
          const done = st?.status === 'completed'
          const pct = st?.completion_pct ?? 0
          const count = counts[m.key]
          const empty = m.key !== 'video' && count === 0
          return (
            <Link
              key={m.key}
              to={m.to(lesson.id)}
              className={`module-card ${empty ? 'is-locked' : ''}`}
              aria-disabled={empty}
            >
              <span className={`module-card__icon ${m.tone}`} aria-hidden="true">
                {m.icon}
              </span>
              <div>
                <div style={{ fontWeight: 800 }}>
                  <Bi ru={m.ru} zh={m.zh} />
                </div>
                <p className="xs muted" style={{ marginTop: 4 }}>
                  {m.descRu}
                </p>
                <p className="xs muted" lang="zh">
                  {m.descZh}
                </p>
              </div>
              <div className="module-card__status">
                <span>
                  {empty ? (
                    <Bi ru="Нет заданий" zh="暂无练习" inline />
                  ) : done ? (
                    <Bi ru="Завершено" zh="已完成" inline />
                  ) : st ? (
                    <Bi ru="Продолжить" zh="继续" inline />
                  ) : (
                    <Bi ru="Начать" zh="开始" inline />
                  )}
                </span>
                <span>
                  {m.key === 'video'
                    ? '—'
                    : done
                      ? formatPercent(st?.best_score ?? pct)
                      : `${pct}%`}
                </span>
              </div>
            </Link>
          )
        })}
      </div>

      <div className="card" style={{ marginTop: 24 }}>
        <div className="row row--between">
          <div>
            <strong>
              <Bi ru="Итоговый тест по уроку" zh="本课综合测试" />
            </strong>
            <p className="xs muted" style={{ marginTop: 4 }}>
              <Bi
                ru={`Комплексная проверка: ${counts.exam} заданий, оценка сохраняется для преподавателя.`}
                zh={`综合检测：${counts.exam} 题，成绩将保存供教师查看。`}
              />
            </p>
          </div>
          <Link
            className={`btn btn--secondary btn--sm ${counts.exam === 0 ? 'is-disabled' : ''}`}
            to={`/student/lessons/${lesson.id}/exam`}
            aria-disabled={counts.exam === 0}
          >
            <span className="btn__inner">
              <span>Начать тест</span>
              <span className="bi__zh" lang="zh">
                开始测试
              </span>
            </span>
          </Link>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="section-head" style={{ marginBottom: 8 }}>
          <h2 style={{ fontSize: 'var(--fs-lg)' }}>
            <Bi ru="Статус модулей" zh="模块状态" />
          </h2>
        </div>
        <div className="stack stack--sm">
          {['preview', 'video', 'review', 'exam'].map((m) => {
            const st = byModule[m]
            return (
              <div key={m} className="review-row">
                <span className={`review-row__idx ${st?.status === 'completed' ? 'review-row--ok' : ''}`}>
                  {st?.status === 'completed' ? '✓' : '·'}
                </span>
                <span style={{ flex: 1 }}>
                  <Bi ru={MODULE_LABELS[m].ru} zh={MODULE_LABELS[m].zh} inline />
                </span>
                <span className="small muted">
                  {st ? `${st.completion_pct}%` : <Bi ru="не начато" zh="未开始" inline />}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
