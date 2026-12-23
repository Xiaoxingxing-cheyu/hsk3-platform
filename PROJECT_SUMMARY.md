# HSK 3.0 学习平台 · 项目总结

> **文档类型：** 可编辑 Markdown 文本文档（记事本、VS Code、Typora、GitHub 均可编辑/查看）
> **最后更新：** 2026-12-23
> **维护约定：** 每次“保存项目进度”/提交代码/交接前，必须同步更新本文档和 [HANDOVER.md](HANDOVER.md)。
> **敏感提示：** 本文档包含内部登录账号、密码以及数据库/部署后台链接，请勿公开或发给学生；如需对外分享，请先删去第 2 节和第 1.1 节中的后台链接。

---

## 0. 最新批次（2026-12-23）— 已部署云端后台和新题库，待验收与推送

> 本节优先于下方旧状态。新的 Supabase Token 已更新，3 个 Edge Functions 已重新部署；旧 54 题已归档，新 160 题已导入云端。

**本轮新需求（来自教材/练习册图片）已完成：**

- 云端第一课新题库：`preview 80 / review 70 / exam 10`，总 160 题；第二课入口已生成，三个模块题目全为空。旧 54 题已归档（`is_active=false`，`ordinal+1000`，旧答题历史保留），新题使用新 ID。
- 新增题型：`stroke`（18 张汉字笔顺动画卡）、`pinyin`（13 张声母/韵母/声调组成卡）、`dictation`（10 张复习默写卡）。笔顺数据来自 MIT 许可的 `hanzi-writer` + Arphic 许可的 `hanzi-writer-data`，已放在 `public/hanzi-data`，无付费 API。
- 预习/复习各新增 15 道口语题、10 道听力选择题；考试 10 题按练习册“二、听读练”的 5 类题型出题（2 口语、4 拼音听写输入、3 声调、1 组图片对话配对，覆盖练习册 3 张图）。
- 拼音组成卡按课程 level 控制：HSK 1/2 显示，HSK 3 及以上在 `listExercises` 过滤。
- 考试通过线改为 80；上一课考试 <80 时下一课置灰，点击提示“需要将上一课的考试成绩达到80分以上哦！”（RU/EN/中文）；直接访问下一课 URL 也被拦截。
- 预习/复习：退出弹窗二选一（是否保存当前进度）；是=保存 `resume_state`，下次继续；否=discard 当前 attempt，下次重新开始。保存的队列/已答/反馈均可恢复。**已实测通过。**
- 考试：默认 25 分钟绝对截止时间（本地 `.env.local` 已恢复 `VITE_EXAM_DURATION_MINUTES=25`，Netlify 未设该变量时默认 25；服务端上限 25 分钟，前端取本地与服务器截止时间中较早的一个）。此前 2 分钟仅用于本地快速验收，现已恢复为 25 分钟。**每次进入考试页都会先弹「考试须知」**（提示限时和“未答完自动退出并记录分数”），只有点击「继续考试」才创建/恢复 exam attempt 并开始倒计时；点击「退出考试」直接回课时页，不会创建 attempt。进入后显示倒计时；退出二次确认“是否退出当前考试？”；是=放弃本次 attempt 且不保存成绩，否=继续且计时不暂停；弹窗期间超时仍会自动结束，超时后自动 finalize。课时页 Lesson test 卡片也显示对应限时。**已实测通过。**
- 单轨账号：`ivanov01 → EN`（其旧进度保留并归英语），`qa_local → EN`，新建 `qa_ru → RU`（密码同 `QAlocal2026!`，进度空）；`register-device` 拒绝错误链接并显示“用户不存在”；`create-student` 接受 track；教师端列表按当前链接过滤；创建学生表单加 RU/EN 选择。教师仍可登录两个链接。**已实测通过。**
- 云端已应用迁移 `0008_new_exercise_types.sql`、`0009_single_track_accounts.sql`、`0010_graded_answers_only.sql`；`submit-exam`、`register-device`、`create-student` 三个 Edge Functions 已部署。
- **2026-12-23 已发布上线**：本地 `main` 已推送到 GitHub（从 `170f3a7` 到 `eef338d`，含 21 个待发布提交），Netlify 已构建新前端（新资源 `index-8ywbtWuS.js`）；生产站点 EN/RU 已登录验证 12/12 通过。线上已恢复与新题库匹配的新前端。
- 当天后续补充已全部完成并验证：① 拼音组成卡每个汉字旁有独立朗读按钮（顶部整词朗读也保留）；② 题目内 ✕、页头返回箭头、浏览器返回都会弹出保存/退出窗口，并已测试连续多次返回；③ 浏览器识别不稳的单字语音目标已替换：「您」→「老师，您好」、「们」→「同学们好」、「好」→「好，谢谢」、「老师您好」→「大家好」。
- 2026-12-23 晚最终发布：最新业务提交 `c7f6983`（同批包含 `f6e531d` 删除学生、`80fbbcf` 俄语拼音标签、`c7f6983` 自动保存/刷新保护）已推送上线；当前线上资源 `index-8ywbtWuS.js` / `index-Cs8NOWs0.css`；生产用临时账号验证 12/12 通过。本地 `main` 与 `origin/main` 同步；本地、线上与默认配置均为 25 分钟。
- **2026-12-23 已上线 — 教师删除学生**：教师「学生管理」每行新增「删除」按钮；点击后弹确认框，必须输入学生用户名才能启用「永久删除」，会删除该学生的 Auth 账号并级联清除档案、课程分配、进度、attempt/答案、设备与学习事件。`delete-student` Edge Function 已部署到云端；前端已推送上线，生产老师页现在有删除按钮（生产验证 12/12 通过）。`qa_*` 与 `ivanov01` 等真实/测试账号请勿拿来做删除试验，建议新建一次性学生验证。
- **2026-12-23 已上线 — 俄语拼音组成卡标签**：`PinyinCard` 的俄语标签误把中文当作 `ru` 文案，导致显示“声母 声母: n”；现改为「Инициаль 声母」「Финаль 韵母」「Тон 声调」，英语仍为「Initial 声母 / Final 韵母 / Tone 声调」。本地 EN/RU 浏览器验证 5/5；生产 RU 页面已验证显示俄语+中文标签。
- **2026-12-23 已上线 — 防下拉刷新丢进度**：`ExerciseRunner` 现在在每次状态稳定后约 300ms 自动调用 `save-progress` 保存完整快照（题号、队列、答案、反馈、XP 等），手机刷新/误关页面后能恢复到**同一题、同一答题反馈**；同时添加 `beforeunload` 原生离页确认提示，并在全局样式中用 `overscroll-behavior-y: none` 尽量阻止 Chrome 手机端下拉刷新。自动保存接口沿用现有 `submit-exam` 的 `save-progress`，无新迁移。本地验证 8/8（自动保存 pinyin 位置、第38题正确反馈刷新后仍在、beforeunload 弹窗出现），原有“不保存退出”回归 3/3；**已推送上线**，生产移动视口验证刷新恢复同一题、beforeunload、overscroll 禁用均通过。
- **日终收尾（2026-12-23）**：今日所有修改已提交并推送，本地 `main` 与 `origin/main` 同步，工作区干净；线上已发布并通过验证。本地预览已停止，无后台任务。**下一步（2026-12-24）：等用户上传第二课（Lesson 2）教材/练习册内容后，生成第二课预习/复习/考试题库；当前第二课仍只有空模块入口。**

**已验证（2026-12-23）：**

```
build OK
unit 52/52（含新内容计数/笔顺/拼音/听写/访问规则测试）
test:db 51/51（0008/0009/0010 迁移、考试 80 分线、学习卡不计分）
content:check OK（160 题 + 第二课空模块）
i18n:check OK（0 missing / 0 stale）
Edge Functions esbuild 语法打包 OK

真实接口 + 浏览器验收（本地 dev 5173，临时测试脚本）：
- 错误链接登录 USER_NOT_FOUND；正确链接登录正常
- 教师 EN 列表只显示 EN 学生；RU 列表只显示 RU 学生
- Lesson 2 初始置灰；点击提示正确；考试 ≥80 后解锁并打开空模块页
- 真实笔顺 SVG 动画、拼音组成卡、默写揭示
- 预览保存进度后从同一题继续；选“否”后回到 1 / 80
- 考试 25 分钟倒计时；弹窗期间倒计时继续；选“否”继续考试；选“是”放弃且无成绩
- 手动把考试 started_at 调早后重载，超时自动结算并显示结果页
- 考试须知：每次进入/重进/刷新都会弹；点“退出考试”回课时页且数据库无 exam attempt；点“继续考试”后倒计时约 02:00、创建 in_progress attempt；把 started_at 调早 125 秒后重载→继续→自动结算结果页 0%，attempt completed；RU 提示与按钮正常（临时账号验证 12/12，RU 弹窗通过）
- 创建学生返回 track=en；RU QA 登录后第一课预习文案为俄语+中文
```

**还差：**

1. ✅ 本地人工验收已通过（含临时 2 分钟倒计时测试；现已恢复并统一为 25 分钟），并已发布上线。
2. 旧的 `test:e2e`、`test:browser`、`test:flow`、`test:rules`、`test:locale` 仍按旧 54 题/共享账号写，尚未改写；目前不要把它们当作通过依据。
3. ✅ 2026-12-23 已执行 `git push origin main` 并完成 Netlify 生产部署；线上新前端已验证。


---

## 1. 快速入口、技术栈与代码链接

### 1.1 代码、网站与数据库链接

| 用途 | 链接 | 说明 |
|---|---|---|
| 代码仓库（GitHub，main） | <https://github.com/Xiaoxingxing-cheyu/hsk3-platform> | 已发布；本地与 origin/main 同步（2026-12-23） |
| 线上网站 | <https://hsk3-platform.netlify.app> | Netlify 自动部署 |
| 俄语登录入口 | <https://hsk3-platform.netlify.app/ru/login> | RU 轨 |
| 英语登录入口 | <https://hsk3-platform.netlify.app/en/login> | EN 轨 |
| 俄语教师入口 | <https://hsk3-platform.netlify.app/ru/teacher> | 需教师账号 |
| 英语教师入口 | <https://hsk3-platform.netlify.app/en/teacher> | 需教师账号 |
| 本地源码目录 | `C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform` | 本地开发目录 |
| 本地预览（启动后） | <http://localhost:4173/ru/login> 和 <http://localhost:4173/en/login> | 双击 `start-local.bat`，详见第 6 节 |
| Supabase 项目控制台 | <https://supabase.com/dashboard/project/qruuxrasxwdbzbzqmlhn> | 项目 ref：`qruuxrasxwdbzbzqmlhn` |
| Supabase 表编辑器 | <https://supabase.com/dashboard/project/qruuxrasxwdbzbzqmlhn/editor> | `profiles`、`lesson_progress`、`exercise_attempts` 等 |
| Supabase SQL 编辑器 | <https://supabase.com/dashboard/project/qruuxrasxwdbzbzqmlhn/sql/new> | 执行 SQL 查询/修复 |
| Supabase Auth 用户 | <https://supabase.com/dashboard/project/qruuxrasxwdbzbzqmlhn/auth/users> | 登录账号来源 |
| Supabase Edge Functions | <https://supabase.com/dashboard/project/qruuxrasxwdbzbzqmlhn/functions> | `create-student`、`register-device`、`check-device`、`submit-exam` |
| Supabase 数据库设置 | <https://supabase.com/dashboard/project/qruuxrasxwdbzbzqmlhn/settings/database> | 连接信息；密码不写入本文档 |
| Supabase API 地址 | <https://qruuxrasxwdbzbzqmlhn.supabase.co> | 前端通过 `VITE_SUPABASE_URL` 使用 |
| Netlify 控制台 | <https://app.netlify.com/> | 站点名：`hsk3-platform`；查看部署和 credits |
| 本地环境变量文件 | `C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform\.env.local` | 未提交，含 URL/anon/service_role/DB_URL/ACCESS_TOKEN，**不要外传** |

> **关于代码文件链接：** 下文的源码链接是相对于本仓库根目录的相对链接。在 GitHub 上对应的绝对地址格式为
> `https://github.com/Xiaoxingxing-cheyu/hsk3-platform/blob/main/<路径>`（注意：本地未推送的文件要在推送后才可在线访问）。

### 1.2 技术栈与官方文档

| 层 | 技术 | 版本（package.json） | 官方文档 |
|---|---|---|---|
| 前端框架 | React / React DOM | ^18.3.1 | <https://react.dev/> |
| 构建工具 | Vite + @vitejs/plugin-react | ^6.0.7 | <https://vite.dev/> |
| 路由 | React Router DOM | ^6.28.1 | <https://reactrouter.com/> |
| 后端/认证/数据库 | Supabase（Auth、PostgreSQL、RLS、Edge Functions）+ @supabase/supabase-js | ^2.47.10 | <https://supabase.com/docs> |
| 数据库（托管） | PostgreSQL（Supabase 项目，Central EU / Frankfurt） | PostgreSQL 17 | <https://supabase.com/docs/guides/database> |
| Edge Functions | Supabase Edge Functions（Deno） | — | <https://supabase.com/docs/guides/functions> |
| RLS 权限 | Supabase Row Level Security | — | <https://supabase.com/docs/guides/database/postgres/row-level-security> |
| 托管/部署 | Netlify（站点 `hsk3-platform`） | — | <https://docs.netlify.com/> |
| 单元测试 | Vitest | ^2.1.8 | <https://vitest.dev/> |
| 浏览器测试 | Playwright（playwright-core） | ^1.65.2 | <https://playwright.dev/> |
| 数据库测试 | PGlite + pg | ^0.6.1 / ^8.23.1 | <https://pglite.dev/> |

### 1.3 关键源码索引

| 文件 | 作用 |
|---|---|
| [src/components/lesson/ExerciseRunner.jsx](src/components/lesson/ExerciseRunner.jsx) | 答题流程：判分、反馈、错题重试/队列、预览不显示 XP、考试答错不重做、隐藏考试正确答案 |
| [src/components/lesson/ResultScreen.jsx](src/components/lesson/ResultScreen.jsx) | 结果页：预览不显示分数和 XP；复习“不计分”标记；各模块结果列表 |
| [src/components/exercises/index.jsx](src/components/exercises/index.jsx) | 全部题型组件：选择、声调、配对、连词成句、输入、语音、导学卡等 |
| [src/pages/Student/LessonPage.jsx](src/pages/Student/LessonPage.jsx) | 学生课时页：模块卡片、解锁顺序、复习 >80 解锁测试、提示文案 |
| [src/pages/Student/ModuleRunnerPage.jsx](src/pages/Student/ModuleRunnerPage.jsx) | 模块执行页和直接 URL 访问的权限校验 |
| [src/pages/Teacher/](src/pages/Teacher/) | 教师端页面：学生、创建学生、分配、进度、成绩、设备、课程 |
| [src/pages/Teacher/CreateStudentPage.jsx](src/pages/Teacher/CreateStudentPage.jsx) | 教师创建学生账号 |
| [src/i18n/en.js](src/i18n/en.js) | 俄语界面文案到英语的词典（`ru=` 字面量自动扫描） |
| [src/features/speech/speech.js](src/features/speech/speech.js) | 语音播放/停止、语音识别封装 |
| [supabase/migrations/0007_module_scoring.sql](supabase/migrations/0007_module_scoring.sql) | 模块计分迁移：`ever_wrong`、新的 `app_finalize_attempt`（预习全对、复习 >80、首错不计分） |
| [supabase/functions/submit-exam/index.ts](supabase/functions/submit-exam/index.ts) | 开始/判分/结束答题；`ever_wrong`、首次作答得分、预览 0 分 |
| [supabase/functions/register-device/index.ts](supabase/functions/register-device/index.ts) | 登录时设备绑定（学生 2 台、教师 5 台）与设备校验 |
| [supabase/functions/create-student/index.ts](supabase/functions/create-student/index.ts) | 教师创建学生（Auth + profile + 设备/分配相关） |
| [supabase/functions/check-device/index.ts](supabase/functions/check-device/index.ts) | 检查当前设备是否有效 |
| [supabase/migrations/](supabase/migrations/) | 0001 初始结构、0002 RLS、0003 函数、0004 resume、0005 双轨、0006 内容 i18n、0007 计分规则 |
| [scripts/local-preview.mjs](scripts/local-preview.mjs) | 本地构建 + `vite preview`（端口 4173，不耗 Netlify credits） |
| [scripts/local-qa.mjs](scripts/local-qa.mjs) | 创建/重置 QA 学生 `qa_local` |
| [scripts/retry-flow.mjs](scripts/retry-flow.mjs) | 全流程浏览器回归：错题重试/队列、音频、输入、配对取消、预习不计分 |
| [scripts/rules-flow.mjs](scripts/rules-flow.mjs) | 新规则 UI 回归：复习 75/90 门槛、提示、考试错题直接跳过 |
| [scripts/test-db.mjs](scripts/test-db.mjs) | 内嵌 PostgreSQL 集成测试：迁移、RLS、设备、计分 |
| [scripts/e2e-test.mjs](scripts/e2e-test.mjs) | 真实 Supabase 端到端测试（账号、判分、EN/RU、ever_wrong） |
| [scripts/browser-smoke.mjs](scripts/browser-smoke.mjs) | Chrome 冒烟测试（EN/RU、移动端、模块锁定） |
| [scripts/locale-scan.mjs](scripts/locale-scan.mjs) | EN/RU 语言纯度扫描 |
| [package.json](package.json) | 全部 npm scripts 和依赖版本 |

---

## 2. 登录账号与密码

| 角色 | 用户名 | 密码 | 说明 |
|---|---|---|---|
| 教师 | `teacher` | `HSK3teacher2026x7Kq` | 显示名“Преподаватель”；当前可在两个链接登录，教师端可管理学生/课程/成绩/设备 |
| 真实学生 | `ivanov01` | 创建时由您设置，项目文件未保存 | 显示名“XiaoXingxing”；已分配 `new-hsk1`；当前预习/复习均 100%，XP 485，连续 1 天，测试未做 |
| QA 学生 | `qa_local` | `QAlocal2026!` | 可随时重置的测试账号；已分配 `new-hsk1`；**当前用于人工验收：预习已完成 100%，复习进行中（保留进度，勿自动重置）** |
| QA 学生（RU） | `qa_ru` | `QAlocal2026!` | 俄语链接的测试账号；已分配 `new-hsk1`；当前进度 0、XP 0 |

- 登录用**用户名**，内部会映射成 `用户名@hsk3.local` 的 Supabase Auth 邮箱。
- **没有公开注册**，学生账号由教师端创建。
- 学生设备上限 **2 台**，教师 **5 台**；退出登录会释放设备槽，教师可重置学生设备。
- 单轨账号（后端已生效，本地与线上前端均已上线）：`ivanov01` 固定为英语，`qa_local` 为英语，`qa_ru` 为俄语；学生不能登录另一个链接（提示“用户不存在”）。教师账号仍可登录两个链接，教师端按当前链接显示对应学生。
- ⚠ 教师密码已在历史文档/聊天中出现过，建议之后修改。本文档请勿公开。

---

## 3. 功能清单

### 3.1 学生端

- 登录、已分配课程列表、课程详情、课时页、个人资料
- 学习顺序：**课前预习 → 视频 → 课后复习 → 综合测试**
  - 预习未完成，复习锁定；复习未通过，测试锁定
  - 直接访问未解锁 URL 也会被拦截
- **课时页状态简化**：模块卡片和“模块状态”列表只显示「开始 / 已完成」两种状态，不再显示百分比；进行中、未解锁、空模块等均显示「开始」，视频模块也是「开始」；只有确实完成（状态 completed 且该模块有问题）才显示「已完成」。锁定仍保留置灰与点击提示。
- **课前预习**：80 道任务
  - 组成：6 张导学/说明卡 + 13 张拼音组成卡 + 18 张汉字笔顺卡 + 15 道口语 + 10 道听力选择 + 18 道其他（语音规则、声调、拼音输入、词义、配对）
  - 导学内容：学习目标、3 段课文对话、绕口令、小语讲堂语音规则；每张拼音卡展示声母/韵母/声调组成，每个汉字旁有独立朗读按钮（点击用浏览器 TTS 读该字）
  - 可自动评分 43 道；学习卡（导学/拼音/笔顺/默写）不计分、不给 XP，也不进入评分分母
- **所有口语题目标都是至少两个汉字**：预习原「您」→「老师，您好」、「们」→「同学们好」、「好」→「好，谢谢」；复习单字改为「喝茶」「小狗」「小猫」「蔬菜」「门口」「吃饭」「好喝」「第二」；考试「茶」→「喝茶」。内容校验 + unit test 会阻止单字 speech 目标再次出现。考试/API 已验证“老师你好”“同学们”等常见识别变体可通过
- **识别失败兜底**：所有语音题在麦克风旁都有「识别不出来？改为文字输入」按钮（点击后可在输入框里输入刚才朗读的内容，系统照常判分/给分）；如果浏览器不支持识别，则直接显示文字输入框。这样即使识别不到文字也可以继续下一题，不会卡死。
- **手机底部导航遮挡修复**：Netlify 免费版注入的 HUD iframe（`#nl-badge-frame`）原本固定覆盖在右下角；在 `src/styles/base.css` 对 `#nl-badge-frame, #nl-hud-frame` 加 `display:none !important` 全局隐藏。生产手机视口验证：iframe `display:none`、尺寸为 0，原本被挡位置可点到底部导航，点击「Главная」正常跳转。
  - 错题逻辑：第一次错重试；第二次错显示正确答案和解析；错题加入末尾重做队列，直到做对
  - 预习不计分、不显示分数；必须全部自动评分题最终全对才完成
- **视频**：目前是文字占位（视频由教师提供），无视频播放/上传
- **课后复习**：70 道任务
  - 组成：10 张“根据拼音在草稿纸默写汉字”卡（点击查看答案）+ 15 道口语 + 10 道听力选择 + 35 道其他
  - 其他题围绕练习册“听读练”：听录音写声母/韵母、标声调、拼音输入、单词/词义配对、发音规则选择
  - 错题重试/队列逻辑保留
  - 曾经答错的题不计分、不给 XP；成绩按首次作答正确的比例计算；结果页标“不计分”；必须 **> 80 分**才解锁测试
  - 低于 80 分点击测试提示：**请将课后复习模块的分数提高到80分以上哦！**
- **综合测试**：10 道题，按练习册“二、听读练”的 5 类题型：2 道口语、4 道拼音听写输入（声母/韵母）、3 道声调、1 组 3 张图片→3 段对话配对
  - 答错只显示“Incorrect / 回答错误”，不显示正确答案、解析、正确选项高亮；点继续直接下一题，不重做、不进队列；错题不计分
  - 通过线 **80 分**；25 分钟倒计时；考试中退出有二次确认且不保存成绩
- **保存与继续**：预习/复习未完成时点退出（题目内 ✕、页面顶部返回箭头、浏览器返回都会触发），弹窗“是否保存当前进度？”；是=保存草稿并在下次继续，否=放弃当前 attempt 并从本模块开头重新开始
- **拼音组成卡**只在 HSK 1/2 显示；HSK 3 及以上由 `listExercises` 过滤
- **下一课锁**：上一课考试不足 80 分时下一课置灰，点击/直接访问都提示“需要将上一课的考试成绩达到80分以上哦！”
- **配对题**：左右两侧均可先选，再次点击已选项可取消选择；点击已配对的左侧或右侧项目可解除配对
- **音频**：点击播放/再次点击停止；继续时停止；语音题支持识别，不支持时手动输入降级
- **国际化**：RU 轨俄语在上、中文在下；EN 轨英语在上、中文在下；已做语言纯度扫描
- 成绩/答题记录页、答题详情、XP、连续学习天数、移动端适配

### 3.2 教师端

- 仪表盘和统计
- 创建学生（用户名/密码/显示名/课程/**RU 或 EN 学习链接**，默认当前链接）
- 学生列表、修改显示名/密码、重置学生设备
- 课程与分配管理
- 查看学生进度、成绩和答题详情
- 学生设备管理
- 教师页面同样有俄语/英语两种界面
- 教师账号可登录两个链接；教师端学生列表/课程分配/成绩/进度/设备只显示当前链接对应的学生

### 3.3 后台与安全

- 题目答案只在服务端判分，学生端拿不到答案键
- Supabase RLS：教师只能看到自己的学生，学生只能看自己的数据
- 设备会话绑定：学生 2 台、教师 5 台上限
- 进度、答题尝试、分数、XP 由服务端写入
- 4 个 Edge Functions：`create-student`、`register-device`、`check-device`、`submit-exam`
- 单轨学生账号：`profiles.locale` 固定 RU/EN；错误链接登录返回 USER_NOT_FOUND 并清除会话；学生 2 台设备、教师 5 台设备上限
- 免费实现：笔顺动画用 MIT 的 `hanzi-writer` + 本地 Arphic 许可数据；听力/口语用浏览器 TTS + Web Speech API（无付费服务）
- CORS 允许线上域名以及 localhost/局域网来源

### 3.4 内容现状与暂缺

- 1 门课程：`new-hsk1`（新 HSK 教程 1）
- 2 个课时：第 1 课《AI小语，你好！》已导入新题库；第 2 课是空入口（三个模块均为空）
- 第 1 课 160 道题：预习 80、复习 70、测试 10；旧 54 道题已归档（`is_active=false`，ordinal+1000，旧答题历史保留）
- 真实学生 `ivanov01` 已分配并归 EN 轨；测试账号 `qa_local`（EN）已分配、当前验收中（预习完成 100%，复习进行中）；`qa_ru`（RU）已分配、进度为空
- 暂缺：更多课时内容、第二课题目、独立对话/写作/文化/听力模块、视频内容；练习册 3 张对话图已用于考试配对

---

## 4. 当前进度（2026-12-23）

### 4.1 代码与发布状态

- **2026-12-23 已把本地 `main` 推送到 GitHub 并上线**：推送前 `origin/main` 为 `170f3a7`，本次 push 到 `eef338d`（21 个提交）；之后只有文档同步提交。Netlify 自动构建成功，线上新资源为 `index-8ywbtWuS.js`，可识别新的 stroke/pinyin/dictation 题型。
- 生产站点 EN/RU 已验证：两入口 HTTP 200；登录、25 分钟限时文案、新课时状态、考试须知弹窗、EN Continue 后 `⏱ 25:00`、RU 退出考试回课时页，共 12/12 通过。
- 云端 Supabase：迁移已应用到 `0010_graded_answers_only.sql`；`submit-exam`、`register-device`、`create-student` 已重新部署；`check-device` 未改。
- 云端题库：第一课 160 个 active 题（预览 80 / 复习 70 / 考试 10）；旧 54 题已归档 inactive（保留旧尝试/答案历史）；第二课 0 题。
- **两轨确认（2026-12-23）**：`qa_local`（locale en）与 `qa_ru`（locale ru）指向同一课程 `86bea502-540d-4336-9e01-a654faa93176`、同一课次记录和同一组 160 个 active 题目/答案 key（ID 签名一致，预习 80/复习 70/考试 10）；代码共用同一套路由与页面组件，只在 `src/main.jsx` 根据 `/en` 或 `/ru` 前缀设置 `LocaleProvider`/basename，并从语言字段取俄语或英语。两轨没有分叉题库或逻辑。

### 4.2 账号与数据快照

| 账号 | 角色 / track | 状态 |
|---|---|---|
| `ivanov01` | student / EN | 旧进度保留：预习 completed 100%、复习 completed 100%、XP 485、连续 1 天；测试未做；旧答题历史保留 |
| `qa_local` | student / EN | 测试账号；当前人工验收中：预习已完成 100%，复习进行中（保留进度） |
| `qa_ru` | student / RU | 新建的俄语测试账号；进度 0 / XP 0 / 设备 0 |
| `teacher` | teacher | 可登录两条链接；教师端按当前链接列出对应学生；教师验收用设备已清理 |

- 测试过程中创建的学生已删除；没有遗留自动化临时账号。
- `ivanov01` 的旧进度归 EN；RU 登录被拒，RU 侧无数据。
- 单轨结论采用：教师可登录两链接、创建学生可选 track（默认当前链接）、教师 5 台设备上限沿用账号级共用。如果 owner 想改成“教师每链接各 5 台”，需要另改。

### 4.3 测试结果（2026-12-23）

```
build OK
unit 52/52
test:db 51/51
content:check OK（160 题 + 第二课空模块）
i18n:check OK（0 missing / 0 stale）
Edge Functions esbuild 打包 OK

真实接口检查：
- 错误链接 register-device → USER_NOT_FOUND
- preview start total_questions=43；save-progress → resume_state；discard → 新 attempt
- exam start 返回 25 分钟 deadline_at

浏览器验收（本地 dev，临时脚本）：
- 单轨错误链接登录提示“Пользователь не существует / 用户不存在”
- 教师 EN 只显示 EN 学生、RU 只显示 RU 学生
- Lesson 2 初始锁定/点击提示/考试 ≥80 解锁；空 Lesson 2 正常打开
- 拼音组成卡、Hanzi Writer 笔顺 SVG、默写揭示
- 预览保存后从同一题（15 / 80）继续；选否后回到 1 / 80
- 考试倒计时、退出弹窗 2 选项、弹窗期间倒计时继续、退出无成绩
- 把 started_at 调早后重载 → 考试超时自动 finalize，显示结果页
- 俄语 QA /ru 登录后第一课内容为俄语+中文
- create-student track=en，profile.locale=en，课程分配 1
```

旧的测试脚本 `test:e2e`、`test:browser`、`test:flow`、`test:rules`、`test:locale` 仍按旧 54 题/共享账号写，尚未重写；目前不要把它们作为通过依据。

### 4.4 额度与安全

- Netlify：上次查询（2026-12-16）剩余约 150 credits，300/月，production deploy 15 credits；周期至 2027-01-07，2027-01-08 刷新。本地预览不耗 credits。
- 用户提供的新 Supabase PAT 已写入未提交的 `.env.local`；**全部部署/验证结束后建议撤销**。不要把 `.env.local` 提交或发到公开渠道。
- 本轮已完成 3 次 Edge Functions 部署（不耗 Netlify credits）。

---

## 5. 待验收、待发布、待后续

### 5.1 待您本地验收

1. 启动本地预览：双击 `start-local.bat` → <http://localhost:4173/en/login>（`qa_local`）与 `/ru/login`（`qa_ru`），密码均为 `QAlocal2026!`。
2. 验收清单：
   - 第一课预习 80 题：6 导学/说明卡、13 拼音卡、18 笔顺卡、15 口语、10 听力、18 其他；学习卡不计分
   - 复习 70 题（含 10 张默写卡）；错题不计分；>80 解锁测试
   - 考试 10 题按听读练 5 类；80 分通过；25 分钟倒计时；错题不重做、不计分
   - 预习/复习退出保存（是=继续，否=重头开始）；考试退出二次确认、弹窗期间计时不暂停
   - 拼音组成卡只在 HSK1/2 显示
   - 上一课考试 <80 时第二课置灰并提示；≥80 解锁；第二课为空
   - 单轨：EN 账号不能登 RU；RU 账号不能登 EN；教师按链接只看对应学生；创建学生可选 track
   - 上一批四规则：配对可取消、预习无分/全对、复习错题不计分、>80 门槛、考试错题只提示错误

### 5.2 已发布（2026-12-23）

- 本地验收通过后执行 `git push origin main`（从 `170f3a7` 到 `eef338d`），Netlify 自动构建并上线；线上新资源 `index-8ywbtWuS.js`。
- 生产验收 12/12 通过：EN/RU 登录页 200、登录、25 分钟限时文案、课时页仅开始/已完成、考试须知双按钮、EN Continue 后 `⏱ 25:00`、RU 退出考试回课时页。
- 两轨共库同题：同一课程/课次/160 题 ID；只按 `/en`、`/ru` 前缀切换界面语言。
- 旧的 `test:e2e` / `test:browser` / `test:flow` / `test:rules` / `test:locale` 仍按旧 54 题写，尚未改写；不要作为通过依据。
- 文档含账号密码；仓库可见范围请先处理第 2 节。

### 5.3 待后续开发 / 待定

- 旧的自动化测试脚本更新（E2E / browser / flow / rules / locale）。
- 第二课教材/练习册内容：用户计划 2026-12-24 上传；收到材料后再生成第二课题目。当前第二课仍为空模块入口。
  - 内容采集模板：[Lesson-02_内容与素材采集表.docx](docs/Lesson-02_内容与素材采集表.docx)（5 页，可直接上传为 Google Docs 或从 Word 导入）；同名 [Markdown](docs/Lesson-02_内容与素材采集表.md) 为复制版。含平台入口/账号、课名与三语简介、教材/练习册 PDF、视频课、听力 MP3、写字图片、命名规则与提交检查；密码留空由用户填写。
- 图片题全面支持：目前仅考试 1 组图片对话配对使用了练习册 3 张图；其他模块仍以文字/语音为主。
- 独立“对话 / 写作 / 文化 / 听力”模块（此前决定延后）。
- 视频播放/上传（当前文字占位）；更多课程/课时。
- 可选：将教师设备上限改为每链接各 5 台（当前为账号级共享 5 台，用户未明确要求改）。

---


## 6. 常用命令与本地预览

```powershell
cd C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform

# 启动本地预览（构建并运行在 4173，不耗 Netlify credits）
.\start-local.bat
# 或 npm run local

# 重置 QA 学生（qa_local）
.\reset-test-student.bat
# 或 npm run local:reset

# 测试
npm test
npm run test:db
npm run test:e2e
npm run test:browser
npm run test:flow
npm run test:rules
npm run test:locale

# 内容 / 文案检查
npm run content:check
npm run i18n:check
```

- 本地预览：<http://localhost:4173/ru/login>、<http://localhost:4173/en/login>
- 同一 Wi-Fi 手机：启动后终端会打印 `192.168.x.x:4173` 地址（上次为 `192.168.100.156`，可能随网络变化）
- 停止本地预览：结束对应终端，或告诉助手停止后台任务
- 本地预览和线上共用同一个 Supabase，数据库测试/账号操作会影响云端数据；请只用 QA 账号做破坏性测试
- 不要同时运行两个占用 4173 的本地预览

---

## 7. 本文档维护约定与更新记录

### 7.1 每次保存进度时必须检查

- [ ] 顶部“最后更新”日期
- [ ] 第 1.1 节代码/网站/数据库链接是否变化
- [ ] 第 2 节账号、密码、角色、分配
- [ ] 第 4.1/4.2 节本地与线上版本、未推送提交、后端已部署内容
- [ ] 第 4.3 节当前数据快照（必要时查询数据库）
- [ ] 第 4.4 节测试结果
- [ ] 第 4.5 节 Netlify credits / 安全提醒
- [ ] 第 5 节待验收/待确认/待发布/待开发
- [ ] 第 7.2 节追加本次更新记录
- [ ] 同时更新 `HANDOVER.md`

### 7.2 更新记录

| 日期 | 更新内容 |
|---|---|
| 2026-12-22 | 初版：整理全部功能、账号密码、当前进度、待验收/待发布/待开发、代码与数据库链接；加入维护约定 |
| 2026-12-23 | 新批次：第一课 160 题教学/练习册重出题、笔顺/拼音/默写/听说、保存与计时、考试 80 分与下一课锁、单轨账号；函数已部署、新题库已导入；更新账号、代码索引、验证结果和待办 |
| 2026-12-23（补充） | 拼音组成卡每个字增加独立朗读按钮，点击朗读对应汉字；已验证“你好”卡片 3 个按钮分别读出“你好/你/好” |
| 2026-12-23（补充2） | 保存弹窗覆盖所有返回入口：题目内 ✕、页面顶部返回箭头、浏览器返回；已用 11 项浏览器检查验证连续多次返回都会弹窗、保存后可续做、放弃后从 1 / 80 开始，考试返回也弹二次确认且计时不暂停 |
| 2026-12-23（语音修复） | 定位单字「您」「们」识别不稳：改为短语「老师，您好」「同学们好」，并把单字「好」改为「好，谢谢」；更新本地 JSON 并重新 seed 云端；验证常见误识别变体可通过 |
| 2026-12-23（日终） | 全部改动已提交本地（最新业务提交 74e4b1f），未推送；QA 已重置，本地预览已停止，明日继续验收 |
| 2026-12-23（次日继续） | 全模块移除单字语音目标（复习 8 个、考试 1 个）；加入语音题“识别不出来？改为文字输入”兜底（临时账号浏览器验证 6/6，手动输入判分正确）；unit tests 52/52；本地预览重新运行，QA 现有进度保留 |
| 2026-12-23（课时页状态） | 课时页所有模块进度只显示「开始 / 已完成」，删除百分比、继续、锁定、暂无练习等状态文字（锁定用置灰/点击提示保留）；视频与空模块显示开始；EN/RU 浏览器验证 8/8 |
| 2026-12-23（考试须知+本地2分钟） | Lesson test 卡片显示限时；每次进入考试先弹考试须知（继续考试/退出考试）；只有点继续才创建 attempt 并启动倒计时；本地 `.env.local` 设 2 分钟验收，生产默认 25；EN/RU 浏览器验证 12/12 + 俄语弹窗通过 |
| 2026-12-23（恢复25分钟） | 本地验收通过后，`.env.local` 的 VITE_EXAM_DURATION_MINUTES 从 2 恢复为 25；本地预览重新构建，页面/须知显示 25 分钟；生产默认仍 25 分钟；QA 进度保留 |
| 2026-12-23（发布上线） | 确认 EN/RU 共用同一路由/组件/课程和 160 题 ID、仅语言不同；推送到 GitHub main，Netlify 生产构建成功（index-8ywbtWuS.js）；线上 EN/RU 登录、25 分钟文案和倒计时、考试须知验证 12/12 通过 |
| 2026-12-23（手机HUD遮挡） | Netlify 免费版注入 `#nl-badge-frame` 遮挡手机底部导航；`base.css` 全局隐藏；提交 `aa3d102` 已推送并部署；手机生产视口验证 iframe 不显示、底部导航可点击。 |
| 2026-12-23（删除学生，已上线） | 教师学生管理新增删除按钮 + 需输入用户名确认；新 Edge Function `delete-student` 只允许教师删除自己名下学生并级联清除；接口验证 10/10、本地 UI 验证 10/10；函数已部署；前端已上线，生产 UI/级联删除验证 12/12 通过 |
| 2026-12-23（俄语拼音标签，已上线） | 修复 PinyinCard 俄语标签误用中文：声母/韵母/声调 → Инициаль/Финаль/Тон，并保留中文下行；EN 保持正常；本地浏览器验证 5/5；已上线，生产 RU 页面验证通过 |
| 2026-12-23（防刷新丢进度，已上线） | 自动保存快照（300ms 防抖）+ beforeunload 原生提示 + overscroll-behavior-y:none；刷新恢复同一题/反馈；自动保存验证 8/8、放弃退出回归 3/3；已推送上线，生产移动视口验证通过 |
| 2026-12-23（晚发布） | 将删除学生、俄语拼音标签、自动保存三项一起推送 GitHub main（f6e531d、80fbbcf、c7f6983），Netlify 新资源 index-8ywbtWuS.js / index-Cs8NOWs0.css；生产临时账号验证 12/12；本地预览随后停止 |
| 2026-12-23（日终） | 今日全部修改已保存并推送（最新业务提交 c7f6983；最终文档同步以 git log 为准）；线上验证通过，本地预览停止、无后台任务；明日计划：收到第二课教材/练习册内容后生成第二课题库 |
| 2026-12-23（第二课采集模板） | 新增 Google Docs 模板 docs/Lesson-02_内容与素材采集表.docx（5 页）与同名 Markdown：平台入口/账号、课名与三语简介、教材/练习册 PDF、视频课、听力 MP3、写字图片、命名规则、提交检查；密码留空由用户填写 |

---

## 8. 相关文档

- [README.md](README.md) — 项目安装、运行、测试命令
- [HANDOVER.md](HANDOVER.md) — 开发交接、详细历史与第 15–18 节近期工作记录
- [DEPLOYMENT.md](DEPLOYMENT.md) — Supabase / Netlify 部署说明
- [REVISION-PLAN.md](REVISION-PLAN.md) — 早期修改计划（历史文档，部分内容可能过时）

> 本文件是可编辑的纯文本 Markdown 文档；请直接用文本编辑器修改，并在每次保存项目进度时同步更新。
