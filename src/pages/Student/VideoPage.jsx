/**
 * Module B - video placeholder.
 * Videos are intentionally NOT uploaded to Supabase Storage (size/cost).
 * The frame below is where a hosted player (e.g. Kinescope / VK Video /
 * YouTube unlisted) will be embedded later.
 */
import { Link, useParams } from 'react-router-dom'
import { Bi } from '../../components/common/Bi.jsx'
import { ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { getLesson } from '../../services/supabase/courses.js'

export function VideoPage() {
  const { lessonId } = useParams()
  const { data: lesson, loading, error, reload } = useAsync(() => getLesson(lessonId), [lessonId])

  if (loading) return <LoadingScreen ru="Загружаем урок…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />
  if (!lesson) return <ErrorState message="Урок недоступен / 无法访问该课程" />

  return (
    <div>
      <Link to={`/student/lessons/${lessonId}`} className="small">
        ← <Bi ru="К уроку" zh="返回课程" inline />
      </Link>

      <div className="page-head" style={{ marginTop: 12 }}>
        <span className="badge badge--blue">
          <Bi ru="Модуль B" zh="模块 B" inline />
        </span>
        <h1 style={{ marginTop: 8 }}>
          <Bi ru="Видеоурок" zh="课程视频" />
        </h1>
        <p>
          <Bi ru={lesson.title_ru} zh={lesson.title_zh} />
        </p>
      </div>

      <div className="video-frame">
        <div className="video-frame__play" aria-hidden="true">
          ▶
        </div>
        <strong>
          <Bi ru="Видео будет добавлено позже" zh="视频将在后续添加" />
        </strong>
        <p className="small" style={{ color: 'rgba(255,255,255,0.75)', maxWidth: 420 }}>
          <Bi
            ru="Преподаватель сможет прикрепить ссылку на видеоурок. Большие файлы не хранятся в Supabase Storage."
            zh="教师可在此绑定视频链接。大文件不会存放在 Supabase Storage 中。"
          />
        </p>
      </div>

      <div className="alert alert--info" style={{ marginTop: 20 }}>
        <span className="alert__icon">🎬</span>
        <div className="small">
          <div>
            Запланировано: встраиваемый плеер, заметки к таймкодам, отметка «просмотрено» и автоматическое
            открытие модуля повторения.
          </div>
          <div className="bi__zh" lang="zh">
            后续规划：嵌入式播放器、时间点笔记、观看完成标记，以及自动解锁课后复习。
          </div>
        </div>
      </div>

      <Link className="btn btn--ghost" to={`/student/lessons/${lessonId}/review`}>
        <span className="btn__inner">
          <span>Перейти к повторению</span>
          <span className="bi__zh" lang="zh">
            进入课后复习
          </span>
        </span>
      </Link>
    </div>
  )
}
