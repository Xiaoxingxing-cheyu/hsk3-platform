/** Teacher: device bindings per student + reset. */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { StudentSelect } from '../../components/dashboard/StudentSelect.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useToast } from '../../components/common/Toast.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listStudentDevices, listStudents, resetStudentDevices } from '../../services/supabase/teacher.js'
import { formatDate } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function DevicesPage() {
  const toast = useToast()
  const locale = useLocale()
  const [params, setParams] = useSearchParams()
  const [busy, setBusy] = useState(false)

  const studentsQuery = useAsync(() => listStudents(), [])
  const students = studentsQuery.data || []
  // Default to the first student so the device list is visible immediately.
  const requestedStudentId = params.get('student') || ''
  const studentId = students.some((student) => student.id === requestedStudentId)
    ? requestedStudentId
    : students[0]?.id || ''

  const devicesQuery = useAsync(
    () => (studentId ? listStudentDevices(studentId) : Promise.resolve([])),
    [studentId],
  )

  if (studentsQuery.loading) return <LoadingScreen ru="Загружаем студентов…" zh="正在加载学生…" />
  if (studentsQuery.error)
    return <ErrorState message={studentsQuery.error.message} onRetry={studentsQuery.reload} />

  if (students.length === 0) return <EmptyState emoji="👥" ru="Нет студентов" zh="暂无学生" />

  const student = students.find((s) => s.id === studentId)
  const devices = devicesQuery.data || []
  const active = devices.filter((d) => d.is_active && !d.revoked_at)

  async function reset() {
    if (!student) return
    if (
      !window.confirm(
        locale === 'en'
          ? `Unbind all devices of student ${student.username}? / 确定重置该学生的全部设备吗？`
          : `Отвязать все устройства студента ${student.username}? / 确定重置该学生的全部设备吗？`,
      )
    ) {
      return
    }
    setBusy(true)
    try {
      const res = await resetStudentDevices(student.id)
      toast.success(
        locale === 'en'
          ? `Devices reset: ${res.revoked ?? 0} / 已重置`
          : `Сброшено устройств: ${res.revoked ?? 0} / 已重置`,
      )
      await devicesQuery.reload()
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
          <Bi ru="Управление устройствами" zh="设备管理" />
        </h1>
        <p>
          <Bi
            ru="Каждый студент может иметь не более 2 устройств. Сброс освобождает все слоты."
            zh="每名学生最多绑定 2 台设备，重置会释放全部名额。"
          />
        </p>
      </div>

      <StudentSelect
        students={students}
        value={studentId}
        onChange={(id) => setParams({ student: id })}
        loading={false}
      />

      <div className="card" style={{ maxWidth: 720 }}>
        <div className="row row--between" style={{ marginBottom: 12 }}>
          <div>
            <strong>{student?.display_name || student?.username}</strong>
            <div className="xs muted mono">{student?.username}</div>
          </div>
          <span className="badge">
            {active.length} / 2 <Bi ru="активных" zh="台已绑定" inline />
          </span>
        </div>

        {devicesQuery.loading ? (
          <LoadingScreen ru="Загружаем устройства…" zh="正在加载设备…" />
        ) : devices.length === 0 ? (
          <p className="small muted">
            <Bi ru="Устройства ещё не привязаны." zh="尚未绑定设备。" />
          </p>
        ) : (
          <div className="stack stack--sm">
            {devices.map((d) => {
              const isActive = d.is_active && !d.revoked_at
              return (
                <div key={d.id} className="review-row">
                  <span className={`review-row__idx ${isActive ? 'review-row--ok' : ''}`}>
                    {isActive ? '✓' : '✕'}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 700 }}>
                      <Bi ru={d.label || 'Устройство'} zh="设备" inline />
                    </span>
                    <span className="xs muted" style={{ display: 'block' }}>
                      <Bi ru="первый вход" zh="首次登录" inline />: {formatDate(d.first_seen_at)} ·{' '}
                      <Bi ru="последний" zh="最近" inline />: {formatDate(d.last_seen_at)}
                    </span>
                    <span className="xs muted mono" style={{ display: 'block', opacity: 0.6 }}>
                      {d.device_id.slice(0, 16)}…
                    </span>
                  </span>
                  <span className={`badge ${isActive ? '' : 'badge--muted'}`}>
                    {isActive ? <Bi ru="активно" zh="已绑定" inline /> : <Bi ru="отозвано" zh="已解绑" inline />}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        <div className="row" style={{ marginTop: 16 }}>
          <button type="button" className="btn btn--warn" onClick={reset} disabled={busy || devices.length === 0}>
            {busy ? <span className="spinner" /> : <BtnLabel ru="Сбросить все устройства" zh="重置全部设备" />}
          </button>
        </div>

        <p className="xs muted" style={{ marginTop: 12 }}>
          <Bi
            ru="После сброса студент сможет войти с двух новых устройств. Текущие сессии теряют доступ к данным немедленно."
            zh="重置后学生可用两台新设备登录，原有会话将立即失去数据访问权限。"
          />
        </p>
      </div>
    </div>
  )
}
