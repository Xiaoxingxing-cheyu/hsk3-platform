/** Teacher: manage student accounts (edit, reset password, reset devices). */
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bi, BtnLabel, FieldLabel } from '../../components/common/Bi.jsx'
import { Modal } from '../../components/common/Modal.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useToast } from '../../components/common/Toast.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { deleteStudent, listStudents, resetStudentDevices, updateStudent } from '../../services/supabase/teacher.js'
import { formatDate, formatPercent } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function StudentsPage() {
  const toast = useToast()
  const locale = useLocale()
  const { data: students, loading, error, reload } = useAsync(() => listStudents(), [])
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteConfirm, setDeleteConfirm] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleResetDevices(student) {
    if (
      !window.confirm(
        locale === 'en'
          ? `Reset all devices of student ${student.username}? / 确定重置该学生的全部设备绑定吗？`
          : `Сбросить все устройства студента ${student.username}? / 确定重置该学生的全部设备绑定吗？`,
      )
    ) {
      return
    }
    setBusy(true)
    try {
      const res = await resetStudentDevices(student.id)
      toast.success(
        locale === 'en'
          ? `Devices reset (${res.revoked ?? 0}) / 已重置设备`
          : `Устройства сброшены (${res.revoked ?? 0}) / 已重置设备`,
      )
      await reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit(e) {
    e.preventDefault()
    if (!editing) return
    setBusy(true)
    try {
      await updateStudent(editing.id, {
        displayName: editing.display_name,
        password: editing.password || undefined,
      })
      toast.success(locale === 'en' ? 'Saved / 已保存' : 'Сохранено / 已保存')
      setEditing(null)
      await reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  function closeDelete() {
    if (busy) return
    setDeleting(null)
    setDeleteConfirm('')
  }

  async function handleDelete(e) {
    e.preventDefault()
    if (!deleting || busy || deleteConfirm.trim() !== deleting.username) return
    setBusy(true)
    try {
      await deleteStudent(deleting.id, deleteConfirm.trim())
      toast.success(
        locale === 'en'
          ? `Student ${deleting.username} deleted / 已删除学生`
          : `Студент ${deleting.username} удалён / 已删除学生`,
      )
      setDeleting(null)
      setDeleteConfirm('')
      await reload()
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingScreen ru="Загружаем студентов…" zh="正在加载学生…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  return (
    <div>
      <div className="page-head">
        <div className="row row--between">
          <div>
            <h1>
              <Bi ru="Студенты" zh="学生管理" />
            </h1>
            <p>
              <Bi
                ru="Только ваши студенты. Пароли и устройства управляются здесь."
                zh="仅显示您名下的学生，可在此管理密码与设备。"
              />
            </p>
          </div>
          <Link className="btn" to="/teacher/students/new">
            <BtnLabel ru="Создать студента" zh="创建学生" />
          </Link>
        </div>
      </div>

      {students.length === 0 ? (
        <EmptyState emoji="👥" ru="Студентов пока нет" zh="暂无学生" />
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
                  <Bi ru="Попыток" zh="练习数" inline />
                </th>
                <th>
                  <Bi ru="Создан" zh="创建时间" inline />
                </th>
                <th>
                  <Bi ru="Действия" zh="操作" inline />
                </th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>
                      {s.display_name || '—'}{' '}
                      <span className={`badge ${s.locale === 'en' ? 'badge--blue' : 'badge--muted'}`}>
                        {s.locale === 'en' ? 'EN' : 'RU'}
                      </span>
                    </div>
                    <div className="xs muted">
                      XP {s.xp_total} · 🔥 {s.streak_days}
                    </div>
                  </td>
                  <td className="mono">{s.username}</td>
                  <td>{s.average_score === null ? '—' : formatPercent(s.average_score)}</td>
                  <td>{s.attempt_count}</td>
                  <td className="small nowrap">{formatDate(s.created_at)}</td>
                  <td>
                    <div className="row-actions">
                      <Link className="btn btn--quiet btn--sm" to={`/teacher/progress?student=${s.id}`}>
                        <span className="btn__inner">
                          <Bi ru="Прогресс" zh="进度" />
                        </span>
                      </Link>
                      <Link className="btn btn--quiet btn--sm" to={`/teacher/grades?student=${s.id}`}>
                        <span className="btn__inner">
                          <Bi ru="Оценки" zh="成绩" />
                        </span>
                      </Link>
                      <Link className="btn btn--quiet btn--sm" to={`/teacher/devices?student=${s.id}`}>
                        <span className="btn__inner">
                          <Bi ru="Устройства" zh="设备" />
                        </span>
                      </Link>
                      <button
                        type="button"
                        className="btn btn--quiet btn--sm"
                        onClick={() => setEditing({ ...s, password: '' })}
                      >
                        <span className="btn__inner">
                          <Bi ru="Изменить" zh="编辑" />
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--warn btn--sm"
                        disabled={busy}
                        onClick={() => handleResetDevices(s)}
                      >
                        <span className="btn__inner">
                          <Bi ru="Сброс устройств" zh="重置设备" />
                        </span>
                      </button>
                      <button
                        type="button"
                        className="btn btn--warn btn--sm"
                        disabled={busy}
                        onClick={() => {
                          setDeleteConfirm('')
                          setDeleting(s)
                        }}
                      >
                        <span className="btn__inner">
                          <Bi ru="Удалить" en="Delete" zh="删除" />
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        titleRu="Изменить студента"
        titleEn="Edit student"
        titleZh="编辑学生"
        onClose={() => setEditing(null)}
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditing(null)}>
              <BtnLabel ru="Отмена" zh="取消" />
            </button>
            <button type="submit" form="edit-student-form" className="btn btn--sm" disabled={busy}>
              <BtnLabel ru="Сохранить" zh="保存" />
            </button>
          </>
        }
      >
        {editing ? (
          <form id="edit-student-form" onSubmit={saveEdit}>
            <div className="field">
              <label className="field__label" htmlFor="edit-name">
                <FieldLabel ru="Отображаемое имя" zh="显示名称" />
              </label>
              <input
                id="edit-name"
                className="input"
                value={editing.display_name || ''}
                onChange={(e) => setEditing({ ...editing, display_name: e.target.value })}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="edit-pass">
                <FieldLabel
                  ru="Новый пароль"
                  zh="新密码"
                  hint="Оставьте пустым, чтобы не менять / 留空表示不修改"
                />
              </label>
              <input
                id="edit-pass"
                className="input"
                type="text"
                autoComplete="new-password"
                value={editing.password || ''}
                onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                placeholder={
                  locale === 'en' ? 'At least 6 characters / 至少 6 位' : 'минимум 6 символов / 至少 6 位'
                }
              />
            </div>
            <p className="xs muted">
              <Bi ru="Логин изменить нельзя." zh="用户名不可修改。" />
            </p>
          </form>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(deleting)}
        titleRu="Удалить студента"
        titleEn="Delete student"
        titleZh="删除学生"
        onClose={closeDelete}
        footer={
          <>
            <button type="button" className="btn btn--ghost btn--sm" onClick={closeDelete} disabled={busy}>
              <BtnLabel ru="Отмена" zh="取消" />
            </button>
            <button
              type="submit"
              form="delete-student-form"
              className="btn btn--warn btn--sm"
              disabled={busy || deleteConfirm.trim() !== (deleting?.username || '')}
            >
              <BtnLabel ru="Удалить навсегда" en="Delete permanently" zh="永久删除" />
            </button>
          </>
        }
      >
        {deleting ? (
          <form id="delete-student-form" onSubmit={handleDelete}>
            <div className="alert alert--warn" style={{ marginBottom: 12 }}>
              <span className="alert__icon">⚠️</span>
              <div>
                <Bi
                  ru="Это действие навсегда удалит студента, его аккаунт, назначенные курсы, прогресс, попытки, ответы и привязки устройств. Восстановить данные нельзя."
                  en="This permanently deletes the student, their account, course assignments, progress, attempts, answers and device bindings. This cannot be undone."
                  zh="此操作将永久删除该学生及其账号、课程分配、学习进度、答题记录、答案和设备绑定，且无法恢复。"
                />
              </div>
            </div>
            <p className="small" style={{ marginBottom: 10 }}>
              <strong>{deleting.display_name || '—'}</strong>{' '}
              <span className="mono">({deleting.username})</span>
            </p>
            <div className="field">
              <label className="field__label" htmlFor="delete-student-confirm">
                <Bi
                  ru="Введите логин студента для подтверждения:"
                  en="Type the student's username to confirm:"
                  zh="请输入学生用户名以确认："
                />
              </label>
              <input
                id="delete-student-confirm"
                className="input"
                autoComplete="off"
                value={deleteConfirm}
                disabled={busy}
                onChange={(e) => setDeleteConfirm(e.target.value)}
                placeholder={deleting.username}
              />
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  )
}
