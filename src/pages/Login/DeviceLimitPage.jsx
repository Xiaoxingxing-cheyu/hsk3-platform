/** Shown when the device limit (2 browsers per student) is reached. */
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider.jsx'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { useLocale } from '../../i18n/index.jsx'

export function DeviceLimitPage({ blocked }) {
  const { signOut, status } = useAuth()
  const navigate = useNavigate()
  const locale = useLocale()
  const limit = blocked?.limit ?? 2

  async function logout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div className="public-shell">
      <div className="public-main">
        <div className="auth-card" style={{ width: 'min(520px, 100%)' }}>
          <div className="auth-card__head">
            <span className="empty__emoji" aria-hidden="true" style={{ fontSize: '3rem' }}>
              📵
            </span>
            <Bi ru="Достигнут лимит устройств" zh="设备数量已达上限" />
            <p className="small muted">
              <Bi
                ru={`На этот аккаунт уже привязано ${limit} устройства. Вход с нового устройства отклонён.`}
              en={`This account already has ${limit} devices bound. Sign-in from a new device was rejected.`}
                zh={`此账号已绑定 ${limit} 台设备，新设备登录已被拒绝。`}
              />
            </p>
          </div>

          <div className="alert alert--warn">
            <span className="alert__icon">🔒</span>
            <div className="small">
              <div>
                <strong>{locale === 'en' ? 'What to do?' : 'Что делать?'}</strong>
              </div>
              <div>
                {locale === 'en'
                  ? '1. Ask your teacher to reset the device binding in the "Devices" section.'
                  : '1. Попросите преподавателя сбросить привязку устройств в разделе «Устройства».'}
              </div>
              <div>
                {locale === 'en'
                  ? '2. Or sign out on one of the devices that is already bound.'
                  : '2. Или выйдите из аккаунта на одном из ранее привязанных устройств.'}
              </div>
              <div className="bi__zh" lang="zh">
                1. 请让教师在“设备管理”中重置设备绑定。2. 或在已绑定的设备上退出登录。
              </div>
            </div>
          </div>

          <div className="alert alert--info">
            <span className="alert__icon">ℹ️</span>
            <div className="small">
              <div>
                {blocked?.reason === 'revoked'
                  ? locale === 'en'
                    ? 'This device was revoked by your teacher.'
                    : 'Это устройство было отозвано преподавателем.'
                  : locale === 'en'
                    ? 'The limit protects the account. A third device cannot replace the earlier ones.'
                    : 'Лимит защищает аккаунт. Третье устройство не может «вытеснить» предыдущие.'}
              </div>
              <div className="bi__zh" lang="zh">
                {blocked?.reason === 'revoked'
                  ? '此设备已被教师解绑。'
                  : '该限制用于保护账号，第三台设备无法挤掉前两台。'}
              </div>
              {blocked?.device_id ? (
                <div className="mono" style={{ marginTop: 8, opacity: 0.7 }}>
                  ID: {String(blocked.device_id).slice(0, 8)}…
                </div>
              ) : null}
            </div>
          </div>

          <div className="row" style={{ justifyContent: 'center' }}>
            {status === 'ready' || status === 'blocked' ? (
              <button type="button" className="btn btn--ghost" onClick={logout}>
                <BtnLabel ru="Выйти из аккаунта" zh="退出登录" />
              </button>
            ) : null}
            <Link className="btn" to="/login">
              <BtnLabel ru="Вернуться ко входу" zh="返回登录" />
            </Link>
          </div>

          <div className="auth-card__foot">
            <Bi
              ru="Устройство определяется браузером. Очистка данных браузера или режим инкогнито считаются новым устройством."
              zh="设备由浏览器标识。清除浏览器数据或使用无痕模式会被视为新设备。"
            />
          </div>
        </div>
      </div>
    </div>
  )
}
