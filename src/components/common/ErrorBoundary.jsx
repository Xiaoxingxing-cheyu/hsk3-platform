/** Catches render errors so a single broken page does not blank the app. */
import { Component } from 'react'
import { detectRoute } from '../../i18n/index.jsx'

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // eslint-disable-next-line no-console
    console.error('Unhandled UI error:', error, info)
  }

  render() {
    if (this.state.error) {
      const { locale } = detectRoute(window.location.pathname)
      return (
        <div className="public-shell">
          <div className="public-main">
            <div className="config-screen">
              <div className="alert alert--error">
                <span className="alert__icon">⚠️</span>
                <div>
                  <strong>{locale === 'en' ? 'Something went wrong' : 'Что-то пошло не так'}</strong>
                  <div className="bi__zh" lang="zh">
                    页面出现错误
                  </div>
                  <div className="small" style={{ marginTop: 8 }}>
                    {String(this.state.error?.message || this.state.error)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  this.setState({ error: null })
                  window.location.assign('/')
                }}
              >
                <span className="btn__inner">
                  <span>{locale === 'en' ? 'Reload' : 'Перезагрузить'}</span>
                  <span className="bi__zh" lang="zh">
                    重新加载
                  </span>
                </span>
              </button>
            </div>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
