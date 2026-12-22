/** Teacher: scores and per-question answer detail. */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { Modal } from '../../components/common/Modal.jsx'
import { StudentSelect } from '../../components/dashboard/StudentSelect.jsx'
import { EmptyState, ErrorState, LoadingScreen, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import {
  getAttemptDetail,
  listStudentAttempts,
  listStudents,
} from '../../services/supabase/teacher.js'
import { describeCorrect, describeSubmitted } from '../../lib/answers.js'
import { formatDate, formatPercent, MODULE_LABELS } from '../../lib/format.js'
import { localizedField, useLocale } from '../../i18n/index.jsx'

export function TeacherGradesPage() {
  const [params, setParams] = useSearchParams()
  const locale = useLocale()
  const [detailId, setDetailId] = useState(null)

  const studentsQuery = useAsync(() => listStudents(), [])
  const students = studentsQuery.data || []
  // Default to the first student so results are visible immediately.
  const requestedStudentId = params.get('student') || ''
  const studentId = students.some((student) => student.id === requestedStudentId)
    ? requestedStudentId
    : students[0]?.id || ''

  const attemptsQuery = useAsync(
    () => (studentId ? listStudentAttempts(studentId) : Promise.resolve([])),
    [studentId],
  )

  const detailQuery = useAsync(
    () => (detailId ? getAttemptDetail(detailId) : Promise.resolve(null)),
    [detailId],
  )

  if (studentsQuery.loading) return <LoadingScreen ru="Загружаем студентов…" zh="正在加载学生…" />
  if (studentsQuery.error)
    return <ErrorState message={studentsQuery.error.message} onRetry={studentsQuery.reload} />

  if (students.length === 0) {
    return <EmptyState emoji="👥" ru="Нет студентов" zh="暂无学生" />
  }

  const attempts = (attemptsQuery.data || []).filter((a) => a.status === 'completed')
  const avg =
    attempts.length > 0
      ? attempts.reduce((s, a) => s + Number(a.score_pct || 0), 0) / attempts.length
      : null

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Оценки студентов" zh="学生成绩" />
        </h1>
        <p>
          <Bi
            ru="Результаты считает сервер; здесь можно открыть каждый ответ."
            zh="成绩由服务器计算，可查看每道题的作答记录。"
          />
        </p>
      </div>

      <StudentSelect
        students={students}
        value={studentId}
        onChange={(id) => {
          setParams({ student: id })
          setDetailId(null)
        }}
        loading={false}
      />

      {attemptsQuery.loading ? (
        <LoadingScreen ru="Загружаем оценки…" zh="正在加载成绩…" />
      ) : attemptsQuery.error ? (
        <ErrorState message={attemptsQuery.error.message} onRetry={attemptsQuery.reload} />
      ) : attempts.length === 0 ? (
        <EmptyState emoji="📊" ru="Пока нет завершённых попыток" zh="暂无完成的练习记录" />
      ) : (
        <>
          <div className="grid grid--3" style={{ marginBottom: 20 }}>
            <Stat value={attempts.length} ru="Попыток" zh="练习次数" />
            <Stat value={avg === null ? '—' : formatPercent(avg)} ru="Средний балл" zh="平均分" />
            <Stat
              value={formatPercent(Math.max(...attempts.map((a) => Number(a.score_pct || 0))))}
              ru="Лучший балл"
              zh="最高分"
            />
          </div>

          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>
                    <Bi ru="Дата" zh="日期" inline />
                  </th>
                  <th>
                    <Bi ru="Курс / урок" zh="课程" inline />
                  </th>
                  <th>
                    <Bi ru="Модуль" zh="模块" inline />
                  </th>
                  <th>
                    <Bi ru="Верно" zh="正确" inline />
                  </th>
                  <th>
                    <Bi ru="Балл" zh="得分" inline />
                  </th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {attempts.map((a) => (
                  <tr key={a.id}>
                    <td className="small nowrap">{formatDate(a.completed_at)}</td>
                    <td>
                      <div style={{ fontWeight: 700 }}>
                        {locale === 'en'
                          ? (a.lesson?.course?.title_en ?? a.lesson?.course?.title_ru)
                          : a.lesson?.course?.title_ru}
                      </div>
                      <div className="xs muted">
                        {locale === 'en' ? (a.lesson?.title_en ?? a.lesson?.title_ru) : a.lesson?.title_ru}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge--muted">
                        {MODULE_LABELS[a.module]?.[locale] ?? a.module}
                      </span>
                    </td>
                    <td className="nowrap">
                      {a.correct_count}/{a.total_questions}
                    </td>
                    <td>
                      <span className={`badge ${Number(a.score_pct) >= 80 ? '' : 'badge--amber'}`}>
                        {formatPercent(a.score_pct)}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="btn btn--quiet btn--sm"
                        onClick={() => setDetailId(a.id)}
                      >
                        <span className="btn__inner">
                          <Bi ru="Ответы" zh="明细" />
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal
        open={Boolean(detailId)}
        titleRu="Ответы студента"
        titleEn="Student answers"
        titleZh="答题记录"
        onClose={() => setDetailId(null)}
        footer={
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setDetailId(null)}>
            <span className="btn__inner">
              <Bi ru="Закрыть" zh="关闭" />
            </span>
          </button>
        }
      >
        {detailQuery.loading ? (
          <LoadingScreen ru="Загружаем ответы…" zh="正在加载…" />
        ) : detailQuery.error ? (
          <ErrorState message={detailQuery.error.message} />
        ) : detailQuery.data ? (
          <div>
            <div className="row row--between" style={{ marginBottom: 12 }}>
              <strong className="small">
                {locale === 'en'
                  ? (detailQuery.data.lesson?.title_en ?? detailQuery.data.lesson?.title_ru)
                  : detailQuery.data.lesson?.title_ru}{' '}
                · {MODULE_LABELS[detailQuery.data.module]?.[locale] ?? detailQuery.data.module}
              </strong>
              <span className="badge">{formatPercent(detailQuery.data.score_pct)}</span>
            </div>
            <div className="stack stack--sm">
              {(detailQuery.data.answers || []).map((a, i) => (
                <div key={a.id} className="card" style={{ padding: 12, boxShadow: 'none' }}>
                  <div className="row row--between">
                    <span className="small">
                      {i + 1}. {localizedField(a.exercise?.prompt, locale)}
                    </span>
                    <span className={a.is_correct ? 'badge' : 'badge badge--red'}>
                      {a.is_correct ? '✓' : '✗'}
                    </span>
                  </div>
                  <div className="xs muted" style={{ marginTop: 4 }}>
                    <Bi ru="Ответ" zh="作答" inline />: {describeSubmitted(a.exercise, a.submitted_answer)}
                  </div>
                  {!a.is_correct ? (
                    <div className="xs" style={{ marginTop: 2 }}>
                      <Bi ru="Верно" zh="正确" inline />:{' '}
                      {describeCorrect(a.exercise, a.feedback?.correct_answer) || '—'}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
