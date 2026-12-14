/**
 * Module B - video.
 *
 * The platform does NOT host video files (size/cost) and does not embed a
 * player. The lesson video is provided by the teacher outside the platform,
 * so this page is a short instruction card, localised per track.
 */
import { Link, useParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getLesson } from '../../services/supabase/courses.js'
import { useLocale } from '../../i18n/index.jsx'

const COPY = {
  ru: {
    badge: 'Модуль B',
    title: 'Видеоурок',
    cardTitle: 'Видео предоставляет преподаватель',
    cardZh: '视频由教师提供，请联系老师',
    body: 'Видео к этой теме выдаёт преподаватель. Напишите ему, чтобы получить ссылку — файлы видео на платформе не хранятся.',
    hint: 'Пока видео нет, можно сразу перейти к повторению.',
    review: 'Перейти к повторению',
    back: 'К уроку',
  },
  en: {
    badge: 'Module B',
    title: 'Video lesson',
    cardTitle: 'Your teacher provides the video',
    cardZh: '视频由教师提供，请联系老师',
    body: 'The video for this topic is shared by your teacher. Message them to get the link — video files are not stored on the platform.',
    hint: 'No video yet? You can go straight to the review.',
    review: 'Go to the review',
    back: 'Back to lesson',
  },
}

export function VideoPage() {
  const { lessonId } = useParams()
  const locale = useLocale()
  const copy = COPY[locale] ?? COPY.ru
  const { data: lesson, loading, error, reload } = useAsync(() => getLesson(lessonId), [lessonId])

  if (loading) return <LoadingScreen ru="Загружаем урок…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />
  if (!lesson) return <ErrorState message="Урок недоступен / 无法访问该课程" />

  return (
    <div>
      <Link to={`/student/lessons/${lessonId}`} className="small">
        ← <Bi ru={copy.back} zh="返回课程" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <span className="badge badge--blue">{copy.badge}</span>
        <h1 style={{ marginTop: 8 }}>
          <Bi ru={copy.title} en={copy.title} zh="课程视频" />
        </h1>
        <p>
          <Bi ru={lesson.title_ru} en={lesson.title_en} zh={lesson.title_zh} />
        </p>
      </div>

      <div className="card" style={{ maxWidth: 620 }}>
        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
          <span className="module-card__icon module-card__icon--blue" aria-hidden="true">
            🎬
          </span>
          <div>
            <div style={{ fontWeight: 800, fontSize: 'var(--fs-lg)' }}>{copy.cardTitle}</div>
            <div className="bi__zh" lang="zh" style={{ marginTop: 2 }}>
              {copy.cardZh}
            </div>
            <p className="small muted" style={{ marginTop: 12 }}>
              {copy.body}
            </p>
          </div>
        </div>

        <hr className="divider" />

        <p className="small" style={{ marginBottom: 16 }}>
          {copy.hint}
        </p>

        <Link className="btn" to={`/student/lessons/${lessonId}/review`}>
          <span className="btn__inner">
            <span>{copy.review}</span>
            <span className="bi__zh" lang="zh">
              进入课后复习
            </span>
          </span>
        </Link>
      </div>
    </div>
  )
}
