/** Shown when authentication fails before a session exists. */
import { Link } from 'react-router-dom'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { useLocale } from '../../i18n/index.jsx'

export function LoginErrorPage({ message }) {
  const locale = useLocale()
  return (
    <div className="public-shell">
      <div className="public-main">
        <div className="auth-card">
          <div className="auth-card__head">
            <span className="empty__emoji" aria-hidden="true" style={{ fontSize: '3rem' }}>
              🔧
            </span>
            <Bi ru="Не удалось войти" zh="登录失败" />
          </div>
          <div className="alert alert--error">
            <span className="alert__icon">⚠️</span>
            <div className="small">
              <div>
                {message ||
                  (locale === 'en' ? 'Unknown error. / 未知错误。' : 'Неизвестная ошибка. / 未知错误。')}
              </div>
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link className="btn" to="/login">
              <BtnLabel ru="Попробовать снова" zh="重试" />
            </Link>
          </div>
          <div className="auth-card__foot">
            <Bi
              ru="Если ошибка повторяется, проверьте настройки Supabase и наличие профиля пользователя."
              zh="如果问题持续，请检查 Supabase 配置和用户资料是否存在。"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
