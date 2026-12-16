/** Teacher dashboard: cohort size, activity and shortcuts. */
import { Link } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider.jsx'
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listAllCourses, listStudents } from '../../services/supabase/teacher.js'
import { formatDateShort, formatPercent } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function TeacherHome() {
  const { profile } = useAuth()
  const locale = useLocale()
  const { data, loading, error, reload } = useAsync(async () => {
    const [students, courses] = await Promise.all([listStudents(), listAllCourses()])
    return { students, courses }
  }, [])

  if (loading) return <LoadingScreen ru="Загружаем кабинет…" zh="正在加载教师后台…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { students, courses } = data
  const scored = students.filter((s) => s.average_score !== null)
  const avg =
    scored.length > 0 ? scored.reduce((sum, s) => sum + s.average_score, 0) / scored.length : null
  const active = students.filter((s) => s.attempt_count > 0).length
  // On the English track fall back to the Latin username when the display name
  // is written in Cyrillic (e.g. the default "Преподаватель" of the demo teacher).
  const displayName = profile?.display_name || profile?.username || ''
  const greetingName =
    locale === 'en' && /[А-Яа-яЁё]/.test(displayName) ? profile?.username || displayName : displayName

  return (
    <div>
      <section className="hero">
        <div>
          <span className="hero__badge">
            <Bi ru="Кабинет преподавателя" zh="教师工作台" inline />
          </span>
          <h1 style={{ marginTop: 12 }}>
            <Bi ru={`Здравствуйте, ${greetingName}!`}
            en={`Hello, ${greetingName}!`} zh={`您好，${greetingName}！`} />
          </h1>
          <p>
            <Bi
              ru="Создавайте аккаунты студентов, назначайте курсы и следите за прогрессом каждого ученика."
              zh="创建学生账号、分配课程，并跟踪每位学生的学习进度。"
            />
          </p>
          <div className="hero__badges">
            <span className="hero__badge">
              👥 {students.length} <Bi ru="студентов" zh="名学生" inline />
            </span>
            <span className="hero__badge">
              📚 {courses.length} <Bi ru="курсов" zh="门课程" inline />
            </span>
            <span className="hero__badge">
              🎯 {avg === null ? '—' : formatPercent(avg)}
            </span>
          </div>
        </div>
        <Link className="btn btn--warn btn--lg" to="/teacher/students/new">
          <span className="btn__inner">
            <Bi ru="Создать студента" zh="创建学生账号" />
          </span>
        </Link>
      </section>

      <div className="grid grid--3" style={{ marginBottom: 24 }}>
        <Stat value={students.length} ru="Всего студентов" zh="学生总数" />
        <Stat value={active} ru="Активных учеников" zh="有学习记录" />
        <Stat value={avg === null ? '—' : formatPercent(avg)} ru="Средний балл" zh="平均成绩" />
      </div>

      <div className="section-head">
        <h2>
          <Bi ru="Студенты" zh="学生" />
        </h2>
        <Link to="/teacher/students" className="small">
          <Bi ru="Управление" zh="管理" inline /> →
        </Link>
      </div>

      {students.length === 0 ? (
        <EmptyState emoji="👥" ru="Студентов пока нет" zh="暂无学生">
          <p className="small muted" style={{ maxWidth: 380 }}>
            <Bi
              ru="Создайте аккаунт студента: задайте логин и начальный пароль, затем назначьте курс."
              zh="创建学生账号：设置用户名与初始密码，然后分配课程。"
            />
          </p>
          <Link className="btn btn--sm" to="/teacher/students/new">
            <span className="btn__inner">
              <Bi ru="Создать студента" zh="创建学生" />
            </span>
          </Link>
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>
                  <Bi ru="Студент" zh="学生" inline />
                </th>
                <th>
                  <Bi ru="Логин" zh="用户名" inline />
                </th>
                <th>
                  <Bi ru="Балл" zh="成绩" inline />
                </th>
                <th>
                  <Bi ru="Попыток" zh="练习" inline />
                </th>
                <th>
                  <Bi ru="Активность" zh="最近" inline />
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {students.slice(0, 8).map((s) => (
                <tr key={s.id}>
                  <td style={{ fontWeight: 700 }}>{s.display_name || '—'}</td>
                  <td className="mono">{s.username}</td>
                  <td>{s.average_score === null ? '—' : formatPercent(s.average_score)}</td>
                  <td>{s.attempt_count}</td>
                  <td className="small nowrap">
                    {s.last_attempt_at ? formatDateShort(s.last_attempt_at) : '—'}
                  </td>
                  <td>
                    <div className="row-actions">
                      <Link className="btn btn--quiet btn--sm" to={`/teacher/progress?student=${s.id}`}>
                        <span className="btn__inner">
                          <Bi ru="Прогресс" zh="进度" />
                        </span>
                      </Link>
                      <Link className="btn btn--quiet btn--sm" to={`/teacher/assignments?student=${s.id}`}>
                        <span className="btn__inner">
                          <Bi ru="Курсы" zh="分配" />
                        </span>
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
