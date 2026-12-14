/** Teacher: course catalogue (read-only in v1, content is data-driven). */
import { Bi } from '../../components/common/Bi.jsx'
import { EmptyState, ErrorState, LoadingScreen } from '../../components/common/States.jsx'
import { useAsync } from '../../features/common/useAsync.js'
import { listAllCourses } from '../../services/supabase/teacher.js'
import { pluralRu , pluralEn} from '../../lib/format.js'
import { useLocale } from '../../i18n/index.jsx'

export function TeacherCoursesPage() {
  const locale = useLocale()
  const { data: courses, loading, error, reload } = useAsync(() => listAllCourses(), [])

  if (loading) return <LoadingScreen ru="Загружаем курсы…" zh="正在加载课程…" />
  if (error) return <ErrorState message={error.message} onRetry={reload} />

  return (
    <div>
      <div className="page-head">
        <h1>
          <Bi ru="Курсы и содержание" zh="课程管理" />
        </h1>
        <p>
          <Bi
            ru="Курсы хранятся в базе данных и загружаются из JSON. Редактор контента появится позже."
            zh="课程内容存储在数据库中，由 JSON 导入。可视化编辑器将在后续提供。"
          />
        </p>
      </div>

      {courses.length === 0 ? (
        <EmptyState emoji="📚" ru="Курсов пока нет" zh="暂无课程">
          <p className="small muted" style={{ maxWidth: 460 }}>
            <Bi
              ru="Загрузите пример курса командой npm run seed после настройки Supabase."
              zh="配置 Supabase 后，运行 npm run seed 导入示例课程。"
            />
          </p>
        </EmptyState>
      ) : (
        <div className="grid grid--2">
          {courses.map((c) => (
            <div key={c.id} className="card">
              <div className="row row--between" style={{ marginBottom: 8 }}>
                <span className="badge">
                  <Bi ru={`HSK ${c.level}`} zh={`HSK ${c.level}级`} inline />
                </span>
                <span className={`badge ${c.is_published ? '' : 'badge--muted'}`}>
                  {c.is_published ? <Bi ru="опубликован" zh="已发布" inline /> : <Bi ru="черновик" zh="草稿" inline />}
                </span>
              </div>
              <div className="card__title">
                <Bi ru={c.title_ru} en={c.title_en} zh={c.title_zh} />
              </div>
              {(locale === 'en' ? c.subtitle_en : c.subtitle_ru ?? c.subtitle_en) ? (
                <p className="card__muted">
                  {locale === 'en' ? (c.subtitle_en ?? c.subtitle_ru) : c.subtitle_ru}
                </p>
              ) : null}
              <div className="row" style={{ marginTop: 12, gap: 6 }}>
                <span className="badge badge--muted">{c.code}</span>
                <span className="badge badge--muted">
                  {c.lesson_count} <Bi ru={pluralRu(c.lesson_count, 'урок', 'урока', 'уроков')} en={pluralEn(c.lesson_count, 'lesson')} zh="课" inline />
                </span>
                {c.textbook ? <span className="badge badge--muted">{c.textbook}</span> : null}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card" style={{ marginTop: 24 }}>
        <h3 style={{ fontSize: 'var(--fs-lg)', marginBottom: 8 }}>
          <Bi ru="Как обновлять содержание" zh="如何更新课程内容" />
        </h3>
        <ol className="small muted" style={{ paddingLeft: 20, listStyle: 'decimal' }}>
          <li>
            {locale === 'en' ? 'Edit the JSON in ' : 'Отредактируйте JSON в '}
            <code>supabase/seed/lessons/*.json</code>.
          </li>
          <li>
            {locale === 'en' ? 'Run ' : 'Выполните '}
            <code>npm run seed</code>
            {locale === 'en'
              ? ' — the data is updated idempotently.'
              : ' — данные обновятся идемпотентно.'}
          </li>
          <li>
            {locale === 'en'
              ? 'Correct answers go into the protected table '
              : 'Правильные ответы попадают в защищённую таблицу '}
            <code>exercise_keys</code>
            {locale === 'en' ? ' and are not available to students.' : ' и недоступны студентам.'}
          </li>
        </ol>
        <p className="xs muted" style={{ marginTop: 8 }}>
          <Bi
            ru="После изменения содержания уроков попросите студентов обновить страницу."
            zh="更新内容后，学生刷新页面即可看到新内容。"
          />
        </p>
      </div>
    </div>
  )
}
