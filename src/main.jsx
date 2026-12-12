import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './features/auth/AuthProvider.jsx'
import { ToastProvider } from './components/common/Toast.jsx'
import { ErrorBoundary } from './components/common/ErrorBoundary.jsx'
import { detectRoute, LocaleProvider } from './i18n/index.jsx'
import './styles/index.css'

// The learner's track is derived from the URL prefix:
//   /en/... -> English above Chinese
//   /ru/... or /... -> Russian above Chinese
// React Router's basename then keeps every internal link inside the track.
const { locale, basename } = detectRoute(window.location.pathname)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter basename={basename}>
        <LocaleProvider locale={locale}>
          <AuthProvider>
            <ToastProvider>
              <App />
            </ToastProvider>
          </AuthProvider>
        </LocaleProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
