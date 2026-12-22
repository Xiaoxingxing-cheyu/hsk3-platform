/** End-of-session summary shared by preview, review and exam. */
import { Bi, BtnLabel } from '../common/Bi.jsx'
import { Stat } from '../common/States.jsx'
import { localizedField, useLocale } from '../../i18n/index.jsx'

export function ResultScreen({ summary, module, answers = [], onExit, onRepeat }) {
  const locale = useLocale()
  const score = Math.round(Number(summary?.score_pct ?? 0))
  const correct = summary?.correct_count ?? 0
  const total = summary?.total_questions ?? 0
  const xp = summary?.xp_earned ?? 0
  const isPreview = module === 'preview'
  const isReview = module === 'review'

  const emoji = isPreview ? '✅' : score >= 90 ? '🏆' : score >= 70 ? '🎉' : score >= 50 ? '💪' : '📚'
  const title = isPreview
    ? { ru: 'Предварительное изучение завершено', en: 'Pre-study completed', zh: '课前预习完成' }
    : score >= 90
      ? { ru: 'Отлично!', en: 'Excellent!', zh: '太棒了！' }
      : score >= 70
        ? { ru: 'Хорошая работа!', en: 'Good job!', zh: '做得很好！' }
        : score >= 50
          ? { ru: 'Неплохо, продолжайте!', en: 'Not bad — keep going!', zh: '不错，继续努力！' }
          : { ru: 'Есть над чем поработать', en: 'There is room to improve', zh: '还需要多练习' }

  return (
    <div className="runner">
      <div className="card result">
        <span className="result__emoji" aria-hidden="true">
          {emoji}
        </span>
        <Bi ru={title.ru} en={title.en} zh={title.zh} />
        {!isPreview ? (
          <>
            <div className="result__score">{score}%</div>
            <div className="small muted">
              <Bi ru="Правильных ответов" zh="正确率" inline />: {correct} / {total}
            </div>
          </>
        ) : null}

        {!isPreview ? (
          <div className="result__stats">
            <Stat value={`+${xp}`} ru="Опыт (XP)" zh="经验值" />
            <Stat value={correct} ru="Верно" zh="答对" />
            <Stat value={Math.max(0, total - correct)} ru="Ошибок" zh="答错" />
          </div>
        ) : null}

        {answers.length > 0 ? (
          <div className="review-list" style={{ width: '100%', marginTop: 12, textAlign: 'left' }}>
            {answers.map((a, i) => {
              // Preview is unscored (final correctness). Review/exam count only
              // tasks that were right on the first attempt: a task that was
              // ever wrong is shown as "not scored".
              const counted = isPreview ? a.is_correct : a.is_correct && !a.ever_wrong
              return (
                <div
                  key={a.exercise_id || i}
                  className={`review-row ${counted ? 'review-row--ok' : 'review-row--bad'}`}
                >
                  <span className="review-row__idx">{i + 1}</span>
                  <span style={{ flex: 1 }}>
                    <span>{localizedField(a.prompt, locale) || '—'}</span>
                    {a.prompt?.zh ? (
                      <span className="bi__zh" lang="zh">
                        {a.prompt.zh}
                      </span>
                    ) : null}
                    {isReview && a.ever_wrong ? (
                      <span className="xs muted" style={{ display: 'block' }}>
                        <Bi ru="Не засчитано" zh="不计分" inline />
                      </span>
                    ) : null}
                  </span>
                  <span className="small">{counted ? '✓' : a.is_correct ? '—' : '✗'}</span>
                </div>
              )
            })}
          </div>
        ) : null}

        {module === 'preview' ? (
          <p className="xs muted" style={{ maxWidth: 440 }}>
            <Bi
              ru="Предварительное изучение завершено. Теперь можно посмотреть видеоурок и перейти к повторению."
              zh="课前预习已完成。接下来可以观看课程视频，然后进入课后复习。"
            />
          </p>
        ) : null}

        {isReview ? (
          <p className="xs muted" style={{ maxWidth: 460 }}>
            {score > 80
              ? locale === 'en'
                ? 'Review passed — the lesson test is now unlocked.'
                : 'Повторение пройдено — тест по уроку открыт.'
              : locale === 'en'
                ? 'To unlock the lesson test, raise your review score above 80.'
                : 'Чтобы открыть тест, поднимите балл за повторение выше 80.'}
            <span className="bi__zh" lang="zh" style={{ display: 'block' }}>
              {score > 80 ? '课后复习通过，已解锁测试。' : '请将课后复习模块的分数提高到80分以上哦！'}
            </span>
          </p>
        ) : null}

        {module === 'exam' ? (
          <p className="xs muted" style={{ maxWidth: 460 }}>
            {score >= 80
              ? locale === 'en'
                ? 'Exam passed — the next lesson is now unlocked.'
                : 'Экзамен сдан — следующий урок открыт.'
              : locale === 'en'
                ? 'To unlock the next lesson, score at least 80 on this exam.'
                : 'Чтобы открыть следующий урок, наберите не менее 80 баллов за экзамен.'}
            <span className="bi__zh" lang="zh" style={{ display: 'block' }}>
              {score >= 80 ? '考试通过，下一课已解锁。' : '需要将上一课的考试成绩达到80分以上哦！'}
            </span>
          </p>
        ) : null}

        <div className="row mt-4" style={{ justifyContent: 'center' }}>
          {onRepeat ? (
            <button type="button" className="btn btn--ghost" onClick={onRepeat}>
              <BtnLabel ru="Пройти ещё раз" zh="再练一次" />
            </button>
          ) : null}
          <button type="button" className="btn" onClick={onExit}>
            <BtnLabel ru="К уроку" zh="返回课程" />
          </button>
        </div>
      </div>
    </div>
  )
}
