/** Reusable student picker used by progress / grades / devices / assignments. */
import { Bi } from '../common/Bi.jsx'

export function StudentSelect({ students, value, onChange, loading }) {
  return (
    <div className="field" style={{ maxWidth: 420 }}>
      <label className="field__label" htmlFor="student-select">
        <span>Студент</span>
        <span className="bi__zh" lang="zh">
          选择学生
        </span>
      </label>
      <select
        id="student-select"
        className="select"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        disabled={loading}
      >
        <option value="">
          {loading ? 'Загрузка… / 加载中…' : '— Выберите студента / 请选择学生 —'}
        </option>
        {students.map((s) => (
          <option key={s.id} value={s.id}>
            {s.display_name ? `${s.display_name} (${s.username})` : s.username}
          </option>
        ))}
      </select>
      {students.length === 0 && !loading ? (
        <span className="field__hint">
          <Bi ru="У вас пока нет студентов. Создайте первый аккаунт." zh="还没有学生，请先创建账号。" />
        </span>
      ) : null}
    </div>
  )
}
