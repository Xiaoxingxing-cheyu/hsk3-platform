/** Course detail: lesson list with per-module completion state. */
import { Link, useParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen, ProgressBar } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { useToast } from '../../components/common/Toast.jsx'
import { getCourse } from '../../services/supabase/courses.js'
import { listMyProgress } from '../../services/supabase/progress.js'
import { MODULE_LABELS, pluralRu, pluralEn } from '../../lib/format.js'
import { isLessonLocked, lessonLockMessage } from '../../lib/lessonAccess.js'
import { useLocale } from '../../i18n/index.jsx'

export function CourseDetailPage() {
  const { courseId } = useParams()
  const locale = useLocale()
  const toast = useToast()
  const { data, loading, error, reload } = useAsync(async () => {
    const [course, progress] = await Promise.all([getCourse(courseId), listMyProgress(courseId)])
    return { course, progress }
  }, [courseId])

  if (loading) return <LoadingScreen ru="Загружаем курс…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { course, progress } = data
  if (!course) {
    return (
      <EmptyState emoji="🔒" ru="Курс недоступен" zh="无法访问该课程">
        <p className="small muted">
          <Bi
            ru="Этот курс не назначен вам. Если это ошибка, обратитесь к преподавателю."
            zh="该课程未分配给你。如有疑问请联系教师。"
          />
        </p>
        <Link className="btn btn--ghost btn--sm" to="/student/courses">
          <span className="btn__inner">
            <Bi ru="К моим курсам" zh="返回我的课程" />
          </span>
        </Link>
      </EmptyState>
    )
  }

  const byLesson = progress.reduce((acc, p) => {
    acc[p.lesson_id] = acc[p.lesson_id] || {}
    acc[p.lesson_id][p.module] = p
    return acc
  }, {})

  const totalModules = course.lessons.length * 3
  const doneModules = course.lessons.reduce((sum, l) => {
    const m = byLesson[l.id] || {}
    return sum + ['preview', 'video', 'review'].filter((mod) => m[mod]?.status === 'completed').length
  }, 0)
  const pct = totalModules ? (doneModules / totalModules) * 100 : 0

  return (
    <div>
      <Link to="/student/courses" className="small">
        ← <Bi ru="Все курсы" zh="全部课程" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <span className="badge">
          <Bi ru={`HSK ${course.level}`} zh={`HSK ${course.level}级`} inline />
        </span>
        <h1 style={{ marginTop: 8 }}>
          <Bi ru={course.title_ru} en={course.title_en} zh={course.title_zh} />
        </h1>
        {course.subtitle_ru || course.subtitle_en || course.subtitle_zh ? (
          <p>
            {locale === 'en' ? (course.subtitle_en ?? course.subtitle_ru) : course.subtitle_ru}
            {course.subtitle_zh ? (
              <>
                <br />
                <span className="bi__zh" lang="zh">
                  {course.subtitle_zh}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="row row--between" style={{ marginBottom: 8 }}>
          <strong>
            <Bi ru="Общий прогресс курса" zh="课程总进度" />
          </strong>
          <span className="small muted">{Math.round(pct)}%</span>
        </div>
        <ProgressBar value={pct} max={100} />
        <div className="row" style={{ marginTop: 12, gap: 8 }}>
          <span className="badge badge--muted">
            {course.lessons.length} <Bi ru={pluralRu(course.lessons.length, 'урок', 'урока', 'уроков')} en={pluralEn(course.lessons.length, 'lesson')} zh="课" inline />
          </span>
          <span className="badge badge--muted">
            {doneModules}/{totalModules} <Bi ru="модулей" zh="模块" inline />
          </span>
          {course.textbook ? <span className="badge badge--muted">{course.textbook}</span> : null}
        </div>
      </div>

      <div className="section-head">
        <h2>
          <Bi ru="Уроки" zh="课程目录" />
        </h2>
      </div>

      {course.lessons.length === 0 ? (
        <EmptyState emoji="📄" ru="В курсе пока нет уроков" zh="课程暂无内容" />
      ) : (
        <div className="stack stack--sm">
          {course.lessons.map((lesson) => {
            const m = byLesson[lesson.id] || {}
            const locked = isLessonLocked(lesson, course.lessons, progress)
            const lockMsg = lessonLockMessage(locale)
            const content = (
              <>
                <span className="review-row__idx">{locked ? '🔒' : lesson.ordinal}</span>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 700 }}>{locale === 'en' ? (lesson.title_en ?? lesson.title_ru) : lesson.title_ru}</span>
                  <span className="bi__zh" lang="zh">
                    {lesson.title_zh}
                  </span>
                  {locked ? (
                    <span className="xs muted" style={{ display: 'block', marginTop: 4 }}>
                      {lockMsg}
                    </span>
                  ) : null}
                </span>
                {!locked ? (
                  <span className="row" style={{ gap: 4 }}>
                    {['preview', 'video', 'review'].map((mod) => {
                      const st = m[mod]?.status
                      const tone =
                        st === 'completed' ? '' : st === 'in_progress' ? 'badge--amber' : 'badge--muted'
                      return (
                        <span key={mod} className={`badge ${tone}`} title={MODULE_LABELS[mod].ru}>
                          {mod === 'preview' ? 'A' : mod === 'video' ? 'B' : 'C'}
                        </span>
                      )
                    })}
                  </span>
                ) : null}
                <span aria-hidden="true">{locked ? '🔒' : '›'}</span>
              </>
            )
            if (locked) {
              return (
                <button
                  key={lesson.id}
                  type="button"
                  className="review-row"
                  aria-disabled="true"
                  title={lockMsg}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    background: 'transparent',
                    color: 'inherit',
                    opacity: 0.55,
                    cursor: 'not-allowed',
                  }}
                  onClick={() => toast.show(lockMsg)}
                >
                  {content}
                </button>
              )
            }
            return (
              <Link key={lesson.id} to={`/student/lessons/${lesson.id}`} className="review-row">
                {content}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
