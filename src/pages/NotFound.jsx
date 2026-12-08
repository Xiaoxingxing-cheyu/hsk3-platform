/** 404 page. */
import { Link } from 'react-router-dom'
import { Bi } from '../components/common/Bi.jsx'

export function NotFound() {
  return (
    <div className="public-shell">
      <div className="public-main">
        <div className="auth-card" style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '3.5rem', fontWeight: 900, color: 'var(--c-primary)' }}>404</div>
          <Bi ru="Страница не найдена" zh="页面不存在" />
          <p className="small muted" style={{ marginTop: 8 }}>
            <Bi ru="Возможно, ссылка устарела." zh="链接可能已失效。" />
          </p>
          <Link className="btn" to="/" style={{ marginTop: 16 }}>
            <span className="btn__inner">
              <span>На главную</span>
              <span className="bi__zh">返回首页</span>
            </span>
          </Link>
        </div>
      </div>
    </div>
  )
}
