/** Reusable student picker used by progress / grades / devices / assignments. */
import { Bi } from '../common/Bi.jsx'
import { useLocale } from '../../i18n/index.jsx'

export function StudentSelect({ students, value, onChange, loading }) {
  const locale = useLocale()
  return (
    <div className="field" style={{ maxWidth: 420 }}>
      <label className="field__label" htmlFor="student-select">
        <span>{locale === 'en' ? 'Student' : 'Студент'}</span>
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
          {loading
            ? locale === 'en'
              ? 'Loading… / 加载中…'
              : 'Загрузка… / 加载中…'
            : locale === 'en'
              ? '— Select a student — / 请选择学生 —'
              : '— Выберите студента / 请选择学生 —'}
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
