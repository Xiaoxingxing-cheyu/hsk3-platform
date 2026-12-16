/** Student dashboard: streak, XP, continue-learning card and assigned courses. */
import { Link } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider.jsx'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen, ProgressBar, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getMySummary, listMyProgress } from '../../services/supabase/progress.js'
import { listMyCourses } from '../../services/supabase/courses.js'
import { formatPercent, pluralRu, pluralEn } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function StudentHome() {
  const { profile } = useAuth()
  const locale = useLocale()
  const { data, loading, error, reload } = useAsync(async () => {
    const [summary, courses, progress] = await Promise.all([
      getMySummary(),
      listMyCourses(),
      listMyProgress(),
    ])
    return { summary, courses, progress }
  }, [])

  if (loading) return <LoadingScreen ru="Загружаем ваш прогресс…" zh="正在加载学习进度…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { summary, courses, progress } = data
  const rawName = profile?.display_name || profile?.username || ''
  // English track: do not show a Cyrillic display name in the greeting.
  const name =
    locale === 'en' && /[А-Яа-яЁё]/.test(rawName) ? profile?.username || rawName : rawName

  // Progress per course: completed modules / (lessons * 3 core modules)
  const byLesson = progress.reduce((acc, p) => {
    acc[p.lesson_id] = acc[p.lesson_id] || {}
    acc[p.lesson_id][p.module] = p
    return acc
  }, {})

  const courseCards = courses.map((c) => {
    const lessonIds = (c.lessons || []).map((l) => l.id)
    const totalModules = lessonIds.length * 3
    const done = lessonIds.reduce((sum, id) => {
      const m = byLesson[id] || {}
      return (
        sum +
        ['preview', 'video', 'review'].filter((mod) => m[mod]?.status === 'completed').length
      )
    }, 0)
    return { ...c, done, totalModules, pct: totalModules ? (done / totalModules) * 100 : 0 }
  })

  // "Continue" target: first lesson whose preview is not finished yet.
  let next = null
  for (const course of courseCards) {
    for (const lesson of course.lessons || []) {
      const st = byLesson[lesson.id] || {}
      if (st.preview?.status !== 'completed') {
        next = { course, lesson, module: 'preview' }
        break
      }
      if (st.review?.status !== 'completed') {
        next = { course, lesson, module: 'review' }
        break
      }
    }
    if (next) break
  }

  return (
    <div>
      <section className="hero">
        <div>
          <span className="hero__badge">
            <Bi ru="С возвращением" zh="欢迎回来" inline />
          </span>
          <h1 style={{ marginTop: 12 }}>
            <Bi ru={`Привет, ${name}!`} en={`Hi, ${name}!`} zh={`你好，${name}！`} />
          </h1>
          <p>
            <Bi
              ru="Продолжайте учиться каждый день — маленькие шаги дают большой результат."
              zh="每天坚持学习，小步积累也能带来大进步。"
            />
          </p>
          <div className="hero__badges">
            <span className="hero__badge">⚡ {summary.xp} XP</span>
            <span className="hero__badge">
              🔥 <Bi ru={`серия ${summary.streak} дн.`} en={`streak ${summary.streak} days`} zh={`连续 ${summary.streak} 天`} inline />
            </span>
            <span className="hero__badge">
              🎯 <Bi ru={`средний балл ${formatPercent(summary.averageScore)}`} en={`average ${formatPercent(summary.averageScore)}`} zh={`平均 ${formatPercent(summary.averageScore)}`} inline />
            </span>
          </div>
        </div>
        {next ? (
          <Link
            className="btn btn--warn btn--lg"
            to={
              next.module === 'preview'
                ? `/student/lessons/${next.lesson.id}/preview`
                : `/student/lessons/${next.lesson.id}/review`
            }
          >
            <BtnLabel
              ru={next.module === 'preview' ? 'Продолжить обучение' : 'Перейти к повторению'}
              en={next.module === 'preview' ? 'Continue learning' : 'Go to review'}
              zh={next.module === 'preview' ? '继续学习' : '进入复习'}
            />
          </Link>
        ) : null}
      </section>

      <div className="grid grid--3" style={{ marginBottom: 24 }}>
        <Stat value={summary.previewCompleted} ru="Модулей пройдено" zh="预习完成" />
        <Stat value={summary.reviewCompleted} ru="Повторений пройдено" zh="复习完成" />
        <Stat value={formatPercent(summary.averageScore)} ru="Средний балл" zh="平均成绩" />
      </div>

      <div className="section-head">
        <h2>
          <Bi ru="Мои курсы" zh="我的课程" />
        </h2>
        <Link to="/student/courses" className="small">
          <Bi ru="Все курсы" zh="查看全部" inline /> →
        </Link>
      </div>

      {courseCards.length === 0 ? (
        <EmptyState emoji="📚" ru="Пока нет назначенных курсов" zh="暂无分配课程">
          <p className="small muted" style={{ maxWidth: 380 }}>
            <Bi
              ru="Преподаватель ещё не назначил вам курс. Напишите ему — доступ появится сразу после назначения."
              zh="教师尚未为你分配课程，请联系教师，分配后即可开始学习。"
            />
          </p>
        </EmptyState>
      ) : (
        <div className="grid grid--2">
          {courseCards.slice(0, 4).map((c) => (
            <Link key={c.id} className="card card--interactive" to={`/student/courses/${c.id}`}>
              <div className="row row--between" style={{ marginBottom: 8 }}>
                <span className="badge">HSK {c.level}</span>
                <span className="xs muted">
                  {c.lesson_count} <Bi ru={pluralRu(c.lesson_count, 'урок', 'урока', 'уроков')} en={pluralEn(c.lesson_count, 'lesson')} zh="课" inline />
                </span>
              </div>
              <div className="card__title">
                <Bi ru={c.title_ru} en={c.title_en} zh={c.title_zh} />
              </div>
              {c.subtitle_ru || c.subtitle_en ? <p className="card__muted">{locale === 'en' ? (c.subtitle_en ?? c.subtitle_ru) : c.subtitle_ru}</p> : null}
              <div style={{ marginTop: 16 }}>
                <ProgressBar value={c.pct} max={100} thin />
                <div className="xs muted" style={{ marginTop: 6 }}>
                  {Math.round(c.pct)}% · {c.done}/{c.totalModules} <Bi ru="модулей" zh="模块" inline />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {summary.recentAttempts.length > 0 ? (
        <section style={{ marginTop: 32 }}>
          <div className="section-head">
            <h2>
              <Bi ru="Последние результаты" zh="最近成绩" />
            </h2>
            <Link to="/student/grades" className="small">
              <Bi ru="Все результаты" zh="全部成绩" inline /> →
            </Link>
          </div>
          <div className="stack stack--sm">
            {summary.recentAttempts.map((a) => (
              <div key={`${a.module}-${a.completed_at}`} className="review-row">
                <span className="review-row__idx">
                  {a.module === 'review' ? 'R' : a.module === 'exam' ? 'E' : 'P'}
                </span>
                <span style={{ flex: 1 }}>
                  <Bi
                    ru={a.module === 'review' ? 'Повторение' : a.module === 'exam' ? 'Итоговый тест' : 'Практика'}
                    en={a.module === 'review' ? 'Review' : a.module === 'exam' ? 'Lesson test' : 'Practice'}
                    zh={a.module === 'review' ? '课后复习' : a.module === 'exam' ? '综合测试' : '练习'}
                    inline
                  />
                </span>
                <span className={`badge ${Number(a.score_pct) >= 80 ? '' : 'badge--amber'}`}>
                  {formatPercent(a.score_pct)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  )
}
