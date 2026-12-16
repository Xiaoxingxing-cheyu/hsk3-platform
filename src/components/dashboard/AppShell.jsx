/**
 * Application shell: navigation, user chip, role-aware menu.
 * Desktop = sidebar, mobile = sticky top bar + bottom tabs.
 */
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider.jsx'
import { Bi, BtnLabel } from '../common/Bi.jsx'
import { getDeviceLabel } from '../../features/devices/deviceId.js'
import { translate, useLocale } from '../../i18n/index.jsx'

const STUDENT_NAV = [
  { to: '/student', icon: '🏠', ru: 'Главная', zh: '首页', end: true },
  { to: '/student/courses', icon: '📚', ru: 'Мои курсы', zh: '我的课程' },
  { to: '/student/grades', icon: '📊', ru: 'Результаты', zh: '学习成绩' },
  { to: '/student/profile', icon: '👤', ru: 'Профиль', zh: '个人信息' },
]

const TEACHER_NAV = [
  { to: '/teacher', icon: '🏠', ru: 'Главная', zh: '首页', end: true },
  { to: '/teacher/students', icon: '👥', ru: 'Студенты', zh: '学生管理' },
  { to: '/teacher/courses', icon: '📚', ru: 'Курсы', zh: '课程管理' },
  { to: '/teacher/assignments', icon: '🔗', ru: 'Назначения', zh: '课程分配' },
  { to: '/teacher/progress', icon: '📈', ru: 'Прогресс', zh: '学习进度' },
  { to: '/teacher/grades', icon: '📊', ru: 'Оценки', zh: '学生成绩' },
  { to: '/teacher/devices', icon: '📱', ru: 'Устройства', zh: '设备管理' },
]

function Brand() {
  return (
    <div className="brand">
      <span className="brand__mark" aria-hidden="true">
        学
      </span>
      <span className="brand__text">
        <strong>HSK 3.0</strong>
        <span>汉语学习平台</span>
      </span>
    </div>
  )
}

const TEACHER_MOBILE = ['/teacher', '/teacher/students', '/teacher/courses', '/teacher/grades', '/teacher/devices']

export function AppShell() {
  const { profile, role, signOut } = useAuth()
  const navigate = useNavigate()
  const locale = useLocale()
  const t = (value) => translate(value, locale)
  const nav = role === 'teacher' ? TEACHER_NAV : STUDENT_NAV
  const mobileNav =
    role === 'teacher' ? TEACHER_NAV.filter((item) => TEACHER_MOBILE.includes(item.to)) : STUDENT_NAV

  const rawDisplayName = profile?.display_name || profile?.username || '—'
  // English track: prefer the Latin username when the display name is Cyrillic
  // (e.g. the demo teacher account named "Преподаватель").
  const displayName =
    locale === 'en' && /[А-Яа-яЁё]/.test(rawDisplayName) ? profile?.username || rawDisplayName : rawDisplayName
  const roleLabel = role === 'teacher' ? { ru: 'Преподаватель', zh: '教师' } : { ru: 'Студент', zh: '学生' }

  async function handleLogout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="nav" aria-label="Основная навигация / 主导航">
          <span className="nav__label">
            {role === 'teacher' ? t('Кабинет преподавателя') : t('Обучение')}
          </span>
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `nav__item ${isActive ? 'is-active' : ''}`}
            >
              <span className="nav__icon" aria-hidden="true">
                {item.icon}
              </span>
              <span className="nav__text">
                <span>{t(item.ru)}</span>
                <span className="zh" lang="zh">
                  {item.zh}
                </span>
              </span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          <div className="user-chip">
            <span className="avatar" aria-hidden="true">
              {displayName.slice(0, 1).toUpperCase()}
            </span>
            <span className="user-chip__meta">
              <strong>{displayName}</strong>
              <span>
                {t(roleLabel.ru)} · {roleLabel.zh}
              </span>
            </span>
          </div>
          <button type="button" className="btn btn--quiet btn--sm btn--block" onClick={handleLogout}>
            <BtnLabel ru="Выйти" zh="退出登录" />
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="mobile-bar">
          <Brand />
          <button type="button" className="btn btn--quiet btn--sm" onClick={handleLogout}>
            <BtnLabel ru="Выйти" zh="退出" />
          </button>
        </header>

        <main className="app-content">
          <Outlet />
        </main>

        <nav className="bottom-nav" aria-label="Мобильная навигация / 移动导航">
          <div className="bottom-nav__inner">
            {mobileNav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `bottom-nav__item ${isActive ? 'is-active' : ''}`}
              >
                <span className="nav__icon" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{t(item.ru)}</span>
              </NavLink>
            ))}
          </div>
        </nav>
      </div>
    </div>
  )
}

/** Device info strip reused on profile / device pages. */
export function DeviceHint() {
  return (
    <p className="xs muted">
      <Bi ru={`Текущее устройство: ${getDeviceLabel()}`} zh={`当前设备：${getDeviceLabel()}`} />
    </p>
  )
}
