/**
 * Small presentational building blocks shared by every page.
 * All user-facing copy is bilingual: Russian first, Chinese second.
 */
import { Bi } from './Bi.jsx'

export function Spinner({ label }) {
  return (
    <div className="row" style={{ justifyContent: 'center', padding: 24 }}>
      <span className="spinner" aria-hidden="true" />
      {label ? <span className="muted small">{label}</span> : null}
    </div>
  )
}

export function LoadingScreen({ ru = 'Загрузка…', zh = '加载中…' }) {
  return (
    <div className="empty" style={{ minHeight: 240 }}>
      <span className="spinner" aria-hidden="true" />
      <Bi ru={ru} zh={zh} />
    </div>
  )
}

export function ErrorState({ message, onRetry, ru, zh }) {
  return (
    <div className="empty" style={{ minHeight: 200 }}>
      <span className="empty__emoji" aria-hidden="true">
        ⚠️
      </span>
      <div className="alert alert--error" style={{ textAlign: 'left', maxWidth: 520 }}>
        <span className="alert__icon" aria-hidden="true">
          !
        </span>
        <div>
          <strong>
            <Bi ru={ru || 'Ошибка'} zh={zh || '出错了'} />
          </strong>
          <div style={{ marginTop: 4 }}>{message}</div>
        </div>
      </div>
      {onRetry ? (
        <button type="button" className="btn btn--ghost btn--sm" onClick={onRetry}>
          <span className="btn__inner">
            <span>Повторить</span>
            <span className="bi__zh" lang="zh">
              重试
            </span>
          </span>
        </button>
      ) : null}
    </div>
  )
}

export function EmptyState({ emoji = '📭', ru, zh, en, children }) {
  return (
    <div className="empty">
      <span className="empty__emoji" aria-hidden="true">
        {emoji}
      </span>
      <Bi ru={ru} en={en} zh={zh} />
      {children}
    </div>
  )
}

export function ProgressBar({ value, max = 100, thin = false, blue = false, label }) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div
      className={['progress', thin ? 'progress--thin' : '', blue ? 'progress--blue' : '']
        .filter(Boolean)
        .join(' ')}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className="progress__bar" style={{ width: `${pct}%` }} />
    </div>
  )
}

export function Stat({ value, ru, zh }) {
  return (
    <div className="stat">
      <span className="stat__value">{value}</span>
      <Bi ru={ru} zh={zh} />
    </div>
  )
}

export function Badge({ children, tone = 'green' }) {
  const cls = tone === 'green' ? 'badge' : `badge badge--${tone}`
  return <span className={cls}>{children}</span>
}
