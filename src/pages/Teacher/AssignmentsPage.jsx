/** Teacher: assign courses to a student. */
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { StudentSelect } from '../../components/dashboard/StudentSelect.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useToast } from '../../components/common/Toast.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listAllCourses, listAssignments, listStudents, setStudentCourses } from '../../services/supabase/teacher.js'
import { pluralRu , pluralEn} from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function AssignmentsPage() {
  const toast = useToast()
  const locale = useLocale()
  const [params, setParams] = useSearchParams()

  const { data, loading, error, reload } = useAsync(async () => {
    const [students, courses, assignments] = await Promise.all([
      listStudents(),
      listAllCourses(),
      listAssignments(),
    ])
    const visibleIds = new Set(students.map((student) => student.id))
    return {
      students,
      courses,
      assignments: assignments.filter((assignment) => visibleIds.has(assignment.student_id)),
    }
  }, [])

  const selected = params.get('student') || ''
  const studentId = selected || data?.students?.[0]?.id || ''
  const [checked, setChecked] = useState([])
  const [busy, setBusy] = useState(false)

  // Sync the checkbox list with the selected student's real assignments.
  useEffect(() => {
    if (!data) return
    const ids = data.assignments.filter((a) => a.student_id === studentId).map((a) => a.course_id)
    setChecked(ids)
  }, [data, studentId])

  if (loading) return <LoadingScreen ru="Загружаем данные…" zh="正在加载…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { students, courses } = data
  const student = students.find((s) => s.id === studentId)

  function toggle(id) {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function save() {
    if (!studentId) return
    setBusy(true)
    try {
      await setStudentCourses(studentId, checked)
      toast.success(locale === 'en' ? 'Courses updated / 课程已更新' : 'Курсы обновлены / 课程已更新')
      await reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Назначение курсов" zh="课程分配" />
        </h1>
        <p>
          <Bi
            ru="Студент видит только назначенные курсы. Снятие галочки сразу закрывает доступ."
            zh="学生只能看到已分配的课程，取消勾选会立即收回访问权限。"
          />
        </p>
      </div>

      {students.length === 0 ? (
        <EmptyState emoji="👥" ru="Сначала создайте студента" zh="请先创建学生" />
      ) : (
        <>
          <StudentSelect
            students={students}
            value={studentId}
            onChange={(id) => setParams({ student: id })}
            loading={false}
          />

          {student ? (
            <div className="card" style={{ maxWidth: 680 }}>
              <div className="row row--between" style={{ marginBottom: 12 }}>
                <div>
                  <strong>{student.display_name || student.username}</strong>
                  <div className="xs muted mono">{student.username}</div>
                </div>
                <span className="badge badge--muted">{checked.length} <Bi ru="курсов" zh="门" inline /></span>
              </div>

              <div className="stack stack--sm">
                {courses.map((c) => (
                  <label key={c.id} className="checkbox-row">
                    <input type="checkbox" checked={checked.includes(c.id)} onChange={() => toggle(c.id)} />
                    <span>
                      <strong>
                        HSK {c.level} · {locale === 'en' ? (c.title_en ?? c.title_ru) : c.title_ru}
                      </strong>
                      <span className="bi__zh" lang="zh">
                        {c.title_zh}
                      </span>
                      <span className="xs muted" style={{ display: 'block' }}>
                        {c.lesson_count} <Bi ru={pluralRu(c.lesson_count, 'урок', 'урока', 'уроков')} en={pluralEn(c.lesson_count, 'lesson')} zh="课" inline />
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="row" style={{ marginTop: 16 }}>
                <button type="button" className="btn" onClick={save} disabled={busy || !studentId}>
                  {busy ? <span className="spinner" /> : <BtnLabel ru="Сохранить назначения" zh="保存分配" />}
                </button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
