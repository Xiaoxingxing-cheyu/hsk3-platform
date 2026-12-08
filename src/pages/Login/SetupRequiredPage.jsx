/**
 * Setup screen: rendered instead of the app when the Supabase environment
 * variables are missing. It never invents a configuration - it shows exactly
 * what to put where.
 */
import { Bi, BtnLabel } from '../../components/common/Bi.jsx'
import { env } from '../../config/env.js'

export function SetupRequiredPage() {
  return (
    <div className="public-shell">
      <div className="public-main">
        <div className="config-screen">
          <div className="auth-card" style={{ width: '100%' }}>
            <div className="auth-card__head">
              <span className="brand__mark" aria-hidden="true">
                学
              </span>
              <Bi ru="Требуется подключение Supabase" zh="需要配置 Supabase" />
              <p className="small muted">
                <Bi
                  ru="Платформа не может работать без облачной базы данных. Учётные данные не найдены."
                  zh="平台需要云端数据库，当前未找到连接配置。"
                />
              </p>
            </div>

            <div className="alert alert--warn">
              <span className="alert__icon">🔑</span>
              <div className="small">
                <div>
                  <strong>1. Создайте проект</strong> на{' '}
                  <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer">
                    supabase.com
                  </a>{' '}
                  (бесплатный тариф).
                </div>
                <div className="bi__zh" lang="zh">
                  1. 在 supabase.com 创建免费项目。
                </div>
                <hr className="divider" />
                <div>
                  <strong>2. Откройте</strong> Project Settings → API и скопируйте{' '}
                  <code>Project URL</code> и <code>anon public key</code>.
                </div>
                <div className="bi__zh" lang="zh">
                  2. 进入 Project Settings → API，复制 Project URL 与 anon public key。
                </div>
                <hr className="divider" />
                <div>
                  <strong>3. Создайте файл</strong> <code>.env.local</code> в корне проекта:
                </div>
              </div>
            </div>

            <pre className="code-block">
{`VITE_SUPABASE_URL=${env.supabaseUrl || 'https://<project-ref>.supabase.co'}
VITE_SUPABASE_ANON_KEY=${env.supabaseAnonKey ? '*** задан ***' : '<anon public key>'}`}
            </pre>

            <div className="alert alert--info" style={{ marginTop: 16, marginBottom: 0 }}>
              <span className="alert__icon">⛔</span>
              <div className="small">
                <div>
                  Никогда не добавляйте <code>service_role</code> ключ с префиксом <code>VITE_</code>: он попадёт в
                  браузер.
                </div>
                <div className="bi__zh" lang="zh">
                  切勿把 service_role 密钥写入带 VITE_ 前缀的变量，它会被打包进浏览器。
                </div>
              </div>
            </div>

            <div className="row mt-4" style={{ justifyContent: 'center' }}>
              <button type="button" className="btn" onClick={() => window.location.reload()}>
                <BtnLabel ru="Проверить снова" zh="重新检查" />
              </button>
            </div>
          </div>

          <div className="card">
            <h3 style={{ fontSize: 'var(--fs-lg)', marginBottom: 8 }}>
              <Bi ru="Полная инструкция" zh="完整说明" />
            </h3>
            <p className="small muted">
              <Bi
                ru="Пошаговая настройка базы данных, Edge Functions и первого преподавателя описана в файле DEPLOYMENT.md."
                zh="数据库、Edge Functions 与首位教师的详细配置步骤见 DEPLOYMENT.md。"
              />
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
