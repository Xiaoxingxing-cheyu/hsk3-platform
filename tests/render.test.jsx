/**
 * Render smoke test.
 *
 * Server-side rendering is enough here: it executes every component in the
 * tree (catching missing imports, undefined components and bad JSX) without
 * needing a browser. Effects do not run during SSR, so no network calls or
 * localStorage access happen.
 *
 * The test runs WITHOUT Supabase environment variables, which also verifies
 * that the app degrades to the setup screen instead of crashing.
 */
import { describe, expect, it } from 'vitest'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App.jsx'
import { AuthProvider } from '../src/features/auth/AuthProvider.jsx'
import { ToastProvider } from '../src/components/common/Toast.jsx'

function renderAt(path) {
  return renderToString(
    <AuthProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </ToastProvider>
    </AuthProvider>,
  )
}

describe('app shell renders', () => {
  it('renders the setup screen when the environment is missing', () => {
    const html = renderAt('/')
    expect(html).toContain('Supabase')
    expect(html).toContain('Требуется подключение')
  })

  it('renders the login screen with Russian above Chinese', () => {
    const html = renderAt('/login')
    expect(html).toContain('Войти')
    expect(html).toContain('登录')
    expect(html).toContain('Самостоятельная регистрация отключена')
    // Chinese must come from a .bi__zh element, not mixed into the Russian line.
    expect(html).toMatch(/class="bi__zh"[^>]*lang="zh"/)
  })

  it('renders the device limit screen', () => {
    const html = renderAt('/device-limit')
    expect(html).toContain('Достигнут лимит устройств')
    expect(html).toContain('设备数量已达上限')
  })

  it('renders a 404 page for unknown routes', () => {
    const html = renderAt('/nope')
    expect(html).toContain('404')
  })
})
