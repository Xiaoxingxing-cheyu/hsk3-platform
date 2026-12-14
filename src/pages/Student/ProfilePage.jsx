/** Student profile: account info, XP, bound devices, logout. */
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../features/auth/AuthProvider.jsx'
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { ErrorState, LoadingScreen, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listMyDevices } from '../../services/supabase/devices.js'
import { getMySummary } from '../../services/supabase/progress.js'
import { getDeviceId } from '../../features/devices/deviceId.js'
import { formatDate, formatDateShort } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function ProfilePage() {
  const { profile, signOut } = useAuth()
  const navigate = useNavigate()
  const locale = useLocale()
  const currentDeviceId = getDeviceId()

  const { data, loading, error, reload } = useAsync(async () => {
    const [summary, devices] = await Promise.all([getMySummary(), listMyDevices()])
    return { summary, devices }
  }, [])

  async function handleLogout() {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Профиль" zh="个人信息" />
        </h1>
        <p>
          <Bi ru="Данные аккаунта выдаёт преподаватель." zh="账号信息由教师创建。" />
        </p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="row" style={{ gap: 16 }}>
          <span className="avatar" style={{ width: 56, height: 56, fontSize: 22 }} aria-hidden="true">
            {(profile?.display_name || profile?.username || '?').slice(0, 1).toUpperCase()}
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 'var(--fs-lg)' }}>
              {profile?.display_name || profile?.username}
            </div>
            <div className="small muted">
              <Bi ru="Логин" zh="用户名" inline />: <strong>{profile?.username}</strong>
            </div>
            <div className="small muted">
              <Bi ru="Роль" zh="角色" inline />:{' '}
              {profile?.role === 'teacher' ? (
                <Bi ru="Преподаватель" zh="教师" inline />
              ) : (
                <Bi ru="Студент" zh="学生" inline />
              )}
            </div>
          </div>
        </div>
      </div>

      {loading ? (
        <LoadingScreen ru="Загружаем данные…" zh="正在加载…" />
      ) : error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : (
        <>
          <div className="grid grid--3" style={{ marginBottom: 20 }}>
            <Stat value={data.summary.xp} ru="Опыт (XP)" zh="经验值" />
            <Stat value={data.summary.streak} ru="Дней подряд" zh="连续天数" />
            <Stat
              value={data.summary.lastActivity ? formatDateShort(data.summary.lastActivity) : '—'}
              ru="Последняя активность" zh="最近学习"
            />
          </div>

          <div className="section-head">
            <h2 style={{ fontSize: 'var(--fs-lg)' }}>
              <Bi ru="Привязанные устройства" zh="已绑定设备" />
            </h2>
            <span className="badge">
              {data.devices.filter((d) => d.is_active && !d.revoked_at).length} / 2
            </span>
          </div>

          <div className="stack stack--sm">
            {data.devices.map((d) => {
              const active = d.is_active && !d.revoked_at
              const isCurrent = d.device_id === currentDeviceId
              return (
                <div key={d.id} className="review-row">
                  <span className={`review-row__idx ${active ? 'review-row--ok' : ''}`}>
                    {active ? '✓' : '✕'}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontWeight: 700 }}>
                      {d.label || (locale === 'en' ? 'Device' : 'Устройство')}
                    </span>
                    {isCurrent ? (
                      <span className="badge badge--blue" style={{ marginLeft: 8 }}>
                        <Bi ru="это устройство" zh="当前设备" inline />
                      </span>
                    ) : null}
                    <span className="xs muted" style={{ display: 'block' }}>
                      <Bi ru="Последний вход" zh="最近登录" inline />: {formatDate(d.last_seen_at)}
                    </span>
                  </span>
                  <span className={`badge ${active ? '' : 'badge--muted'}`}>
                    {active ? <Bi ru="активно" zh="已绑定" inline /> : <Bi ru="отозвано" zh="已解绑" inline />}
                  </span>
                </div>
              )
            })}
          </div>

          <div className="alert alert--info" style={{ marginTop: 16 }}>
            <span className="alert__icon">ℹ️</span>
            <div className="small">
              <div>
                {locale === 'en'
                  ? 'An account can have at most 2 devices. Signing out frees a slot. If old devices are occupying the slots, ask your teacher to reset them.'
                  : 'Аккаунт допускает не более 2 устройств. При выходе устройство освобождает слот. Если слоты заняты потерянными устройствами, попросите преподавателя сбросить привязку.'}
              </div>
              <div className="bi__zh" lang="zh">
                每个账号最多 2 台设备。退出登录会释放名额；如果名额被旧设备占用，请联系教师重置。
              </div>
            </div>
          </div>
        </>
      )}

      <div className="card" style={{ marginTop: 20 }}>
        <div className="row row--between">
          <div>
            <strong>
              <Bi ru="Выйти из аккаунта" zh="退出登录" />
            </strong>
            <p className="xs muted" style={{ marginTop: 4 }}>
              <Bi
                ru="Текущее устройство будет отвязано, слот освободится."
                zh="当前设备将被解绑，名额会被释放。"
              />
            </p>
          </div>
          <button type="button" className="btn btn--danger btn--sm" onClick={handleLogout}>
            <BtnLabel ru="Выйти" zh="退出" />
          </button>
        </div>
      </div>
    </div>
  )
}
