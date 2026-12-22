/** Teacher: create a student account (Edge Function `create-student`). */
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bi, BtnLabel, FieldLabel } from '../../components/common/Bi.jsx'
import { ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useToast } from '../../components/common/Toast.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { createStudent, listAllCourses } from '../../services/supabase/teacher.js'
import { useLocale } from '../../i18n/index.jsx'

const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/

export function CreateStudentPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const locale = useLocale()
  const { data: courses, loading, error } = useAsync(() => listAllCourses(), [])

  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [selected, setSelected] = useState([])
  const [track, setTrack] = useState(locale === 'en' ? 'en' : 'ru')
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState(null)
  const [created, setCreated] = useState(null)

  function toggleCourse(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  async function onSubmit(e) {
    e.preventDefault()
    setFormError(null)
    const name = username.trim().toLowerCase()

    if (!USERNAME_RE.test(name)) {
      setFormError(
        locale === 'en'
          ? 'Username: 3–32 characters, lowercase Latin letters, digits, dot or hyphen. / 用户名需 3–32 位小写字母、数字、点或连字符。'
          : 'Логин: 3–32 символа, строчные латинские буквы, цифры, точка, дефис. / 用户名需 3–32 位小写字母、数字、点或连字符。',
      )
      return
    }
    if (password.length < 6) {
      setFormError(
        locale === 'en'
          ? 'Password must be at least 6 characters. / 密码至少 6 位。'
          : 'Пароль минимум 6 символов. / 密码至少 6 位。',
      )
      return
    }
    if (password !== confirm) {
      setFormError(
        locale === 'en'
          ? 'Passwords do not match. / 两次输入的密码不一致。'
          : 'Пароли не совпадают. / 两次输入的密码不一致。',
      )
      return
    }

    setBusy(true)
    try {
      const student = await createStudent({
        username: name,
        password,
        displayName: displayName.trim() || name,
        courseIds: selected,
        track,
      })
      setCreated({ ...student, username: name, password })
      setUsername('')
      setDisplayName('')
      setPassword('')
      setConfirm('')
      setSelected([])
      toast.success(locale === 'en' ? 'Student created / 学生账号已创建' : 'Студент создан / 学生账号已创建')
    } catch (err) {
      setFormError(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <LoadingScreen ru="Загружаем курсы…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} />

  return (
    <div>
      <Link to="/teacher/students" className="small">
        ← <Bi ru="К студентам" zh="返回学生" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <h1>
          <Bi ru="Новый студент" zh="创建学生账号" />
        </h1>
        <p>
          <Bi
            ru="Студенты не могут регистрироваться сами — аккаунт создаёт преподаватель."
            zh="学生不能自助注册，账号由教师创建。"
          />
        </p>
      </div>

      {created ? (
        <div className="alert alert--success">
          <span className="alert__icon">✅</span>
          <div className="small">
            <div>
              <strong>{locale === 'en' ? 'Account created.' : 'Аккаунт создан.'}</strong>{' '}
              {locale === 'en'
                ? 'Give the student their username and password:'
                : 'Передайте студенту логин и пароль:'}
            </div>
            <div style={{ marginTop: 6 }}>
              <Bi ru="Логин" zh="用户名" inline />: <code>{created.username}</code>
            </div>
            <div>
              <Bi ru="Пароль" zh="密码" inline />: <code>{created.password}</code>
            </div>
            <div>
              <Bi ru="Трек" en="Track" zh="学习链接" inline />:{' '}
              <code>{created.track === 'en' ? 'EN /en' : 'RU /ru'}</code>
            </div>
            <div className="bi__zh" lang="zh">
              请把用户名和密码交给学生，首次登录后请提醒其妥善保管。
            </div>
          </div>
        </div>
      ) : null}

      {formError ? (
        <div className="alert alert--error">
          <span className="alert__icon">⚠️</span>
          <div className="small">{formError}</div>
        </div>
      ) : null}

      <form className="card" onSubmit={onSubmit} style={{ maxWidth: 620 }}>
        <div className="field">
          <label className="field__label" htmlFor="new-username">
            <FieldLabel
              ru="Логин"
              zh="用户名"
              hint="Строчные латинские буквы и цифры / 小写字母与数字"
            />
          </label>
          <input
            id="new-username"
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="ivanov01"
            autoComplete="off"
            spellCheck="false"
          />
        </div>

        <div className="field">
          <label className="field__label" htmlFor="new-display">
            <FieldLabel ru="Имя (необязательно)" zh="姓名（可选）" hint="Показывается в списках / 显示在列表中" />
          </label>
          <input
            id="new-display"
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={locale === 'en' ? 'Ivan Ivanov' : 'Иван Иванов'}
          />
        </div>

        <div className="grid grid--2">
          <div className="field">
            <label className="field__label" htmlFor="new-password">
              <FieldLabel ru="Начальный пароль" zh="初始密码" />
            </label>
            <input
              id="new-password"
              className="input"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              placeholder={
                locale === 'en' ? 'At least 6 characters / 至少 6 位' : 'минимум 6 символов / 至少 6 位'
              }
            />
          </div>
          <div className="field">
            <label className="field__label" htmlFor="new-password2">
              <FieldLabel ru="Повторите пароль" zh="确认密码" />
            </label>
            <input
              id="new-password2"
              className="input"
              type="text"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />
          </div>
        </div>

        <div className="field">
          <span className="field__label">
            <Bi ru="Учебный трек (ссылка входа)" en="Learning track (entry link)" zh="学习链接（只能登录其中一个）" />
          </span>
          <div className="row" style={{ gap: 16, alignItems: 'center' }}>
            <label className="checkbox-row" style={{ margin: 0 }}>
              <input type="radio" name="new-track" value="ru" checked={track === 'ru'} onChange={() => setTrack('ru')} />
              <span>
                <strong>RU /ru</strong> · Русский / 俄语
              </span>
            </label>
            <label className="checkbox-row" style={{ margin: 0 }}>
              <input type="radio" name="new-track" value="en" checked={track === 'en'} onChange={() => setTrack('en')} />
              <span>
                <strong>EN /en</strong> · English / 英语
              </span>
            </label>
          </div>
          <p className="xs muted" style={{ marginTop: 8 }}>
            <Bi
              ru="Аккаунт сможет войти только по выбранной ссылке; на другой ссылке будет «Пользователь не существует». Учительский аккаунт видит учеников текущей ссылки."
              en="This account can sign in only through the selected link; the other link will say “User does not exist”. The teacher pages show students of the current link."
              zh="该账号只能登录所选链接，另一个链接会提示“用户不存在”。教师端按当前链接显示对应学生。"
            />
          </p>
        </div>

        <div className="field">
          <span className="field__label">
            <Bi ru="Назначить курсы" zh="分配课程" />
          </span>
          {courses.length === 0 ? (
            <p className="xs muted">
              <Bi ru="Курсов пока нет — назначьте позже." zh="暂无课程，可稍后分配。" />
            </p>
          ) : (
            <div className="stack stack--sm">
              {courses.map((c) => (
                <label key={c.id} className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={selected.includes(c.id)}
                    onChange={() => toggleCourse(c.id)}
                  />
                  <span>
                    <strong>
                      HSK {c.level} · {locale === 'en' ? (c.title_en ?? c.title_ru) : c.title_ru}
                    </strong>
                    <span className="bi__zh" lang="zh">
                      {c.title_zh}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className="row" style={{ marginTop: 8 }}>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? <span className="spinner" /> : <BtnLabel ru="Создать аккаунт" zh="创建账号" />}
          </button>
          <button
            type="button"
            className="btn btn--ghost"
            onClick={() => navigate('/teacher/students')}
          >
            <BtnLabel ru="Готово" zh="完成" />
          </button>
        </div>
      </form>

      <p className="xs muted" style={{ marginTop: 16, maxWidth: 620 }}>
        <Bi
          ru="Аккаунт создаётся на сервере (Edge Function) с service_role ключом. Пароль не хранится в открытом виде и не записывается в базу платформы."
          zh="账号由服务端 Edge Function 使用 service_role 创建，平台数据库不保存明文密码。"
        />
      </p>
    </div>
  )
}
