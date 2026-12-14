/** Student results: every stored attempt with score and date. */
import { Link } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listMyAttempts } from '../../services/supabase/progress.js'
import { formatDate, formatPercent, MODULE_LABELS } from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function GradesPage() {
  const locale = useLocale()
  const { data: attempts, loading, error, reload } = useAsync(() => listMyAttempts({ limit: 100 }), [])

  if (loading) return <LoadingScreen ru="Загружаем результаты…" zh="正在加载成绩…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const completed = (attempts || []).filter((a) => a.status === 'completed')
  const avg =
    completed.length > 0
      ? completed.reduce((s, a) => s + Number(a.score_pct || 0), 0) / completed.length
      : 0
  const best = completed.reduce((s, a) => Math.max(s, Number(a.score_pct || 0)), 0)

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Мои результаты" zh="学习成绩" />
        </h1>
        <p>
          <Bi ru="Оценки выставляет сервер после каждой попытки." zh="每次练习由服务器自动评分并保存。" />
        </p>
      </div>

      <div className="grid grid--3" style={{ marginBottom: 24 }}>
        <Stat value={completed.length} ru="Завершённых попыток" zh="已完成练习" />
        <Stat value={formatPercent(avg)} ru="Средний балл" zh="平均分" />
        <Stat value={formatPercent(best)} ru="Лучший результат" zh="最高分" />
      </div>

      {completed.length === 0 ? (
        <EmptyState emoji="📊" ru="Пока нет результатов" zh="暂无成绩记录">
          <Link className="btn btn--ghost btn--sm" to="/student/courses">
            <span className="btn__inner">
              <span>Начать обучение</span>
              <span className="bi__zh">开始学习</span>
            </span>
          </Link>
        </EmptyState>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>
                  <Bi ru="Дата" zh="日期" inline />
                </th>
                <th>
                  <Bi ru="Курс / урок" zh="课程 / 课" inline />
                </th>
                <th>
                  <Bi ru="Модуль" zh="模块" inline />
                </th>
                <th>
                  <Bi ru="Верно" zh="正确" inline />
                </th>
                <th>
                  <Bi ru="Балл" zh="得分" inline />
                </th>
                <th>
                  <Bi ru="XP" zh="经验" inline />
                </th>
                <th />
              </tr>
            </thead>
            <tbody>
              {completed.map((a) => (
                <tr key={a.id}>
                  <td className="nowrap small">{formatDate(a.completed_at || a.started_at)}</td>
                  <td>
                    <div style={{ fontWeight: 700 }}>
                      {(locale === 'en' ? (a.lesson?.course?.title_en ?? a.lesson?.course?.title_ru) : a.lesson?.course?.title_ru) || '—'}
                    </div>
                    <div className="xs muted">
                      {locale === 'en' ? (a.lesson?.title_en ?? a.lesson?.title_ru) : a.lesson?.title_ru}
                    </div>
                    <div className="xs muted" lang="zh">
                      {a.lesson?.title_zh}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${a.module === 'review' ? 'badge--purple' : a.module === 'exam' ? 'badge--blue' : ''}`}>
                      {MODULE_LABELS[a.module]?.zh || a.module}
                    </span>
                  </td>
                  <td className="nowrap">
                    {a.correct_count}/{a.total_questions}
                  </td>
                  <td>
                    <span className={`badge ${Number(a.score_pct) >= 80 ? '' : 'badge--amber'}`}>
                      {formatPercent(a.score_pct)}
                    </span>
                  </td>
                  <td className="nowrap">+{a.xp_earned}</td>
                  <td>
                    <Link className="small" to={`/student/grades/${a.id}`}>
                      <Bi ru="Подробнее" zh="详情" inline /> →
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
