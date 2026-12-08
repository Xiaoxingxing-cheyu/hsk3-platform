/** Per-question breakdown of one attempt. */
import { Link, useParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { ErrorState, LoadingScreen, Stat } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getAttempt } from '../../services/supabase/progress.js'
import { describeCorrect, describeSubmitted } from '../../lib/answers.js'
import { formatDate, formatPercent } from '../../lib/format.js'

export function AttemptDetailPage() {
  const { attemptId } = useParams()
  const { data: attempt, loading, error, reload } = useAsync(() => getAttempt(attemptId), [attemptId])

  if (loading) return <LoadingScreen ru="Загружаем попытку…" zh="正在加载答题记录…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />
  if (!attempt) return <ErrorState message="Попытка не найдена / 未找到答题记录" />

  const answers = (attempt.answers || []).slice().sort((a, b) => {
    const oa = a.exercise?.ordinal ?? 0
    const ob = b.exercise?.ordinal ?? 0
    return oa - ob
  })

  return (
    <div>
      <Link to="/student/grades" className="small">
        ← <Bi ru="Все результаты" zh="全部成绩" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <h1>
          <Bi ru="Детали попытки" zh="答题详情" />
        </h1>
        <p>{formatDate(attempt.completed_at || attempt.started_at)}</p>
      </div>

      <div className="grid grid--3" style={{ marginBottom: 24 }}>
        <Stat value={formatPercent(attempt.score_pct)} ru="Балл" zh="得分" />
        <Stat value={`${attempt.correct_count}/${attempt.total_questions}`} ru="Верных" zh="答对" />
        <Stat value={`+${attempt.xp_earned}`} ru="Опыт" zh="经验值" />
      </div>

      <div className="stack stack--sm">
        {answers.length === 0 ? (
          <p className="muted small">
            <Bi ru="Ответы не сохранены." zh="未保存答题记录。" />
          </p>
        ) : null}
        {answers.map((a, i) => {
          const ex = a.exercise
          return (
            <div key={a.id} className={`card ${a.is_correct ? '' : ''}`} style={{ padding: 16 }}>
              <div className="row row--between" style={{ marginBottom: 8 }}>
                <span className="row" style={{ gap: 8 }}>
                  <span className={`review-row__idx ${a.is_correct ? 'review-row--ok' : ''}`}>{i + 1}</span>
                  <strong className="small">{ex?.prompt?.ru || '—'}</strong>
                </span>
                <span className={`badge ${a.is_correct ? '' : 'badge--red'}`}>
                  {a.is_correct ? `✓ +${a.points_awarded}` : '✗'}
                </span>
              </div>
              {ex?.prompt?.zh ? (
                <div className="bi__zh" lang="zh" style={{ marginBottom: 8 }}>
                  {ex.prompt.zh}
                </div>
              ) : null}
              <div className="small">
                <span className="muted">
                  <Bi ru="Ваш ответ" zh="你的答案" inline />:{' '}
                </span>
                <strong lang="zh">{describeSubmitted(ex, a.submitted_answer)}</strong>
              </div>
              {!a.is_correct ? (
                <div className="small" style={{ marginTop: 4 }}>
                  <span className="muted">
                    <Bi ru="Верный ответ" zh="正确答案" inline />:{' '}
                  </span>
                  <strong lang="zh">{describeCorrect(ex, a.feedback?.correct_answer) || '—'}</strong>
                </div>
              ) : null}
              {a.feedback?.explanation?.ru || a.feedback?.explanation?.zh ? (
                <div className="xs muted" style={{ marginTop: 6 }}>
                  {a.feedback.explanation.ru}
                  {a.feedback.explanation.zh ? (
                    <span lang="zh"> {a.feedback.explanation.zh}</span>
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
