# Состояние проекта и следующие шаги / 项目状态与后续步骤

Дата фиксации: 2026-12-07. Проект **работает локально на реальном Supabase**.
Сессия разработки сохранена; этот файл нужен, чтобы продолжить с любого места.

---

## 1. Что уже сделано и проверено

| Компонент | Состояние |
| --- | --- |
| Supabase project | `qruuxrasxwdbzbzqmlhn` — Central EU (Frankfurt), PostgreSQL 17 |
| Миграции | применены (14 таблиц, RLS включён на всех) |
| Edge Functions | 4 задеплоены: `register-device`, `check-device`, `create-student`, `submit-exam` |
| Курс «学» | 1 курс, 1 урок, 32 задания, 32 ключа ответов |
| Преподаватель | создан (`teacher`), пароль — в конце `.env.local` |
| Frontend | React + Vite, собран, dev-сервер проверен |

Проверки (все зелёные на момент фиксации):

```
npm test            35/35   логика оценки + рендер
npm run test:db     34/34   встроенный PostgreSQL: RLS, лимит устройств, подсчёт баллов
npm run test:e2e    19/19   живой проект: вход, создание студента, 11 заданий, баллы, устройства
npm run verify      13/13   таблицы, функции, содержание, изоляция ключей
```

---

## 2. Как запустить заново

```powershell
cd C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform
npm run dev
```

- Компьютер: <http://localhost:5173>
- Телефон в той же Wi-Fi: `http://192.168.100.156:5173` (IP может измениться — смотрите вывод Vite)

Вход: единая страница `/login`, дальше роль определяет кабинет:
- преподаватель → `/teacher`
- студент → `/student`

Если `npm run dev` падает с `EPERM`/`EBUSY` — см. README, раздел «Устранение неполадок»
(в конфиге уже включён polling-режим для Windows).

---

## 3. Что осталось: деплой на Vercel (~15 минут)

1. Создать репозиторий и запушить (файл `.env.local` уже в `.gitignore`, секреты не уедут):

   ```powershell
   git init
   git add .
   git commit -m "HSK 3.0 platform: working MVP"
   git remote add origin <ваш-репозиторий>
   git push -u origin main
   ```

   > Git на этой машине не установлен. Установить: <https://git-scm.com/download/win>

2. <https://vercel.com/new> → Import репозитория.
   - Framework Preset: **Vite** (определится сам)
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variables (Production + Preview):
     - `VITE_SUPABASE_URL=https://qruuxrasxwdbzbzqmlhn.supabase.co`
     - `VITE_SUPABASE_ANON_KEY=` (из `.env.local`)
   - `service_role` и `SUPABASE_DB_URL` **не добавлять**.

3. После деплоя в Supabase → Authentication → URL Configuration:
   - Site URL: `https://<проект>.vercel.app`
   - Redirect URLs: добавить тот же адрес.

4. Ограничить CORS функций доменом Vercel:

   ```powershell
   npx supabase secrets set ALLOWED_ORIGINS="https://<проект>.vercel.app" `
     --project-ref qruuxrasxwdbzbzqmlhn
   ```

5. Проверить на телефоне: открыть ссылку Vercel, войти студентом, пройти урок.

`vercel.json` уже содержит SPA-rewrite и заголовки безопасности — править не нужно.

---

## 4. Что можно улучшить дальше

- **Видеомодуль**: сейчас заглушка. Вставить iframe внешнего плеера в
  `src/pages/Student/VideoPage.jsx`; в БД уже есть `lesson_contents.video` (jsonb).
- **Аудирование без утечки текста**: сейчас озвучка идёт через браузерный синтез, поэтому
  текст озвучки приходит в публичном payload. Для строгой модели — предзаписанные
  аудиофайлы в Storage + подписанные URL.
- **Редактор контента** для преподавателя вместо JSON + `npm run seed`.
- **Уровни HSK 2–6**: добавить JSON-файлы в `supabase/seed/lessons/`, запустить seed.
- **Rate limiting** на Edge Functions перед публичным запуском.

---

## 5. Где что лежит

| Что | Где |
| --- | --- |
| Секреты (URL, ключи, пароль БД) | `.env.local` (в `.gitignore`, в конец дописан пароль преподавателя) |
| Схема БД | `supabase/migrations/0001…0003_*.sql` |
| Edge Functions | `supabase/functions/{register-device,check-device,create-student,submit-exam}` |
| Содержание курса | `supabase/seed/lessons/hsk1-lesson-01-xue.json` |
| Скрипты обслуживания | `scripts/` (`seed`, `db:migrate`, `check:keys`, `verify`, `test:db`, `test:e2e`, `create-teacher`) |
| Документация | `README.md` (архитектура и безопасность), `DEPLOYMENT.md` (пошаговый деплой) |

---

## 6. Безопасность: что сделать при следующем входе

- [ ] При желании отозвать токен `hsk3-deploy` (Dashboard → Account → Access Tokens).
      Он нужен был только для деплоя функций; истекает через 7 дней.
- [ ] Убедиться, что `.env.local` не попал в Git (`git status` не должен его показывать).
- [ ] После деплоя на Vercel — выставить `ALLOWED_ORIGINS` (пункт 3.4).
- [ ] Пароль преподавателя сменить на свой, когда платформа пойдёт в реальную работу
      (или создать нового преподавателя через `npm run create-teacher`).

---

## 7. Прогон перед деплоем — 2026-12-08

Полная регрессия перед публикацией: **найдено 2 реальных бага и 4 дефекта UI**.

### Исправленные баги

1. **Вечная загрузка профиля после F5** (страшный, ломал всю навигацию).
   `AuthProvider` держал `bootedRef`, чтобы «запуститься один раз». В React StrictMode
   первый эффект отменяется (cleanup ставит `cancelled = true`), а повторный запуск
   блокируется тем же флагом — результат первого запроса выбрасывался, `status`
   навсегда оставался `boot`. Убрали guard: двойной bootstrap безопасен
   (`register-device` идемпотентен).
2. **409 ATTEMPT_CLOSED на каждом ответе**.
   StrictMode дважды монтировал тренажёр → два `submit-exam start` → второй помечал
   первую попытку `abandoned`, а клиент держал её id. Исправлено миграцией
   `0004_resume_attempt.sql`: незавершённая попытка **продолжается**, создание и
   продолжение сериализованы advisory-lock'ом. Бонус: F5 посреди занятия больше не
   теряет прогресс.

### Исправленные дефекты UI

- китайские подписи в зелёном hero были почти нечитаемы (тёмно-серый на зелёном);
- «1 уроков» → правильные формы (1 урок / 2 урока / 5 уроков);
- русское и китайское предложения слипались в один абзац на странице урока/курса;
- кнопка «Выйти» обрезалась в мобильной шапке;
- «12 коротких заданий» → 14 (по факту 14 задач в предпросмотре);
- тесты зависели от локального `.env.local` — теперь `test.env` изолирует их.

### Результаты прогона

```
npm run build           OK (dist 532 kB / gzip 151 kB)
npm test                35/35
npm run test:db         36/36   (+2: миграция 0004 и проверка resume)
npm run test:e2e        19/19
npm run test:browser    21/21   Chrome, скриншоты в .tmp/shots/
npm run verify          13/13
```

Состояние данных на конец прогона: 1 преподаватель (`teacher`), 1 студент
(`ivanov01` — создан вручную, не удалять), 1 курс, 1 урок, 32 задания, 32 ключа.
Тестовые студенты удаляются автоматически.

Осталось только: деплой на Vercel (раздел 3 этого файла).

---

## 8. Деплой выполнен — 2026-12-08

| Что | Значение |
| --- | --- |
| Сайт | <https://hsk3-platform.netlify.app> |
| Хостинг | Netlify (Free), автодеплой из GitHub при каждом `git push` в `main` |
| Репозиторий | <https://github.com/Xiaoxingxing-cheyu/hsk3-platform> (private) |
| Supabase | проект `qruuxrasxwdbzbzqmlhn`, Frankfurt |

Vercel отклонил вход («Your account requires further verification»), поэтому площадка —
Netlify. Код от этого не изменился: `vercel.json` и `public/_redirects` остались в
репозитории, переезд на Vercel/Cloudflare займёт 5 минут.

### Выполненные настройки после деплоя

- `ALLOWED_ORIGINS` в Edge Functions = `https://hsk3-platform.netlify.app,http://localhost:5173`
  (проверено: чужой Origin получает ACAO чужого домена → браузер блокирует запрос);
- Supabase Auth: `site_url` → адрес Netlify, `uri_allow_list` включает домен и localhost;
- **`disable_signup = true`** — самостоятельная регистрация закрыта (иначе любой мог бы
  создать аккаунт через публичный anon key);
- Netlify «Project visibility» переключён с Private на **Public** — без этого снаружи
  возвращался `401 Login Redirect`.

### Проверка после деплоя

```powershell
$env:SMOKE_BASE_URL="https://hsk3-platform.netlify.app"; npm run test:browser
```

Результат: **21/21** — вход преподавателя, создание студента через форму, курс → урок →
тренажёр, серверная проверка ответа, мобильный вид 390px, защита ролей, ноль ошибок в
консоли. Прогон повторили дважды: сразу после деплоя и после ужесточения CORS/Auth.

### Как обновить сайт

```powershell
git add .
git commit -m "..." 
git push          # Netlify пересоберёт автоматически (~1 мин)
```

Функции Supabase деплоятся отдельно (`npx supabase functions deploy <name> --project-ref ... --yes`),
миграции — `npm run db:migrate`.

---

## 9. Пауза 2026-12-08 → продолжение работы

Состояние на момент паузы:

```
Сайт        https://hsk3-platform.netlify.app        HTTP 200
Git         main == origin/main == 1e29bb8           рабочее дерево чистое
Локально    dev-сервер остановлен
Данные      1 преподаватель, 1 студент (ivanov01), 1 курс, 32 задания
```

### Как продолжить завтра

```powershell
cd C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform
npm run dev            # http://localhost:5173
npm run verify         # убедиться, что облако на месте
```

Напоминание: `git` установлен, но **не в PATH у новых процессов** этой сессии —
используйте `"C:\Program Files\Git\cmd\git.exe"` или откройте новый терминал.

### Что можно делать дальше (по приоритету)

1. **Видеомодуль** — вставить внешний плеер в `src/pages/Student/VideoPage.jsx`;
   метаданные уже есть в `lesson_contents.video` (jsonb). Не заливать видео в Storage.
2. **Расширить контент** — превратить урок «学» в полноценный юнит: диалог, новые
   иероглифы, 30–40 заданий. Формат и проверка: `npm run content:check`.
3. **Редактор контента** для преподавателя вместо JSON + seed.
4. **Аудио без утечки текста** — предзаписанные файлы в Storage + подписанные ссылки
   вместо браузерного TTS.
5. **Аналитика для преподавателя** — тепловая карта ошибок по заданиям.
6. **Свой домен** — Netlify → Domain management, HTTPS автоматически; затем обновить
   `ALLOWED_ORIGINS` и Supabase `site_url`.
7. **PWA / офлайн** — актуально для слабого интернета в Бишкеке.

### Не забыть

- [ ] Сменить пароль преподавателя перед реальным запуском группы.
- [ ] Отозвать Supabase PAT (`hsk3-access`/`hsk3-deploy`), когда деплой функций больше
      не нужен: Dashboard → Account → Access Tokens.
- [ ] Если студент «потерял» устройство — преподаватель → «Устройства» → сброс.
- [ ] `.tmp/qr-login.png`, `.tmp/qr-teacher.png` — просто артефакты для телефона,
      в git не попадают (каталог `.tmp/` игнорируется).

---

## 10. Следующая версия (v0.2.0): два входа — RU и EN

Требование: два отдельных адреса для студентов (русскоязычные / англоязычные),
**один и тот же набор заданий**, преподавательский кабинет без изменений.

Полный проект решения — в **[REVISION-PLAN.md](./REVISION-PLAN.md)**. Кратко:

- контент не дублируется: одни и те же строки в БД + многоязычные поля
  (`prompt.ru` / `prompt.en`), ответы общие;
- адреса: `/ru/login` и `/en/login` (basename в React Router — существующие ссылки
  менять не нужно);
- миграция `0005`: `profiles.locale` и `exercise_keys.explanation_en`;
- интерфейс: словари `ru`/`en` вместо инлайн-строк, китайский всегда второй строкой;
- преподаватель видит колонку «трек» (RU/EN), чтобы понимать, откуда студент.

Перед стартом нужны ответы на 4 вопроса из раздела 8 плана (в первую очередь —
кто даёт английские формулировки для нового учебника).

---

## 11. Сделано 2026-12-12/13: каркас двух треков

Реализовано (без нового учебника — он ещё не загружен):

| Что | Как |
| --- | --- |
| Маршруты `/ru` и `/en` | `detectRoute()` + `basename` в React Router; существующие ссылки не менялись |
| Переключение языка | `<Bi ru zh en>` берёт английский из `src/i18n/en.js` по русской строке-ключу |
| Словарь | **186/186** строк переведены, `npm run i18n:check` падает при пробеле |
| Динамические строки | приветствие, серия, средний балл, «Отвечено N из M», фидбек, названия кнопок — явный `en` |
| Навигация | меню, роли, нижние табы переведены через `t()` |
| Видеомодуль | плеер убран: карточка «видео предоставляет преподаватель» (RU/EN) |
| БД | миграция `0005`: `profiles.locale`, `exercise_keys.explanation_en` |
| Трек студента | `register-device` пишет локаль; в списке студентов появляется бейдж RU/EN |
| Очистка контента | `npm run content:purge -- --yes` (пробный запуск без флага) |

Проверено:

```
npm run build         OK
npm test              35/35
npm run test:db       37/37   (включая миграцию 0005)
npm run i18n:check    186/186
npm run test:browser  RU 22/22, EN 23/23
```

### Что осталось до полного переключения

1. **Контент нового учебника** — загрузить JSON, добавить в него `en`-поля
   (`prompt.en`, `explanation_en`); сейчас задания ещё на русском в обоих треках.
2. **Названия курсов/уроков** пока берутся из `title_ru`. Для EN-трека нужны
   `courses.title_en` / `lessons.title_en` — добавим миграцией вместе с импортом.
3. **Проверить русский перевод** новых текстов (20 выборочных строк) — как договорились.
4. После импорта: `npm run content:check` → `npm run seed` → браузерный тест обоих треков.

### Команды, добавленные в этой итерации

```powershell
npm run i18n:check
npm run content:purge            # пробный прогон
npm run content:purge -- --yes   # реальная очистка
```
