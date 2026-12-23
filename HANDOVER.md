# Состояние проекта и следующие шаги / 项目状态与后续步骤

> 📄 **Актуальный обзор проекта для владельца (китайский, редактируемый Markdown):** [PROJECT_SUMMARY.md](PROJECT_SUMMARY.md)
> **Правило сопровождения:** при каждом сохранении прогресса (перед коммитом/передачей) синхронизировать `PROJECT_SUMMARY.md` и этот `HANDOVER.md`.
> В `PROJECT_SUMMARY.md` также собраны ссылки на код, ключевые файлы и панель Supabase.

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

---

## 12. Пауза 2026-12-13 → понедельник (новый учебник)

### Состояние на паузу

```
Сайт          https://hsk3-platform.netlify.app
              /ru/login  /en/login  /teacher     все 200
Git           main = e8bd788 + 1 локальный коммит (тест устройства)
Данные        1 преподаватель, 1 студент (ivanov01), 1 курс «学», 32 задания
Дев-сервер    остановлен
```

Проверки на момент паузы:

```
npm test              35/35
npm run test:db       37/37
npm run test:e2e      19/19   (включая квоту 2 устройства МЕЖДУ треками)
npm run test:browser  RU 22/22, EN 23/23
npm run i18n:check    186/186
```

### Перед уходом

- [ ] `git push` — отправить локальный коммит (тест квоты устройств).

### План на понедельник

1. Вы присылаете учебник (фото / PDF / текст).
2. Я:
   - `npm run content:purge -- --yes` — очищаю старое содержание;
   - разбираю учебник в JSON: `prompt.ru` + `prompt.en` + `prompt.zh`, ответы, объяснения;
   - `npm run content:check` — валидация (ответы, опции, типы);
   - миграция `0006` — `courses.title_en`, `lessons.title_en`;
   - `npm run seed`;
   - прогон обоих треков в браузере + деплой;
   - отдаю вам 20 выборочных строк для проверки русского перевода.

### Что учесть

- Русский текст новая программа берёт из моего перевода английского — нужна ваша
  выборочная проверка (термины: пиньинь, тон, счётное слово).
- Английский берётся из учебника как есть.
- Структура остаётся: урок → предпросмотр / видео (текст-заглушка) / повторение + тест.
- Если в учебнике другая структура (диалоги, письмо, культура) — скажите заранее,
  чтобы заложить это в модель данных, а не переделывать после.

---

## 14. Первый урок нового учебника импортирован — 2026-12-14/15

Учебник: **New HSK Course 1 (新HSK教程 1)**, урок 1 «AI小语，你好！».

### Что сделано

| Что | Значение |
| --- | --- |
| Содержание | `supabase/seed/lessons/new-hsk1-lesson-01.json` — 1 курс, 1 урок |
| Заданий | **54**: предпросмотр 28, повторение 16, экзамен 10 |
| Двуязычие контента | `prompt.ru` + `prompt.en` + `prompt.zh`; варианты с `text_ru`/`text_en`; переводы с `accepted_ru`/`accepted_en` (для `input_mode: native`) |
| Диалоги | новый блок `prompt.dialogue` (реплики с pinyin и переводом) в карточке `intro` |
| БД | миграция `0006_content_i18n.sql` — `title_en`/`subtitle_en`/`description_en`, `summary_en` |
| Старое содержание | удалено (`content:purge`), старое `hsk1-lesson-01-xue.json` удалено из репозитория |
| Функция `submit-exam` | ждёт деплоя (см. ниже): объяснения `explanation_en`, локаль в оценке |

### Изменения кода

- `grading.ts` / `submit-exam`: `gradeAnswer(..., locale)`; принимает `accepted_ru`/`accepted_en`
  для `native`-переводов; отдаёт `explanation_en`; `display` собирается на языке трека.
- `exercises/index.jsx`: `optionLabel()` для вариантов, трёхъязычные подсказки,
  приветствие/реплики диалогов, тон-названия на EN.
- Страницы ученика читают `title_en`/`summary_en`/`subtitle_en`.
- `validate-content.mjs`: требует `prompt.en`, проверяет `accepted_ru/en` у `native`.
- `e2e-test.mjs`: ищет курс `new-hsk1`; понимает локализованные ответы.
- `browser-smoke.mjs`: пропускает серию вводных карточек перед первым заданием.
- Добавлены 6 тестов градиента для двух треков (всего 41).

### Проверки на момент паузы

```
npm run build         OK
npm test              41/41
npm run test:db       38/38
npm run content:check 54 задания, ошибок нет
npm run i18n:check    188/188
npm run test:browser  RU 22/22, EN 23/23   (новый урок, локально)
npm run test:e2e      24/24   (живой проект: 20 заданий 100%, EN/RU переводы, explanation_en)
npm run verify        13/13
```

### Осталось одно действие

**`git push`** → Netlify пересоберёт фронтенд (контент в БД уже новый,
`submit-exam` уже задеплоен с поддержкой EN).

После push стоит прогнать:

```powershell
$env:SMOKE_BASE_URL="https://hsk3-platform.netlify.app/en"; npm run test:browser
$env:SMOKE_BASE_URL="https://hsk3-platform.netlify.app/ru"; npm run test:browser
```

### Что нового в уроке 1

- 3 диалога (课文 1–3) с pinyin и переводом (блок `prompt.dialogue`);
- 12 новых слов + имя собственное 王老师;
- грамматика: вежливое 您, суффикс множественного 们, 你们 / 你 / 您;
- скороговорка на четыре тона (mā má mǎ mà);
- 54 задания: предпросмотр 28 (20 оцениваемых + 8 карточек), повторение 16, экзамен 10.
- Переводы: английский взят из учебника, русский — мой перевод с английского
  (владелец проверяет выборочно).

### Демо-доступ

Курс `new-hsk1` назначен студенту `ivanov01` (его пароль знает владелец).
Преподаватель: `teacher` / `HSK3teacher2026x7Kq`.

---

## 15. Доработки по списку владельца (15–16.12.2026) — готово локально, НЕ запушено

Изменения **закоммичены локально, НЕ запушены** → на Netlify пока старая версия
фронта. Контент в БД уже пере-залит (обновлены тексты input-заданий).
Деплой Edge Functions в эту итерацию не требовался (менялся только фронт).

### Что реализовано

1. **Разделение языков на треках.** Убраны перекрёстные языки: английский трек
   больше не показывает русские значения слов (карточки/диалоги), русский не
   показывает английские. Результаты (`ResultScreen`) берут prompt на языке трека.
   Локализованы учительские страницы, логин, ошибки Auth, 404, профиль, device-limit,
   `StudentSelect`, ошибки `AuthProvider`. Приветствие и shell на английском треке
   показывают username, если `display_name` кириллический (демо-учитель «Преподаватель»).
   Аудит: `npm run test:locale` → 0 находок.
2. **Ретраи по ошибке (все типы заданий).** Первая ошибка: фидбэк «Try again»,
   правильный ответ/пояснение скрыты; «Continue» → та же задача, цвета/ответ очищены.
   Вторая ошибка: показывается правильный ответ + пояснение; «Continue» → дальше,
   задача добавляется в конец очереди с баннером «让我们再看一下之前做错的题目吧».
   В очереди задача повторяется, пока не будет отвечена верно. Счётчик/прогресс
   учитывают очередь, сервер считает только 20 уникальных заданий (проверено).
3. **Аудио.** Клик по кнопке 🔊 = play, повторный клик = stop. «Continue»/смена
   карточки/уход со страницы останавливает синтез (`stopSpeaking()`).
   Диалог-«play all» тоже переключается и останавливается при смене интро-карточки.
4. **Continue после ошибки** возвращает в ту же задачу (см. п.2).
5. **Промпты ввода.** Для `hanzi`/`pinyin` текст заданий в JSON изменён на
   «请用输入法输入…» / «Type … with your input method» / «Введите … с помощью клавиатуры»,
   плейсхолдер hanzi — «用输入法输入汉字». Пере-залинковано через `npm run seed`.
   Логика ретраев применяется ко всем input-задачам.
6. **Порядок слов** — та же логика ретраев (общий `ExerciseRunner`).
7. **Краш в конце занятия** — причина: в `SpeechExercise` cleanup вызывал
   `stopRef.current?.()`, а `startRecognition()` возвращает объект `{stop}`.
   Исправлено на `stopRef.current?.stop?.()`. Полный прогон всех 29 показов
   (28 + одно возвращённое) прошёл без ErrorBoundary.

### Проверки на 16.12.2026

```
npm run build          OK
npm test               41/41
npm run test:db        38/38
npm run content:check  54 задания, OK
npm run i18n:check     217 переводов, без перевода 0, лишних 0
npm run test:e2e       24/24 (живой проект; теперь освобождает устройство учителя)
npm run test:browser   EN 27/27, RU 26/26
npm run test:flow      failures=0 (аудио, ошибка×2, очередь, баннер, input-method,
                       результат 100%, 20/20, запись в БД, RU-карточка)
npm run test:locale    findings=0 (EN/RU: teacher, student, login, preview/review/exam)
```

`i18n:check` теперь сканирует также `hint="..."` и `titleRu="..."`.
E2E-скрипт в конце освобождает слот устройства учителя (лимит 5), чтобы частые
прогоны не упирались в лимит. Слоты учителя, занятые прошлыми прогонами, очищены
(при следующем входе браузер учителя привяжется заново).

### Что осталось

1. `git push` → Netlify пересоберёт фронт, затем прогнать `test:browser`/`test:locale`
   уже по прод-URL (сейчас прод — старая версия без ретраев/аудио-фиксов).
2. Владелец решает вопрос оценки: сейчас при финале всегда 100% (все ошибки
   исправляются до завершения). Возможное дополнение — «первая попытка»/число ошибок.
3. Токен Supabase всё ещё в `.env.local` (7 дней) — после всех деплоев отозвать.
4. Следующий урок / картинки — когда владелец пришлёт материалы.

### Полезные команды

```powershell
cd C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform
npm run dev                     # Vite на http://127.0.0.1:5173 (нужно полное право на esbuild)
npm run seed                    # после правок JSON
npm run test:flow               # полный сценарный тест (создаёт/удаляет студента)
npm run test:locale             # скан кросс-языка EN/RU
npm run test:browser            # дымовой тест (SMOKE_BASE_URL=...)
npm run test:e2e                # живой проект (нужны service_role и Chrome)
```

Для `test:flow` / `test:locale` нужен запущенный dev-сервер (или переменная
`E2E_BASE_URL`/`SMOKE_BASE_URL`).

Тестовые аккаунты удалены; в БД остались только `teacher` и `ivanov01`.
`student_courses` = 1 запись (ivanov01 → new-hsk1). Активных тестовых устройств
учителя нет.

---

## 16. Локальный предпросмотр перед релизом — 16.12.2026

Цель: каждый раз перед публикацией проверять функциональность локально, не тратя
credits Netlify (каждый production-деплой = 15 credits; 16.12.2026 оставалось 150,
т.е. около 10 деплоев, сброс 08.01.2027).

### Как пользоваться

- `npm run local` — `vite build` + `vite preview` на <http://localhost:4173>,
  браузер открывается на `/ru/login`, печатаются LAN-адреса для телефона.
  Это не деплой и не расходует Netlify credits.
- `start-local.bat` — то же самое двойным кликом (без терминала).
- `npm run local:reset` / `reset-test-student.bat` — сбросить прогресс, попытки,
  XP, streak и устройства тестового ученика.
- QA-ученик: **`qa_local` / `QAlocal2026!`** (курс `new-hsk1` назначен).
  Это расходный аккаунт для локальных тестов; настоящие ученики — отдельно.
- Предпросмотр использует **тот же Supabase**, что и прод (`.env.local`), поэтому
  изменения прогресса студентов реальны. Для проверки лучше QA-ученик.

### Что изменено в коде

- `scripts/local-preview.mjs` и `scripts/local-qa.mjs`; npm-скрипты `local`, `local:reset`.
- `supabase/functions/_shared/http.ts`: CORS пускает локальные origin
  (`localhost`/`127.0.0.1`/частные LAN-адреса), при этом прод-домен остаётся
  в `ALLOWED_ORIGINS`; посторонние домены по-прежнему не допускаются.
  **Функции уже передеплоены** (check-device, create-student, register-device,
  submit-exam) — вход с локального предпросмотра работает и с ПК, и с телефона.
  Деплой функций Supabase не расходует Netlify credits.
- README: раздел 2.1 + команды в таблице.

### Проверки

- локальный предпросмотр: вход QA-ученика, курс → урок → preview, выход;
  `npm run test:flow` против `http://127.0.0.1:4173` → failures=0;
- живой прод после деплоя функций: `test:e2e` 24/24, `test:browser` EN 27/27;
- CORS-проверка: 127.0.0.1/localhost/192.168.x.x:4173 и прод-домен разрешены,
  посторонний `https://evil.example.com` получает только прод-заголовок.

### Важно про Netlify

- Free credit-план: 300 credits/мес, 15 credits за успешный production-деплой;
  неудачные деплои и rollback бесплатны; preview/branch — 0 credits.
- Текущая квота (16.12.2026): 150 credits, цикл 08.12.2026–07.01.2027,
  сброс 08.01.2027; ~10 деплоев (с учётом трафика меньше).
- Пушить документацию/скрипты/только-Supabase-изменения имеет смысл вместе со
  следующим фронтенд-релизом (или с `[skip netlify]`), чтобы не тратить 15 credits.
- Edge Functions на Supabase уже задеплоены, отдельный Netlify-деплой для них не нужен.

---

## 17. Правила оценивания по модулям (17.12.2026) — фронт локально, НЕ запушен

Сделано по списку владельца:

1. **Matching.** Выбор можно начинать с любой стороны; повторный клик по выбранному
   снимает выбор, клик по составленной паре (слева или справа) отменяет пару.
2. **Предпросмотр.** Без баллов: XP не начисляется, в результате нет %/XP,
   в карточке урока проценты скрыты. Модуль завершён только если все итоговые
   ответы верны. Логика ошибок/очереди осталась прежней.
3. **Повторение.** Логика ошибок и очереди прежняя, но вопрос, где была ошибка,
   больше не даёт баллов и XP (в т.ч. при переделке). Балл модуля = доля вопросов,
   отвеченных верно с первой попытки. Порог прохождения **> 80**: 4/5 = 80 —
   не пройдено, 5/5 = 100 — пройдено. В результате такие вопросы помечены
   «Не засчитано».
4. **Тест.** Неверный ответ: только «Incorrect / 回答错误», без правильного ответа,
   пояснения и без подсветки правильного варианта; «Continue» сразу к следующему
   вопросу, без повтора и без очереди. Ошибка не даёт баллов. Итог = доля верных
   с первой попытки.
5. **Доступ к тесту.** Только если `review.status = completed` и
   `review.best_score > 80`. Иначе при клике — сообщение
   «请将课后复习模块的分数提高到80分以上哦！» (RU: «Пожалуйста, поднимите балл
   за повторение выше 80!», EN: «Please raise your Review score above 80!»).
   Прямой URL `/exam` тоже заблокирован с этим текстом.
6. **БД и функции** (уже применено в облаке):
   - миграция `0007_module_scoring.sql`: колонка `exercise_answers.ever_wrong`,
     новая `app_finalize_attempt` (пороги/подсчёт по модулям);
   - `submit-exam`: `grade` возвращает `ever_wrong`, начисляет `points_awarded`
     только за первую попытку (review/exam) и 0 для preview; `finalize` отдаёт
     итог по новым правилам.
   **Важно:** бэкенд общий с продом, а прод-фронт ещё старый (не запушен).
   Поэтому проверить локально и как можно скорее запушить фронт, иначе старый
   интерфейс будет работать с новыми правилами частично.
7. **Тесты (17.12.2026):**
   ```
   build OK · unit 41/41 · test:db 44/44 · test:e2e 26/26
   browser smoke EN 27/27 · RU 26/26 · test:flow failures=0
   test:rules failures=0 · test:locale findings=0
   ```
   - `test:flow`: предпросмотр без оценки/XP, снятие пары с обеих сторон,
     очередь/баннер, запись результата.
   - `test:rules`: порог повторения 75/90 и текст блокировки, deep-link,
     тест: ошибка → «Incorrect» → сразу следующий вопрос, итог 9/10 = 90%,
     ошибка = 0 баллов.

### Локальная проверка

- `start-local.bat` (или `npm run local`) → <http://localhost:4173/ru/login>
  и `/en/login`; предпросмотр уже может быть запущен.
- QA-ученик: `qa_local` / `QAlocal2026!`; сброс — `reset-test-student.bat`
  или `npm run local:reset`.
- В GitHub/Netlify пока НЕ пушим: владелец сначала проверяет локально.

---

## 18. Пауза 17.12.2026: прогресс сохранён, ждём локальной проверки владельцем

### Где мы сейчас

- Все 4 изменения правил (matching toggle, preview без оценки/все верно,
  review >80 / ошибка не засчитывается, exam без повтора) **реализованы и
  проверены** (см. раздел 17).
- Фронтенд **не запушен**: `main` впереди `origin/main` на 4 коммита
  (7fbed0f, 78298ca, 1f4d5a0, 2c6d19b) + коммит с этой записью.
- Бэкенд уже в облаке: миграция `0007`, функция `submit-exam`, CORS для
  локальных origin. **Прод-фронт старый** — не забыть запушить после проверки.
- Локальный предпросмотр и dev-сервер остановлены (порт 4173 свободен).
- QA-ученик `qa_local` / `QAlocal2026!` сброшен (прогресс/устройства очищены).

### Следующие шаги (17.12+)

1. Двойной клик `start-local.bat` (или `npm run local`) → проверить
   <http://localhost:4173/ru/login> и `/en/login` под `qa_local`.
2. Если всё ок: `git push` → Netlify (1 деплой = 15 credits) → сообщить мне,
   я прогоню прод-проверки (`test:browser`, `test:flow`, `test:rules`, `test:locale`).
   Остаток квоты Netlify на 16.12: 150 credits; сброс 08.01.2027.
3. После релиза — решение по отложенной задаче «раздельные данные для /ru и /en
   у одного аккаунта».

### Отложено: один учебный аккаунт = один трек (решения владельца, 17.12.2026)

Владелец уточнил: каждый учебный аккаунт принадлежит **только одному** треку —
русскому или английскому. Прежняя идея «один аккаунт, два независимых набора
данных» заменена на это правило.

- Английский ученик не может войти по `/ru`: при входе показывается
  «Пользователь не существует» (EN: «User does not exist»).
- XP и streak считаются по аккаунту → разные аккаунты разных треков разделены.
- Назначение курсов — по аккаунту; преподаватель назначает курсы отдельным
  ученикам нужного трека.
- Лимит устройств: 2 на аккаунт; поскольку аккаунт однотрековый, это и есть
  «2 на каждую ссылку». Лимит преподавателя — 5 (уточнить, общий ли на обе ссылки).
- Teacher view: учеников и прогресс показываем раздельно по ссылке
  (`/ru/teacher` — RU-ученики, `/en/teacher` — EN-ученики). Аккаунт преподавателя
  должен иметь доступ к обеим ссылкам (подтвердить).
- `ivanov01`: текущий прогресс считается английским; русская сторона очищается —
  этот аккаунт больше не входит в `/ru` (для него там «пользователь не существует»).
  Отдельного русского набора данных у него не будет.

Оценка теперь ниже (не нужно добавлять `track` в progress/attempts, XP/устройства/
назначения уже привязаны к аккаунту): **примерно 0.5–1 день (3–5 часов) + проверка**.
План:
- фиксированный `track` у студента (можно переиспользовать `profile.locale` как
  неизменяемый трек); `create-student` принимает track, `register-device` не
  перезаписывает трек и проверяет соответствие;
- `AuthProvider`/логин: ученик на неправильной ссылке получает «пользователь не
  существует», сессия сбрасывается; преподаватель допускается на обе ссылки;
- teacher UI: выбор трека при создании ученика, фильтрация списков/прогресса/
  оценок/устройств по треку текущей ссылки (или табы — уточнить);
- миграция: `ivanov01` → EN, очистить его русские сессии/устройства при
  необходимости; для тестов понадобятся два QA-аккаунта (RU и EN);
- обновить все тесты (db/e2e/browser/flow/rules/locale).

Осталось подтвердить:
1. Аккаунт преподавателя входит в обе ссылки; на каждой видит только учеников
   соответствующего трека — верно?
2. В форме создания ученика выбирать трек RU/EN (по умолчанию — текущая ссылка)?
3. Лимит 5 устройств преподавателя — общий на обе ссылки или отдельно на ссылку?

---

## 19. Новая партия:教材/练习册 Lesson 1 + новые типы + single-track (2026-12-23)

Сводка для владельца — `PROJECT_SUMMARY.md`, разделы 0 и 4–5. Статус: **опубликовано 2026-12-23 — main запушен в GitHub, Netlify production обновлён и проверен (EN/RU 12/12). Исторические пометки «не запушено» ниже относятся к прошлым датам.**

Итог 23.12 (вечер): локальный preview остановлен (порт 4173 свободен), QA-прогресс не сбрасывался. Последний релиз — `c7f6983` (delete-student, RU pinyin labels, autosave); GitHub main = c7f6983 + docs-sync, Netlify production проверен 12/12: RU labels, autosave+reload+beforeunload+overscroll, учительское удаление ученика, 25-минутный таймер. В production 25 минут; входы /en и /ru работают.

Следующий шаг (24.12): владелец загрузит материалы Lesson 2 (учебник/рабочая тетрадь); после этого сгенерировать задания второго урока. Пока Lesson 2 — только пустые модули.

Что сделано и уже в облаке:
- Новый Lesson 1: preview 80 / review 70 / exam 10 = 160 активных заданий; Lesson 2 — пустые предпросмотр/повторение/тест. Старые 54 задания архивированы (`is_active=false`, `ordinal+1000`, история сохранена).
- Новые типы `stroke`, `pinyin`, `dictation` — учебные карточки (не входят в score):
  `0008_new_exercise_types.sql` + `0010_graded_answers_only.sql` (filter join). 
- Логика: `resume_state` / действия Edge Function `save-progress`, `discard`; exam 25 минут
  (`deadline_at` + `EXAM_EXPIRED` + auto-finalize в UI); exam pass >=80; Lesson 2 lock по exam >=80.
- Single-track: `profiles.locale` = фиксированный трек ученика. `0009_single_track_accounts.sql`
  в облаке: `ivanov01` → en (устройства очищены, старый прогресс сохранён), `qa_local` → en,
  `qa_ru / QAlocal2026!` → ru (новый, пустой). `register-device` не пишет locale и отклоняет чужой
  трек как USER_NOT_FOUND; `create-student` принимает `track`; teacher listStudents фильтруется по
  URL-треку; CreateStudent — выбор RU/EN.
- Добавлены `public/hanzi-data` (18 JSON, hanzi-writer-data 2.0.1; attribution/README) и
  `public/images/lesson1/wb-dialogue-1..3.png` (3 картинки из Workbook 004 для «看图片，选择正确的对话»).
- Миграции 0008/0009/0010 применены к Supabase; функции `submit-exam`, `register-device`,
  `create-student` задеплоены. `check-device` не менялся.

Проверки (2026-12-23):
- `npm run build` OK; `npm test` 51/51; `npm run test:db` 51/51; `content:check` OK; `i18n:check` OK.
- Real API checks: wrong-track register-device → USER_NOT_FOUND; preview start total=43;
  save-progress→start returns same resume_state; discard→new attempt; exam start returns deadline.
- Browser checks (dev 5173, временные скрипты): single-track wrong link message; teacher EN/RU lists split;
  Lesson2 locked → exam 80 unlock → empty Lesson2 opens; pinyin card, Hanzi Writer SVG, dictation reveal;
  save → same task 15/80 resumes; No → 1/80; exam countdown, exit dialog (Yes/No), timer keeps running,
  No continues, Yes exits with no result; expired exam auto-finalizes; RU QA login shows RU+ZH text;
  create-student track=en stored and course assigned.
- Follow-up 2 (23.12): all leave paths are guarded while a module is active: the runner ✕, the page-header back arrow (passed via `backRequest`), and browser Back (history guard entry + popstate). Both preview/review save dialog and exam exit confirmation use the same modal. Browser check: 11/11 (header back/No+Yes, browser Back/No+Yes repeatedly, exam browser-back timer, header back exam exit).
- Follow-up 3 (23.12): single-character speech targets 您/们 were unstable in browser recognition. Preview speech targets changed: 您 → 老师，您好; 们 → 同学们好; 好 → 好，谢谢; 老师您好 → 大家好. Regenerated JSON and re-seeded cloud. API grade check: "老师你好" passes for 老师，您好; "同学们" passes for 同学们好; "好谢谢" passes for 好，谢谢; "大家好" passes.
- Follow-up 4 (23.12): **ALL single-character speech targets removed**. Review: 茶→喝茶, 狗→小狗, 猫→小猫, 菜→蔬菜, 口→门口, 饭→吃饭, 喝→好喝, 二→第二; exam 茶→喝茶. `validate-content.mjs`, generator and unit test now reject speech targets with fewer than 2 Han characters. Added manual fallback on every speech exercise: "Не распознаётся? Введите текстом / Cannot recognize? Type it instead / 识别不出来？改为文字输入" → text input; recognition errors like network/not-allowed also auto-open the text input. Browser test with temp student (never touched QA): 6/6 passed; typed 你好 graded correct and stored on server. Unit tests now 52/52. QA current progress was preserved, local preview running.
- Follow-up 5 (23.12): LessonPage module cards and the "Module status" list show only «Начать / Start / 开始» or «Завершено / Completed / 已完成» — no percentages, no "continue", no "locked"/"no tasks" text in the progress field. Done only when the module has exercises and `lesson_progress.status === 'completed'`; video, empty, in-progress and gated modules show Start. Locking still works via greyed card + title/toast. Verified EN/RU with temp accounts 8/8 (no `%` on the page; EN card statuses ["Completed 已完成","Start 开始","Start 开始"], RU all "Начать 开始"). QA not touched.
- Follow-up 6 (23.12): exam entry now always opens the Exam rules modal before any attempt is created: title «Правила теста / Exam rules / 考试须知», body with dynamic minutes and the auto-end + score-record warning, buttons «Продолжить экзамен / Continue exam / 继续考试» and «Выйти из экзамена / Exit exam / 退出考试». Continue closes modal, mounts ExerciseRunner (attempt resumes if one exists) and starts the countdown; Exit returns to the lesson with no new attempt. Lesson test card shows the time limit. `src/config/exam.js` reads VITE_EXAM_DURATION_MINUTES (default 25). Local had `.env.local` set to 2 only for the short acceptance test (2:00 timer); it is now restored to 25, same as the Netlify default and the server's 25-minute cap. Browser test (temp EN/RU students, QA untouched): 12/12 EN — modal before attempt, exit creates none, continue -> ⏱ 01:59 and in_progress attempt, reload modal again, started_at -125s then Continue -> auto result 0%, attempt completed; RU prompts/buttons passed. To release normally leave Netlify frontend default 25; no Edge Function change was needed.
- Release 23.12: подтверждено, что EN/RU используют тот же код маршрутизации (basename `/en`/`/ru` + один LocaleProvider) и одну базу: оба QA назначены на один course, одни и те же lessons и 160 active exercises (id-сигнатуры совпадают; только RU/EN/ZH поля различаются). `git push origin main` прошёл: origin/main = eef338d (локальный eef338d), Netlify собрал новый frontend (asset index-DrbdPIZa.js). Production EN/RU проверены 12/12: login HTTP 200, login, 25-minute lesson text, statuses without %, exam rules modal two buttons, EN timer ⏱ 25:00 after Continue, RU Exit exam returns to lesson. After this sync docs will get one more push. QA progress untouched.
- Follow-up 8 (23.12, evening): Netlify free-tier HUD injects iframe `#nl-badge-frame` (`/.netlify/scripts/hud?variant=public`) fixed over the mobile bottom navigation. `src/styles/base.css` now sets `#nl-badge-frame, #nl-hud-frame { display:none !important; }` for every visitor. Commit `aa3d102` pushed to main and deployed; production mobile Playwright (390x844, RU student) verified the HUD iframe has computed display none / 0 size, bottom-right point is a bottom-nav span, and clicking the bottom «Главная» navigates to /ru/student. Latest assets after this deploy: JS index-DQLUGiU3.js, CSS index-BWzxT4zC.css. Temp test user deleted; QA untouched.
- Follow-up 9 (23.12, released): teacher student management now has a Delete action. The confirmation modal requires typing the exact username before enabling “Delete permanently”. New Edge Function `delete-student` (verify_jwt=true, deployed) validates caller.role=teacher and profiles.teacher_id=caller; deletes the auth user so profiles and all student-owned rows cascade. API tests 10/10 (student caller 403, wrong confirmation 400, other teacher's student 403, own delete 200, auth/profile/progress/assignments gone). Local Playwright with temp teacher/student 10/10: row + Delete button, modal, disabled until exact username, row gone, auth/profile/progress gone. **Released 23.12 evening**: main pushed through `c7f6983`, Netlify production verified; production teacher page shows Delete and the delete flow passed 12/12. Do not use QA or ivanov01 for deletion tests.
- Follow-up 10 (23.12, released): PinyinCard Russian labels were passing Chinese words as the `ru` prop, so RU rendered «声母 声母: n» etc. Fixed to `Инициаль` / `Финаль` / `Тон` with Chinese as the secondary line; EN remains Initial/Final/Tone. Added en.js dictionary entries and removed stale Chinese-label keys. Local Playwright EN/RU verified 5/5: RU shows «Инициаль 声母 / Финаль 韵母 / Тон 声调»; EN unchanged. **Released** with the same batch; production RU labels verified.
- Follow-up 11 (23.12, released): mobile pull-to-refresh lost unsaved runner state because only the explicit save-exit called `save-progress`. `ExerciseRunner` now auto-saves a full state snapshot via `save-progress` ~300ms after each settled state change (debounced, serialized, in-flight queueing) and restores it on reload; added native `beforeunload` prompt while a module is active and global `overscroll-behavior-y: none` to suppress Chrome Android pull-to-refresh. Local temp-student Playwright: 8/8 (initial snapshot, index 1 saved, reload resumes 2/80 pinyin card, beforeunload dialog observed, first graded question index 37 correct result saved and restored after reload); manual 'No, do not save' regression 3/3 (auto-saved attempt is discarded, re-entry starts 1/80). **Released** with the same batch; production mobile verified autosave, beforeunload prompt and overscroll none.
- Follow-up 12 (23.12, docs ready): created Lesson 2 content intake template for Google Docs: docs/Lesson-02_内容与素材采集表.docx (5 pages, 11 tables: platform URLs/usernames with blank password fields, lesson metadata, textbook/workbook PDFs, video, listening MP3, writing images, folder/naming guide, checklist) + docs/Lesson-02_内容与素材采集表.md. Rendered and inspected with LibreOffice; all sections present. Tomorrow the owner uploads Lesson 2 content.- Follow-up (23.12): PinyinCard has a separate speaker button on every syllable/character
  (`SpeakButton text={s.hanzi || s.text}`); browser check: on 你好 card three buttons read
  "你好" (word), "你", "好". Both QA accounts were reset after the check.

Ещё не сделано:
- Owner manual acceptance via `start-local.bat` (qa_local EN, qa_ru RU; same password).
- Old `test:e2e`, `test:browser`, `test:flow`, `test:rules`, `test:locale` scripts are still for old 54 tasks/shared accounts — rewrite later; don't count them as passed.
- `git push` / Netlify not done. Local main has all previous unpushed commits + new work.
  **ВАЖНО: production frontend still 170f3a7, but cloud backend/content are new — the old frontend cannot
  render the new types, so the live Lesson 1 is currently broken. Do not let students use it; push after acceptance.**
- PAT in `.env.local` (updated 2026-12-23) should be revoked after finishing.

---

## 13. Решение 2026-12-13: четыре модуля отложены

Обсуждали «диалог», «письмо», «культура», «аудирование». **Решено не делать сейчас** —
добавим позже, после запуска основного курса.

Причина: все четыре реализуемы и бесплатны (см. REVISION-PLAN.md, раздел 12), но каждый
требует миграции схемы и новых рендереров. Для первой версии достаточно текущих трёх
модулей + теста.

### План на ближайший рабочий день

1. Вы присылаете **первый урок** нового учебника (фото / PDF / текст).
2. Я генерирую из него банк заданий **сразу для двух треков**:
   - `prompt.en` — английский из учебника,
   - `prompt.ru` — мой перевод с английского (вы выборочно проверяете),
   - `prompt.zh` — исходный китайский,
   - ответы и объяснения — общие, в защищённой таблице.
3. `npm run content:check` → миграция `0006` (если понадобятся `title_en`) → `npm run seed`.
4. Прогон `/ru` и `/en` в браузере → push → Netlify.

Ничего в коде для этого менять не нужно: структура урока уже готова.
