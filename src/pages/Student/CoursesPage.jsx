/** Full list of courses assigned to the student. */
import { Link } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen, ProgressBar } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listMyCourses } from '../../services/supabase/courses.js'
import { listMyProgress } from '../../services/supabase/progress.js'
import { formatDateShort, pluralRu, pluralEn } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function CoursesPage() {
  const locale = useLocale()
  const { data, loading, error, reload } = useAsync(async () => {
    const [courses, progress] = await Promise.all([listMyCourses(), listMyProgress()])
    return { courses, progress }
  }, [])

  if (loading) return <LoadingScreen ru="Загружаем курсы…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { courses, progress } = data
  const doneByLesson = progress.reduce((acc, p) => {
    if (p.status === 'completed') acc[p.lesson_id] = (acc[p.lesson_id] || 0) + 1
    return acc
  }, {})

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Мои курсы" zh="我的课程" />
        </h1>
        <p>
          <Bi
            ru="Доступны только курсы, назначенные преподавателем."
            zh="仅显示教师已分配的课程。"
          />
        </p>
      </div>

      {courses.length === 0 ? (
        <EmptyState emoji="📚" ru="Нет назначенных курсов" zh="暂无课程" />
      ) : (
        <div className="grid grid--2">
          {courses.map((c) => {
            const lessonIds = (c.lessons || []).map((l) => l.id)
            const totalModules = lessonIds.length * 3
            const done = lessonIds.reduce((sum, id) => sum + (doneByLesson[id] || 0), 0)
            const pct = totalModules ? Math.min(100, (done / totalModules) * 100) : 0
            return (
              <Link key={c.id} className="card card--interactive" to={`/student/courses/${c.id}`}>
                <div className="row row--between" style={{ marginBottom: 8 }}>
                  <span className="badge">
                    <Bi ru={`HSK ${c.level}`} zh={`HSK ${c.level}级`} inline />
                  </span>
                  <span className="xs muted">
                    <Bi ru={`назначен ${formatDateShort(c.assigned_at)}`}
                      en={`assigned ${formatDateShort(c.assigned_at)}`} zh={`分配于 ${formatDateShort(c.assigned_at)}`} inline />
                  </span>
                </div>
                <div className="card__title">
                  <Bi ru={c.title_ru} en={c.title_en} zh={c.title_zh} />
                </div>
                {c.subtitle_ru || c.subtitle_en || c.subtitle_zh ? (
                  <p className="card__muted">
                    {locale === 'en' ? (c.subtitle_en ?? c.subtitle_ru) : c.subtitle_ru}
                    {c.subtitle_zh ? (
                      <>
                        <br />
                        <span className="bi__zh" lang="zh">
                          {c.subtitle_zh}
                        </span>
                      </>
                    ) : null}
                  </p>
                ) : null}
                <div className="row" style={{ marginTop: 12, gap: 6 }}>
                  <span className="badge badge--muted">
                    {c.lesson_count} <Bi ru={pluralRu(c.lesson_count, 'урок', 'урока', 'уроков')} en={pluralEn(c.lesson_count, 'lesson')} zh="课" inline />
                  </span>
                  {c.textbook ? <span className="badge badge--muted">{c.textbook}</span> : null}
                </div>
                <div style={{ marginTop: 16 }}>
                  <ProgressBar value={pct} max={100} thin />
                  <div className="xs muted" style={{ marginTop: 6 }}>
                    {Math.round(pct)}% · {done}/{totalModules}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
