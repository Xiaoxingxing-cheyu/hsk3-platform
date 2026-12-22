/** Teacher: per-student progress across lessons and modules. */
import { useSearchParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { StudentSelect } from '../../components/dashboard/StudentSelect.jsx'
import { EmptyState, ErrorState, LoadingScreen, ProgressBar, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listStudentEvents, listStudentProgress, listStudents } from '../../services/supabase/teacher.js'
import { formatDate, formatPercent, MODULE_LABELS } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function ProgressPage() {
  const [params, setParams] = useSearchParams()
  const locale = useLocale()

  const studentsQuery = useAsync(() => listStudents(), [])
  const students = studentsQuery.data || []
  // Default to the first student so the page is useful without extra clicks.
  const requestedStudentId = params.get('student') || ''
  const studentId = students.some((student) => student.id === requestedStudentId)
    ? requestedStudentId
    : students[0]?.id || ''
  const student = students.find((s) => s.id === studentId)

  const detail = useAsync(async () => {
    if (!studentId) return null
    const [progress, events] = await Promise.all([
      listStudentProgress(studentId),
      listStudentEvents(studentId),
    ])
    return { progress, events }
  }, [studentId])

  if (studentsQuery.loading) return <LoadingScreen ru="Загружаем студентов…" zh="正在加载学生…" />
  if (studentsQuery.error)
    return <ErrorState message={studentsQuery.error.message} onRetry={studentsQuery.reload} />

  if (students.length === 0) {
    return (
      <EmptyState emoji="👥" ru="Нет студентов" zh="暂无学生">
        <p className="small muted">
          <Bi ru="Создайте студента, чтобы отслеживать прогресс." zh="创建学生后可查看学习进度。" />
        </p>
      </EmptyState>
    )
  }

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Прогресс студента" zh="学生学习进度" />
        </h1>
        <p>
          <Bi
            ru="Статус модулей и последние учебные события. Данные обновляются автоматически."
            zh="模块状态与最近学习事件，数据自动更新。"
          />
        </p>
      </div>

      <StudentSelect
        students={students}
        value={studentId}
        onChange={(id) => setParams({ student: id })}
        loading={false}
      />

      {detail.loading ? (
        <LoadingScreen ru="Загружаем прогресс…" zh="正在加载进度…" />
      ) : detail.error ? (
        <ErrorState message={detail.error.message} onRetry={detail.reload} />
      ) : !detail.data || detail.data.progress.length === 0 ? (
        <EmptyState emoji="🌱" ru="Студент ещё не начал обучение" zh="该学生尚未开始学习" />
      ) : (
        <>
          <div className="grid grid--3" style={{ marginBottom: 20 }}>
            <Stat
              value={detail.data.progress.filter((p) => p.status === 'completed').length}
              ru="Модулей завершено"
              zh="完成模块"
            />
            <Stat
              value={detail.data.progress.filter((p) => p.status === 'in_progress').length}
              ru="В процессе"
              zh="进行中"
            />
            <Stat value={student?.xp_total ?? 0} ru="XP всего" zh="总经验" />
          </div>

          <div className="table-wrap" style={{ marginBottom: 24 }}>
            <table className="table">
              <thead>
                <tr>
                  <th>
                    <Bi ru="Урок" zh="课程" inline />
                  </th>
                  <th>
                    <Bi ru="Модуль" zh="模块" inline />
                  </th>
                  <th>
                    <Bi ru="Статус" zh="状态" inline />
                  </th>
                  <th>
                    <Bi ru="Прогресс" zh="进度" inline />
                  </th>
                  <th>
                    <Bi ru="Балл" zh="得分" inline />
                  </th>
                  <th>
                    <Bi ru="Завершено" zh="完成时间" inline />
                  </th>
                </tr>
              </thead>
              <tbody>
                {detail.data.progress.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>
                        {locale === 'en' ? (p.lesson?.title_en ?? p.lesson?.title_ru) : p.lesson?.title_ru}
                      </div>
                      <div className="xs muted">
                        {locale === 'en'
                          ? (p.lesson?.course?.title_en ?? p.lesson?.course?.title_ru)
                          : p.lesson?.course?.title_ru}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge--muted">
                        {MODULE_LABELS[p.module]?.[locale] ?? p.module}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge ${
                          p.status === 'completed'
                            ? ''
                            : p.status === 'in_progress'
                              ? 'badge--amber'
                              : 'badge--muted'
                        }`}
                      >
                        {p.status === 'completed'
                          ? locale === 'en'
                            ? 'Completed'
                            : '已完成'
                          : p.status === 'in_progress'
                            ? locale === 'en'
                              ? 'In progress'
                              : '进行中'
                            : locale === 'en'
                              ? 'Not started'
                              : '未开始'}
                      </span>
                    </td>
                    <td style={{ minWidth: 120 }}>
                      <ProgressBar value={p.completion_pct} max={100} thin />
                      <span className="xs muted">{p.completion_pct}%</span>
                    </td>
                    <td>{p.best_score === null ? '—' : formatPercent(p.best_score)}</td>
                    <td className="small nowrap">{p.completed_at ? formatDate(p.completed_at) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {detail.data.events.length > 0 ? (
            <div className="card">
              <h3 style={{ fontSize: 'var(--fs-lg)', marginBottom: 12 }}>
                <Bi ru="Журнал событий" zh="学习事件日志" />
              </h3>
              <div className="stack stack--sm">
                {detail.data.events.slice(0, 12).map((ev) => (
                  <div key={ev.id} className="review-row">
                    <span className="review-row__idx">•</span>
                    <span style={{ flex: 1 }} className="small">
                      {ev.event_type}
                    </span>
                    <span className="xs muted">{formatDate(ev.created_at)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
