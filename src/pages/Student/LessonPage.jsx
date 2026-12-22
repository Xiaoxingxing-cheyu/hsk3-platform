/** Lesson entry point: the three modules (preview / video / review + exam). */
import { Link, useParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useToast } from '../../components/common/Toast.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getCourse, getLesson, listExercises } from '../../services/supabase/courses.js'
import { listMyProgress } from '../../services/supabase/progress.js'
import { formatPercent, MODULE_LABELS } from '../../lib/format.js'
import { isLessonLocked, LESSON_LOCK_MESSAGE } from '../../lib/lessonAccess.js'
import { useLocale } from '../../i18n/index.jsx'

const MODULES = [
  {
    key: 'preview',
    icon: '🧩',
    tone: '',
    to: (id) => `/student/lessons/${id}/preview`,
    ru: 'Предварительное изучение',
    en: 'Pre-study',
    zh: '课前预习',
    descRu: 'Короткие задания: иероглиф, пиньинь, тон, слова, фразы и грамматика.',
    descEn: 'Short tasks: characters, pinyin, tones, vocabulary, phrases and grammar.',
    descZh: '短任务：汉字、拼音、声调、词汇、例句与语法。',
  },
  {
    key: 'video',
    icon: '🎬',
    tone: 'module-card__icon--blue',
    to: (id) => `/student/lessons/${id}/video`,
    ru: 'Видеоурок',
    en: 'Video lesson',
    zh: '课程视频',
    // Video is delivered by the teacher outside the platform (no player here).
    descRu: 'Видео предоставляет преподаватель — обратитесь к нему.',
    descEn: 'Your teacher provides the video — please ask them.',
    descZh: '视频由教师提供，请联系老师。',
  },
  {
    key: 'review',
    icon: '🎯',
    tone: 'module-card__icon--purple',
    to: (id) => `/student/lessons/${id}/review`,
    ru: 'Повторение',
    en: 'Review',
    zh: '课后复习',
    descRu: 'Полный набор упражнений с оценкой и сохранением результата.',
    descEn: 'Full exercise set with grading and saved results.',
    descZh: '完整题型练习，自动评分并保存成绩。',
  },
]

export function LessonPage() {
  const { lessonId } = useParams()
  const locale = useLocale()
  const toast = useToast()
  const desc = (m) => (locale === 'en' ? (m.descEn ?? m.descRu) : m.descRu)
  const { data, loading, error, reload } = useAsync(async () => {
    const lesson = await getLesson(lessonId)
    if (!lesson) return { lesson: null, course: null, progress: [], allProgress: [], counts: {} }
    const [course, progress, preview, review, exam] = await Promise.all([
      getCourse(lesson.course_id),
      listMyProgress(),
      listExercises(lessonId, 'preview', lesson.course?.level),
      listExercises(lessonId, 'review', lesson.course?.level),
      listExercises(lessonId, 'exam', lesson.course?.level),
    ])
    return {
      lesson,
      course,
      allProgress: progress,
      progress: progress.filter((p) => p.lesson_id === lessonId),
      counts: { preview: preview.length, review: review.length, exam: exam.length },
    }
  }, [lessonId])

  if (loading) return <LoadingScreen ru="Загружаем урок…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  const { lesson, course, progress, counts, allProgress } = data
  if (!lesson) {
    return (
      <EmptyState emoji="🔒" ru="Урок недоступен" zh="无法访问该课程">
        <p className="small muted">
          <Bi ru="Возможно, курс не назначен или урок скрыт." zh="课程可能未分配或内容未发布。" />
        </p>
      </EmptyState>
    )
  }

  if (isLessonLocked(lesson, course?.lessons ?? [], allProgress ?? progress)) {
    return (
      <div>
        <Link to={`/student/courses/${lesson.course_id}`} className="small">
          ← <Bi ru="К курсу" zh="返回课程" inline />
        </Link>
        <EmptyState
          emoji="🔒"
          ru={LESSON_LOCK_MESSAGE.ru}
          en={LESSON_LOCK_MESSAGE.en}
          zh={LESSON_LOCK_MESSAGE.zh}
        >
          <Link className="btn btn--ghost btn--sm" to={`/student/courses/${lesson.course_id}`}>
            <Bi ru="К курсу" zh="返回课程" />
          </Link>
        </EmptyState>
      </div>
    )
  }

  const byModule = progress.reduce((acc, p) => {
    acc[p.module] = p
    return acc
  }, {})

  // Unlock order: pre-study (all answers correct) -> review (score above 80)
  // -> lesson test.
  const previewDone = byModule.preview?.status === 'completed'
  const reviewRow = byModule.review
  const reviewPassed =
    reviewRow?.status === 'completed' && Number(reviewRow?.best_score ?? 0) > 80

  const previewLockMsg = locale === 'en'
    ? 'Please complete the pre-study first / 请先完成课前预习'
    : 'Сначала завершите предварительное изучение / 请先完成课前预习'
  const reviewScoreLockMsg = locale === 'en'
    ? 'Please raise your Review score above 80! / 请将课后复习模块的分数提高到80分以上哦！'
    : 'Пожалуйста, поднимите балл за повторение выше 80! / 请将课后复习模块的分数提高到80分以上哦！'
  const examEmpty = counts.exam === 0
  const examLocked = !reviewPassed || examEmpty
  const examLockMsg = !reviewPassed
    ? reviewScoreLockMsg
    : locale === 'en'
      ? 'There are no test tasks yet / 测试暂无题目'
      : 'В тесте пока нет заданий / 测试暂无题目'

  return (
    <div>
      <Link to={`/student/courses/${lesson.course_id}`} className="small">
        ← <Bi ru="К курсу" zh="返回课程" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <span className="badge">
          <Bi ru={`Урок ${lesson.ordinal}`} en={`Lesson ${lesson.ordinal}`} zh={`第 ${lesson.ordinal} 课`} inline />
        </span>
        <h1 style={{ marginTop: 8 }}>
          <Bi ru={lesson.title_ru} en={lesson.title_en} zh={lesson.title_zh} />
        </h1>
        {lesson.focus_hanzi ? (
          <p className="hanzi" style={{ fontSize: '1.6rem', color: 'var(--c-primary-dark)' }}>
            {lesson.focus_hanzi}
          </p>
        ) : null}
        {lesson.summary_ru || lesson.summary_en || lesson.summary_zh ? (
          <p>
            {locale === 'en' ? (lesson.summary_en ?? lesson.summary_ru) : lesson.summary_ru}
            {lesson.summary_zh ? (
              <>
                <br />
                <span className="bi__zh" lang="zh">
                  {lesson.summary_zh}
                </span>
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="module-grid">
        {MODULES.map((m) => {
          const st = byModule[m.key]
          const done = st?.status === 'completed'
          const pct = st?.completion_pct ?? 0
          const count = counts[m.key]
          const empty = m.key !== 'video' && count === 0
          const gated = m.key === 'review' && !previewDone

          const content = (
            <>
              <span className={`module-card__icon ${m.tone}`} aria-hidden="true">
                {m.icon}
              </span>
              <div>
                <div style={{ fontWeight: 800 }}>
                  <Bi ru={m.ru} en={m.en} zh={m.zh} />
                </div>
                <p className="xs muted" style={{ marginTop: 4 }}>
                  {desc(m)}
                </p>
                <p className="xs muted" lang="zh">
                  {m.descZh}
                </p>
              </div>
              <div className="module-card__status">
                <span>
                  {empty ? (
                    <Bi ru="Нет заданий" zh="暂无练习" inline />
                  ) : gated ? (
                    <Bi ru="Заблокировано" en="Locked" zh="未解锁" inline />
                  ) : done ? (
                    <Bi ru="Завершено" zh="已完成" inline />
                  ) : st ? (
                    <Bi ru="Продолжить" zh="继续" inline />
                  ) : (
                    <Bi ru="Начать" zh="开始" inline />
                  )}
                </span>
                <span>
                  {gated || m.key === 'video' || m.key === 'preview'
                    ? '—'
                    : done
                      ? formatPercent(st?.best_score ?? pct)
                      : `${pct}%`}
                </span>
              </div>
            </>
          )

          if (gated) {
            return (
              <button
                key={m.key}
                type="button"
                className={`module-card is-gated ${empty ? 'is-locked' : ''}`}
                title={previewLockMsg}
                onClick={() => toast.show(previewLockMsg)}
              >
                {content}
              </button>
            )
          }

          return (
            <Link
              key={m.key}
              to={m.to(lesson.id)}
              className={`module-card ${empty ? 'is-locked' : ''}`}
              aria-disabled={empty}
            >
              {content}
            </Link>
          )
        })}
      </div>

      <div className="card" style={{ marginTop: 24 }}>
        <div className="row row--between">
          <div>
            <strong>
              <Bi ru="Итоговый тест по уроку" zh="本课综合测试" />
            </strong>
            <p className="xs muted" style={{ marginTop: 4 }}>
              <Bi
                ru={`Комплексная проверка: ${counts.exam} заданий, оценка сохраняется для преподавателя.`}
                en={`Mixed check: ${counts.exam} tasks, the score is saved for your teacher.`}
                zh={`综合检测：${counts.exam} 题，成绩将保存供教师查看。`}
              />
            </p>
          </div>
          {examLocked ? (
            <button
              type="button"
              className="btn btn--secondary btn--sm is-locked"
              title={examLockMsg}
              onClick={() => toast.show(examLockMsg)}
            >
              <span className="btn__inner">
                <span>{locale === 'en' ? 'Start test' : 'Начать тест'}</span>
                <span className="bi__zh" lang="zh">
                  开始测试
                </span>
              </span>
            </button>
          ) : (
            <Link className="btn btn--secondary btn--sm" to={`/student/lessons/${lesson.id}/exam`}>
              <span className="btn__inner">
                <span>{locale === 'en' ? 'Start test' : 'Начать тест'}</span>
                <span className="bi__zh" lang="zh">
                  开始测试
                </span>
              </span>
            </Link>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="section-head" style={{ marginBottom: 8 }}>
          <h2 style={{ fontSize: 'var(--fs-lg)' }}>
            <Bi ru="Статус модулей" zh="模块状态" />
          </h2>
        </div>
        <div className="stack stack--sm">
          {['preview', 'video', 'review', 'exam'].map((m) => {
            const st = byModule[m]
            return (
              <div key={m} className="review-row">
                <span className={`review-row__idx ${st?.status === 'completed' ? 'review-row--ok' : ''}`}>
                  {st?.status === 'completed' ? '✓' : '·'}
                </span>
                <span style={{ flex: 1 }}>
                  <Bi
                    ru={MODULE_LABELS[m].ru}
                    en={MODULE_LABELS[m].en}
                    zh={MODULE_LABELS[m].zh}
                    inline
                  />
                </span>
                <span className="small muted">
                  {st ? (
                    m === 'preview' ? (
                      st.status === 'completed' ? (
                        '✓'
                      ) : (
                        '—'
                      )
                    ) : (
                      `${st.completion_pct}%`
                    )
                  ) : (
                    <Bi ru="не начато" zh="未开始" inline />
                  )}
                </span>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
