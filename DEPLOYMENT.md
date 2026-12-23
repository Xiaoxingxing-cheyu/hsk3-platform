# Развёртывание платформы HSK 3.0
# 平台部署指南

Пошаговая инструкция: от пустого проекта Supabase до работающего сайта на Vercel.
Всё, что требует вашего аккаунта, помечено **ДЕЙСТВИЕ ВАШЕ**.

Бесплатный тариф Supabase + бесплатный тариф Vercel покрывают этот проект.
Собственный сервер не нужен, компьютер не должен быть включён постоянно.

---

## 0. Что понадобится

| Что | Зачем | Стоимость |
| --- | --- | --- |
| Аккаунт Supabase | Auth, PostgreSQL, Edge Functions, Storage | Free |
| Аккаунт Vercel | Хостинг фронтенда | Free (Hobby) |
| Node.js 18+ | локальная сборка и скрипты | — |
| Supabase CLI (через `npx`) | деплой Edge Functions | — |

Docker **не нужен**: миграции применяются через SQL Editor, функции деплоятся CLI без
локального стека.

---

## A. Создать проект Supabase — **ДЕЙСТВИЕ ВАШЕ**

1. Откройте <https://supabase.com/dashboard> → **New project**.
2. Заполните:
   - **Name**: `hsk3-platform`
   - **Database Password**: сохраните в надёжном месте (нужен для CLI/psql).
   - **Region**: ближайший к вашим студентам (например, `eu-central-1` для России).
3. Дождитесь окончания провижининга (~2 минуты).
4. **Project Settings → API** сохраните:
   - `Project URL` → `VITE_SUPABASE_URL`
   - `anon public` → `VITE_SUPABASE_ANON_KEY`
   - `service_role` → `SUPABASE_SERVICE_ROLE_KEY` (только для скриптов, не в браузер!)

---

## B. Применить миграции — **ДЕЙСТВИЕ ВАШЕ**

Путь: **SQL Editor → New query**. Выполняйте файлы **строго по порядку**, каждый —
отдельным запуском (кнопка `Run`).

1. `supabase/migrations/0001_schema.sql` — таблицы, индексы, триггеры.
2. `supabase/migrations/0002_rls.sql` — RLS, политики, защита ролей, права доступа.
3. `supabase/migrations/0003_functions.sql` — серверные функции (устройства, попытки,
   подсчёт баллов).
4. `supabase/migrations/0004_resume_attempt.sql` — повторный старт продолжает
   незавершённую попытку вместо создания новой.

Проверка: в **Table Editor** должны появиться 13 таблиц, включая `profiles`,
`device_sessions`, `exercises`, `exercise_keys`.

**Более быстрый путь — автоматически, без SQL Editor:**

```powershell
# 1. добавьте строку подключения в .env.local (Session pooler, порт 5432)
#    Project Settings -> Database -> Connection string
#    SUPABASE_DB_URL=postgresql://postgres.<ref>:<пароль>@aws-...pooler.supabase.com:5432/postgres

npm run db:migrate          # применит только недостающие миграции
npm run db:migrate -- --status
```

Скрипт ведёт таблицу `public.schema_migrations`, поэтому повторный запуск безопасен.
Docker и Supabase CLI для этого не нужны — достаточно Node.js.

---

## C. Настроить Auth — **ДЕЙСТВИЕ ВАШЕ**

**Authentication → Sign In / Providers → Email**

- `Enable Email provider` — **включено** (нужно для входа по паролю).
- `Confirm email` — **выключено** (аккаунты создаёт преподаватель, адрес служебный
  `login@hsk3.local` и письма по нему не доставляются).
- `Enable sign ups` — **выключено**. Студенты не регистрируются сами; администратор и
  Edge Function создают пользователей через Admin API, это работает при выключенной
  регистрации.

**Authentication → URL Configuration**

- **Site URL**: `http://localhost:5173` (позже замените на адрес Vercel).
- **Redirect URLs**: добавьте `http://localhost:5173` и `https://<ваш-домен>.vercel.app`.

Пароли: минимум 6 символов (валидация есть и на клиенте, и в функции).

---

## D. Задеплоить Edge Functions — **ДЕЙСТВИЕ ВАШЕ**

Функции используют общий код в `supabase/functions/_shared/`, поэтому деплой нужен
именно через CLI (копирование в Dashboard по одной не сработает).

```powershell
# авторизация в браузере
npx supabase login

# привязка к проекту (ref — из Project Settings → General)
npx supabase link --project-ref <project-ref>

# деплой всех четырёх функций
npx supabase functions deploy register-device
npx supabase functions deploy check-device
npx supabase functions deploy create-student
npx supabase functions deploy delete-student
npx supabase functions deploy submit-exam
```

`verify_jwt` для всех функций **оставлен включённым** (по умолчанию): без валидного JWT
Edge Runtime отклонит запрос ещё до выполнения кода.

Секреты задавать не нужно: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`SUPABASE_SERVICE_ROLE_KEY` платформа подставляет автоматически.

Необязательные секреты (если понадобятся):

| Секрет | Значение по умолчанию | Назначение |
| --- | --- | --- |
| `STUDENT_EMAIL_DOMAIN` | `hsk3.local` | домен служебных email для логинов |
| `ALLOWED_ORIGINS` | `*` | список Origin через запятую для CORS |

```powershell
npx supabase secrets set ALLOWED_ORIGINS="https://your-app.vercel.app,http://localhost:5173"
```

Проверка: **Edge Functions** в Dashboard — четыре функции в статусе `ACTIVE`.
Или `npm run verify` (пункты про `check-device` / `register-device`).

**Вариант без интерактивного `login` (использован в этом проекте):**
создайте Personal Access Token (Dashboard → Account → Access Tokens, scope = нужный
проект), положите его в `.env.local` как `SUPABASE_ACCESS_TOKEN=sbp_...` и deploy-те:

```powershell
npx supabase functions deploy register-device --project-ref <ref> --yes
npx supabase functions deploy check-device    --project-ref <ref> --yes
npx supabase functions deploy create-student  --project-ref <ref> --yes
npx supabase functions deploy delete-student    --project-ref <ref> --yes
npx supabase functions deploy submit-exam     --project-ref <ref> --yes
```

`--yes` обязателен в неинтерактивном терминале, иначе CLI ничего не задеплоит.
После деплоя токен можно отозвать: он нужен только для этой операции.

---

## E. Локальная конфигурация

```powershell
copy .env.example .env.local
notepad .env.local
```

```ini
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon public key>
SUPABASE_SERVICE_ROLE_KEY=<service_role key>
```

`.env.local` в `.gitignore`. Ключ `service_role` используется только скриптами Node.

---

## F. Первый преподаватель — **ДЕЙСТВИЕ ВАШЕ**

```powershell
npm run create-teacher -- --username teacher --password "ЗаменитеМеня123" --name "Анна Петрова"
```

Появится логин и пароль. Вход: `/login`, вводится **только логин** (`teacher`), без email.

> Скрипт требует `SUPABASE_SERVICE_ROLE_KEY` и создаёт пользователя через Admin API.
> Пароль нигде не сохраняется платформой — передайте его преподавателю лично.

---

## G. Загрузить содержание курса

```powershell
npm run seed
npm run verify
npm run test:db   # 34 проверки схемы на встроенном PostgreSQL (без Docker)
```

`seed` идемпотентен: повторный запуск обновляет текст, не ломая ссылки на задания
в уже сохранённых ответах студентов. Устаревшие задания деактивируются, а не удаляются.

---

## H. Локальный запуск

```powershell
npm run dev
```

- <http://localhost:5173> — на этом компьютере
- `http://<локальный-IP>:5173` — с телефона в той же Wi-Fi сети (Vite выводит адрес)

Сценарий приёмки:

1. Войти преподавателем → «Студенты» → «Создать студента» (логин + пароль + курс).
2. Выйти, войти студентом → «Мои курсы» → урок → «Предварительное изучение».
3. Пройти 14 заданий, проверить XP и результат.
4. «Повторение» → 12 заданий, включая голосовое (Chrome/Edge).
5. Преподаватель → «Оценки» → «Ответы» — видны ответы по каждому заданию.
6. Открыть второй браузер → войти тем же студентом (2-е устройство) — ок.
7. Третий браузер/профиль → вход отклонён экраном «Достигнут лимит устройств».
8. Преподаватель → «Устройства» → «Сбросить все устройства» → третье устройство входит.

---

## I. Деплой фронтенда на Vercel — **ДЕЙСТВИЕ ВАШЕ**

1. Загрузите проект в Git-репозиторий (GitHub/GitLab).
   ```powershell
   git init
   git add .
   git commit -m "HSK 3.0 platform"
   git remote add origin <url>
   git push -u origin main
   ```
2. <https://vercel.com/new> → **Import** репозитория.
3. Настройки (обычно определяются автоматически):
   - Framework Preset: **Vite**
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Install Command: `npm install`
4. **Environment Variables** (Production + Preview):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `service_role` **не добавлять**.
5. **Deploy**. `vercel.json` уже содержит SPA-rewrite и заголовки безопасности.
6. В Supabase **Authentication → URL Configuration** добавьте выданный домен
   `https://<project>.vercel.app` в Site URL и Redirect URLs.
7. Обновите `ALLOWED_ORIGINS` секрет функций, добавив домен Vercel.

Каждый `git push` в `main` автоматически пересобирает сайт.

---

## I-2. Netlify или Cloudflare Pages (использовано в этом проекте)

Vercel может заблокировать вход («account requires further verification»). Платформа —
статический SPA, поэтому переносится на другой хостинг без правок кода: конфигурации
уже лежат в репозитории.

### Netlify

1. <https://app.netlify.com/signup> → **Sign up with GitHub**.
2. **Add new site → Import an existing project → GitHub** → установить Netlify GitHub App
   (Repository access: *Only select repositories* → `hsk3-platform`).
3. Build settings подхватятся из `netlify.toml`: `npm run build` → `dist`.
4. **Environment variables** — добавить только две:
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
   `SERVICE_ROLE`, `DB_URL`, `ACCESS_TOKEN` в хостинг **не добавлять**.
5. **Start building** → через минуту сайт живой.

⚠️ **Важно:** новая панель Netlify по умолчанию делает проект **приватным** — снаружи
возвращается `401 Login Redirect`. Нужно открыть **Manage → Who can see it → Project
visibility → Public** (Production и Deploy Preview) и сохранить. Проверка:

```powershell
curl.exe -I https://<site>.netlify.app/login   # ожидается 200
```

### Cloudflare Pages

1. <https://dash.cloudflare.com> → **Workers & Pages → Create → Pages → Connect to Git**.
2. Выбрать `hsk3-platform`; Framework preset **Vite**, build `npm run build`, output `dist`.
3. Добавить те же две переменные окружения → **Save and Deploy**.

SPA-роутинг на обоих хостингах обеспечивает `public/_redirects`
(`/* /index.html 200`), поэтому `/login`, `/teacher`, `/student/...` работают при
жёстком обновлении страницы.

### После деплоя — обязательные шаги

```powershell
# 1. CORS функций только на домен сайта (+ localhost для разработки)
npx supabase secrets set ALLOWED_ORIGINS="https://<site>.netlify.app,http://localhost:5173" `
  --project-ref <ref> --yes

# 2. Проверка входа/уроков на живом сайте
$env:SMOKE_BASE_URL="https://<site>.netlify.app"; npm run test:browser
```

В Supabase → Authentication → URL Configuration выставить Site URL на домен сайта
(через Management API это делается так же, как в разделе C).

---

## J. Как обновлять содержание

1. Отредактируйте `supabase/seed/lessons/*.json`
   (или добавьте новый файл — он подхватится автоматически).
2. `npm run seed`
3. `npm run verify` — число заданий и ключей должно совпасть.
4. Студентам достаточно обновить страницу.

Правила:
- `ordinal` урока уникален внутри курса; порядок заданий задаётся позицией в массиве.
- Каждому заданию (кроме `intro`) обязателен `answer`.
- `exercise_keys` никогда не отдаётся клиенту: не переносите ответы в `prompt`/`options`.
- Курс с `is_published: false` не виден студентам.

---

## K. Чек-лист безопасности перед публикацией

- [ ] `service_role` отсутствует в репозитории, в `VITE_*` и в бандле (`dist/assets/*.js`).
- [ ] RLS включён на всех 13 таблицах.
- [ ] `exercise_keys` недоступна с anon-ключом (`npm run verify` подтверждает).
- [ ] Регистрация в Supabase Auth выключена.
- [ ] Студент не видит чужие курсы и чужие результаты (проверено в п. H).
- [ ] Третье устройство отклоняется и не получает данные.
- [ ] `ALLOWED_ORIGINS` ограничен доменом сайта.
- [ ] Пароли преподавателей переданы лично, не в мессенджерах.
- [ ] Включены бэкапы проекта Supabase (Dashboard → Database → Backups).

---

## L. Windows: типовые проблемы

| Проблема | Решение |
| --- | --- |
| `npm install` падает с `EPERM/spawn` | `npm install --ignore-scripts`, затем `npm rebuild esbuild`. |
| Порт 5173 занят | `npm run dev -- --port 5174`. |
| `EBUSY ... watch` при сохранении файла | Обновите Vite (в конфиге уже игнорируются `*.tmpdir`), перезапустите `npm run dev`. |
| PowerShell блокирует `npm.ps1` | Используйте `npm.cmd` или `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `npx supabase` не найден | Установите Node.js 18+ и повторите; либо `npm i -g supabase`. |
| Функция отвечает 404 | Не задеплоена: повторите раздел D. |
| `Invalid login credentials` | Аккаунт не создан либо введён email вместо логина. |

---

## M. Стоимость и лимиты (Free tier)

| Ресурс | Бесплатный лимит Supabase | Комментарий |
| --- | --- | --- |
| База данных | 500 MB | текстовых курсов хватит на HSK 1–6 |
| Auth | 50 000 MAU | более чем достаточно |
| Edge Functions | 500 000 вызовов/мес | одно задание = один вызов |
| Storage | 1 GB | изображения/аудио; видео — внешний хостинг |
| Пауза проекта | после 7 дней неактивности | первый запрос «разбудит» проект |

Vercel Hobby: 100 GB трафика/мес, бесплатно для некоммерческого использования.

Никаких платных сторонних API платформа не использует: озвучка — встроенный синтез
речи браузера, распознавание — Web Speech API.
