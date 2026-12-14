/** Login page. Students cannot self-register: accounts are created by teachers. */
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider.jsx'
import { Bi, BtnLabel, FieldLabel } from '../../components/common/Bi.jsx'
import { APP_NAME_RU, APP_NAME_ZH, env } from '../../config/env.js'
import { LoginErrorPage } from './LoginErrorPage.jsx'
import { DeviceLimitPage } from './DeviceLimitPage.jsx'
import { useLocale } from '../../i18n/index.jsx'

export function LoginPage() {
  const { status, signIn, blocked, error: bootError } = useAuth()
  const navigate = useNavigate()
  const locale = useLocale()

  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (status === 'ready') navigate('/', { replace: true })
  }, [status, navigate])

  async function onSubmit(e) {
    e.preventDefault()
    setError(null)
    if (!identifier.trim() || !password) {
      setError(
        locale === 'en'
          ? 'Enter your username and password. / 请输入用户名和密码。'
          : 'Введите логин и пароль. / 请输入用户名和密码。',
      )
      return
    }
    setBusy(true)
    try {
      await signIn(identifier, password)
      // Navigation happens through the "status === ready" effect above.
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Device limit hit while resuming an existing session on this browser.
  if (status === 'blocked') {
    return <DeviceLimitPage blocked={blocked} />
  }

  if (status === 'error') {
    return <LoginErrorPage message={bootError} />
  }

  return (
    <div className="public-shell">
      <div className="public-main">
        <div className="auth-card">
          <div className="auth-card__head">
            <span className="brand__mark" aria-hidden="true">
              学
            </span>
            <Bi ru={APP_NAME_RU} en="HSK 3.0 — Chinese language course" zh={APP_NAME_ZH} />
            <p className="small muted">
              <Bi ru="Вход в личный кабинет" zh="登录学习平台" />
            </p>
          </div>

          {error ? (
            <div className="alert alert--error" role="alert">
              <span className="alert__icon">⚠️</span>
              <div>
                <div>{error}</div>
              </div>
            </div>
          ) : null}

          <form onSubmit={onSubmit} noValidate>
            <div className="field">
              <label className="field__label" htmlFor="login-identifier">
                <FieldLabel ru="Логин" zh="用户名" hint="Выдаётся преподавателем / 由教师提供" />
              </label>
              <input
                id="login-identifier"
                className="input"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck="false"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="student01"
              />
            </div>

            <div className="field">
              <label className="field__label" htmlFor="login-password">
                <FieldLabel ru="Пароль" zh="密码" />
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  className="input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ paddingRight: 56 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={locale === 'en' ? 'Show password' : 'Показать пароль'}
                  style={{
                    position: 'absolute',
                    right: 8,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 0,
                    padding: 8,
                    fontSize: 18,
                  }}
                >
                  {showPassword ? '🙈' : '👁️'}
                </button>
              </div>
            </div>

            <button type="submit" className="btn btn--block btn--lg" disabled={busy}>
              {busy ? (
                <span className="spinner" aria-hidden="true" />
              ) : (
                <BtnLabel ru="Войти" zh="登录" />
              )}
            </button>
          </form>

          <div className="alert alert--info" style={{ marginTop: 20, marginBottom: 0 }}>
            <span className="alert__icon">ℹ️</span>
            <div className="small">
              <Bi
                ru="Самостоятельная регистрация отключена. Аккаунт создаёт преподаватель."
                zh="平台不开放自助注册，账号由教师创建。"
              />
            </div>
          </div>

          <div className="auth-card__foot">
            <Bi
              ru="Максимум 2 устройства на аккаунт студента"
              zh="每个学生账号最多绑定 2 台设备"
            />
            <br />
            <span>
              <Bi ru="Учитель?" zh="教师？" inline />{' '}
              <Link to="/login">
                <Bi ru="Вход для преподавателя" zh="教师登录" inline />
              </Link>
            </span>
            {!env.isConfigured ? (
              <>
                <br />
                <Link to="/setup">
                  <Bi ru="Настройка подключения" zh="配置连接" inline />
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}
