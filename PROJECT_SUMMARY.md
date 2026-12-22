# HSK 3.0 学习平台 · 项目总结

> **文档类型：** 可编辑 Markdown 文本文档（记事本、VS Code、Typora、GitHub 均可编辑/查看）
> **最后更新：** 2026-12-23
> **维护约定：** 每次“保存项目进度”/提交代码/交接前，必须同步更新本文档和 [HANDOVER.md](HANDOVER.md)。
> **敏感提示：** 本文档包含内部登录账号、密码以及数据库/部署后台链接，请勿公开或发给学生；如需对外分享，请先删去第 2 节和第 1.1 节中的后台链接。

---

## 0. 最新进行中的批次（2026-12-23，未上线，待部署）

> 本节优先于下方旧状态。以下新功能已在本地实现代码与数据，但 **Edge Functions 还没有部署成功，新题库也还没导入数据库**。

**本轮新需求（来自教材/练习册图片）的完成情况：**

- 第一课新题库已在本地生成：`preview 80 / review 70 / exam 10`，总 160 题；第二课入口已生成，三个模块题目全为空。JSON 尚未导入云端。
- 新增题型：`stroke`（18 张汉字笔顺动画卡）、`pinyin`（13 张声母/韵母/声调组成卡）、`dictation`（10 张复习默写卡）。笔顺数据来自 MIT 许可的 `hanzi-writer` + Arphic 许可的 `hanzi-writer-data`，已放在 `public/hanzi-data`，无付费 API。
- 预习/复习各新增 15 道口语题、10 道听力选择题；考试 10 题按练习册“二、听读练”的 5 类题型出题（2 口语、4 拼音听写输入、3 声调、1 组图片对话配对，覆盖练习册 3 张图）。
- 拼音组成卡按课程 level 控制：HSK 1/2 显示，HSK 3 及以上在 `listExercises` 过滤。
- 考试通过线改为 80；上一课考试 <80 时下一课置灰，点击提示“需要将上一课的考试成绩达到80分以上哦！”（RU/EN/中文）；直接访问下一课 URL 也被拦截。
- 预习/复习：退出弹窗二选一（是否保存当前进度）；是=保存 `resume_state`，下次继续；否=discard 当前 attempt，下次重新开始。保存的队列/已答/反馈均可恢复（代码已完成，等函数部署）。
- 考试：25 分钟绝对截止时间，显示倒计时；退出二次确认“是否退出当前考试？”；是=放弃本次 attempt 且不保存成绩，否=继续且计时不暂停；弹窗期间超时仍会自动结束。超时后客户端自动 finalize。
- 单轨账号：数据库迁移 0009 已应用，`ivanov01 → EN`（其进度保留并归英语），`qa_local → EN`，新建 `qa_ru → RU`（密码同 `QAlocal2026!`，进度空）；`register-device` 拒绝错误链接并显示“用户不存在”；`create-student` 接受 track；教师端列表按当前链接过滤；创建学生表单加 RU/EN 选择。教师仍可登录两个链接。
- 相关迁移 `0008_new_exercise_types.sql`、`0009_single_track_accounts.sql`、`0010_graded_answers_only.sql` **已应用到云端 Supabase**。
- 本地 Edge Functions（`submit-exam`、`register-device`、`create-student`）及新增/修复逻辑已写好，但部署时返回 **401 Invalid access token**（旧 Supabase PAT 过期）。需要您在 `.env.local` 更新新的 `SUPABASE_ACCESS_TOKEN`。

**本地已验证（不依赖部署）：**

```
build OK
unit 51/51（含新内容计数/笔顺/拼音/听写/访问规则测试）
test:db 51/51（0008/0009/0010 迁移、考试 80 分线、学习卡不计分）
content:check OK（160 题 + 第二课空模块）
i18n:check OK（0 missing / 0 stale）
Edge Functions esbuild 语法打包 OK
```

**还差（需要新 Token 后完成）：**

1. 部署 3 个 Edge Functions。
2. 运行 `scripts/archive-old-lesson-01.mjs` 归档旧 54 题（保留旧 attempt 历史），再 `npm run seed` 导入新 160 题 + 第二课入口。
3. 在本地预览/浏览器验收新题型、保存/放弃、计时、单轨登录、教师端分轨和两级课程锁。
4. 更新旧自动化脚本（旧 E2E/flow/rules 基于旧 54 题和共享账号，需改写或替换）。
5. 重新更新本文件的完整当前状态、HANDOVER，最后和之前未发布的内容一起 `git push` + Netlify。

**重要：** 在新函数部署和新题库导入之前，云端数据库仍是旧 54 题；本地新题库 JSON 不影响线上。旧前端 + 已应用的新后端（单轨账号、80 分线等）会让线上处于部分混合状态，请尽快完成部署或先不要让学生使用。

---

## 1. 快速入口、技术栈与代码链接

### 1.1 代码、网站与数据库链接

| 用途 | 链接 | 说明 |
|---|---|---|
| 代码仓库（GitHub，main） | <https://github.com/Xiaoxingxing-cheyu/hsk3-platform> | 本地有未推送提交，线上 `main` 目前是 `170f3a7` |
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
| QA 学生 | `qa_local` | `QAlocal2026!` | 可随时重置的测试账号；已分配 `new-hsk1`；当前进度 0、XP 0 |
| QA 学生（RU） | `qa_ru` | `QAlocal2026!` | 俄语链接的测试账号；已分配 `new-hsk1`；当前进度 0、XP 0 |

- 登录用**用户名**，内部会映射成 `用户名@hsk3.local` 的 Supabase Auth 邮箱。
- **没有公开注册**，学生账号由教师端创建。
- 学生设备上限 **2 台**，教师 **5 台**；退出登录会释放设备槽，教师可重置学生设备。
- 单轨账号（后端已生效，界面待部署）：`ivanov01` 固定为英语，`qa_local` 为英语，`qa_ru` 为俄语；学生不能登录另一个链接（提示“用户不存在”）。教师账号仍可登录两个链接，教师端按当前链接显示对应学生。旧前端还没有完全同步这次的界面改动。
- ⚠ 教师密码已在历史文档/聊天中出现过，建议之后修改。本文档请勿公开。

---

## 3. 功能清单

### 3.1 学生端

- 登录、已分配课程列表、课程详情、课时页、个人资料
- 学习顺序：**课前预习 → 视频 → 课后复习 → 综合测试**
  - 预习未完成，复习锁定；复习未通过，测试锁定
  - 直接访问未解锁 URL 也会被拦截
- **课前预习**：28 道任务（8 张导学卡 + 20 道题）
  - 导学内容：学习目标、3 段对话、12 个生词及人名、语法“您 / 们”、绕口令
  - 题型：选择、声调、听音选词、词语配对、连词成句、汉字/拼音/翻译输入、跟读语音
  - 错题逻辑：第一次错重试；第二次错显示正确答案和解析；错题加入末尾重做队列，直到做对
  - **本地新规则（待验收）**：不计分、不给 XP、不显示分数；必须全部答对才完成
- **视频**：目前是文字占位（视频由教师提供），无视频播放/上传
- **课后复习**：16 道题
  - 错题重试/队列逻辑保留
  - **本地新规则（待验收）**：曾经答错的题不计分、不给 XP；成绩按首次作答正确的比例计算；结果页标“不计分”；必须 **> 80 分**才解锁测试
  - 低于 80 分点击测试提示：**请将课后复习模块的分数提高到80分以上哦！**
- **综合测试**：10 道混合题
  - **本地新规则（待验收）**：答错只显示“Incorrect / 回答错误”，不显示正确答案、解析、正确选项高亮；点继续直接下一题，不重做、不进队列；错题不计分
- **配对题**：左右两侧均可先选，再次点击已选项可取消选择；点击已配对的左侧或右侧项目可解除配对
- **音频**：点击播放/再次点击停止；继续时停止；语音题支持识别，不支持时手动输入降级
- **国际化**：RU 轨俄语在上、中文在下；EN 轨英语在上、中文在下；已做语言纯度扫描
- 成绩/答题记录页、答题详情、XP、连续学习天数、移动端适配

### 3.2 教师端

- 仪表盘和统计
- 创建学生（用户名/密码/显示名/课程）
- 学生列表、修改显示名/密码、重置学生设备
- 课程与分配管理
- 查看学生进度、成绩和答题详情
- 学生设备管理
- 教师页面同样有俄语/英语两种界面

### 3.3 后台与安全

- 题目答案只在服务端判分，学生端拿不到答案键
- Supabase RLS：教师只能看到自己的学生，学生只能看自己的数据
- 设备会话绑定：学生 2 台、教师 5 台上限
- 进度、答题尝试、分数、XP 由服务端写入
- 4 个 Edge Functions：`create-student`、`register-device`、`check-device`、`submit-exam`
- CORS 允许线上域名以及 localhost/局域网来源

### 3.4 内容现状与暂缺

- 1 门课程：`new-hsk1`（新 HSK 教程 1）
- 1 个课时：第 1 课《AI小语，你好！》
- 54 道任务：预习 28（含 8 张导学卡）、复习 16、测试 10
- 1 位真实学生 `ivanov01` 已分配该课程；QA 学生 `qa_local` 也已分配
- 暂缺：图片题、独立对话/写作/文化/听力模块、视频内容、更多课时内容

---

## 4. 当前进度（2026-12-22）

### 4.1 代码与发布状态

- 本地 `main`：`ab98771` + 本次总结文档提交
- 远端 `origin/main`：`170f3a7`
- **本地领先远端 7 个提交，工作区干净，尚未推送**
  - 原 6 个未推送提交：`7fbed0f`、`78298ca`、`1f4d5a0`、`2c6d19b`、`7baae29`、`ab98771`
  - 第 7 个：本次项目总结 + README/HANDOVER 链接更新
- 真正影响前端行为的未推送提交：`1f4d5a0`（四项新规则）、`2c6d19b`（考试隐藏正确选项）
- 其他未推送内容：本地预览/QA 工具、测试、文档、CORS 源码

**线上（Netlify 前端 `170f3a7`）已有：**

- 双链接、第一课全部内容
- 音频播放/停止、输入法提示
- 旧版错题重试队列（预习/复习/测试均重试）
- 旧版成绩/XP 显示
- 模块解锁（按“完成状态”）
- 语言纯度修正、教师端全部功能

**本地已完成、待验收（尚未上线前端）：**

1. 配对题两侧可取消、再次点击取消
2. 预习不计分/XP，必须全部答对
3. 复习首错不计分、结果页“不计分”、>80 解锁测试、专用提示
4. 测试答错只提示错误，不重做/不入队/不计分，隐藏正确答案和高亮

### 4.2 后端已经生效（重要）

以下**已经在云端 Supabase 项目中应用/部署**：

- 数据库迁移 `0007_module_scoring.sql`
- 新版 `submit-exam` 评分函数（`ever_wrong`、首次作答得分、预习 0 分、复习 >80 完成）
- CORS 本地来源允许

⚠ **因此当前线上是“新后端 + 旧前端”的混合状态。** 线上旧页面仍然：

- 预习结果仍显示分数/XP（后台实际已不再给预习加分）
- 测试答错仍会重试和进队列（但重做不再得分，完不成新规则的行为）
- 复习结果不标“不计分”，旧提示不是新的 80 分专用提示

当前正式用户只有 `ivanov01`，影响有限，但建议尽快验收并推送前端；如果新功能还要很久，也可以考虑先发布当前前端或暂时冻结线上使用。

### 4.3 当前数据快照（2026-12-22 查询）

| 账号 | 角色 | 课程分配 | 进度 | XP / 连续 |
|---|---|---|---|---|
| `ivanov01` | student | `new-hsk1` | 预习 completed 100%；复习 completed 100%；测试未开始 | XP 485；连续 1 天 |
| `qa_local` | student（QA） | `new-hsk1` | 无进度（已重置） | XP 0；连续 0 |
| `teacher` | teacher | — | — | — |

- 库里只有以上 3 个账号；没有遗留自动化测试账号
- `qa_local` 当前 `profiles.locale = en`；`ivanov01.locale = ru`（最后登录语言，不是固定 track）
- 教师活跃设备之前已清理；下次登录会自动重新绑定

### 4.4 最近一次测试结果（代码未变，仍有效）

```
build                OK
unit                 41/41
test:db              44/44
test:e2e             26/26
test:flow            failures=0
test:rules           failures=0
test:locale          findings=0
browser smoke        EN 27/27 · RU 26/26
```

### 4.5 额度与安全

- Netlify 免费计划：300 credits/月；**上次查询（2026-12-16）剩余 150 credits**；每次 production deploy 15 credits；周期到 2027-01-07，2027-01-08 刷新
- 本地预览不用 Netlify credits；局域网手机访问走本地 Vite
- Supabase 是免费项目；数据量小，不产生额外费用
- `.env.local` 有 `SUPABASE_ACCESS_TOKEN`（PAT）及其他密钥，未提交；全部发布完成后建议撤销 PAT
- 不要把 `.env.local`、service_role key、数据库密码写进公开文档或聊天

---

## 5. 待验收、待确认、待发布、待开发

### 5.1 待您本地验收

1. 配对题：左右两侧取消选择、解除配对、从右侧开始配对
2. 预习：无分数/XP，必须全部答对才能进复习
3. 复习：错题不计分、结果页标“不计分”；≤80 不解锁，>80 解锁测试；提示文案正确
4. 测试：答错只显示错误、直接下一题、不重做、不进队列、不计分、不显示正确选项

验收方式：双击 `start-local.bat`，用 `qa_local / QAlocal2026!` 登录。

### 5.2 单轨账号：规则已确定，尚未实现

已确定的规则：

- 一个学生账号只属于一个链接（RU 或 EN）；不能登录另一个链接。错误链接登录应提示“**用户不存在** / Пользователь не существует / User does not exist”
- XP、连续天数各自计算（账号本身就是单轨）
- 老师一次分配课程 → 按账号分别分配
- 设备限制：学生仍为每个账号 2 台（即每个链接 2 台）
- 教师端按链接分开显示进度
- 现有数据：`ivanov01` 归英语；俄语侧清空/无该账号数据

尚未确认的 3 个点：

1. 教师账号是否两个链接都能登录；每个链接是否只看到对应学生？（建议：可以，按链接只看对应学生）
2. 创建学生时是否选择 RU/EN（默认当前链接）？
3. 教师 5 台设备上限：两个链接共用 5 台，还是每个链接各 5 台？

确认后的预计成本：**3–5 小时**（约半天，含测试）。实现要点：固定学生 track、`create-student` 接受 track、`register-device` 校验并禁止改 track、登录错误映射为“用户不存在”、教师端按链接筛选、创建学生选 track、`ivanov01 → EN` 迁移、QA 分为 RU/EN 两个账号、更新全部测试。当前尚未写任何相关代码。

### 5.3 待发布 / 待推送

- 本地领先远端的 7 个提交全部尚未推送
- 等您验收当前四项规则、并整理好新功能需求后，把新功能一起加入，再执行：

```powershell
cd C:\Users\86189\Documents\deepseek-harness\default-workspace\hsk3-platform
git push
```

- 一次 `git push` 触发一次 Netlify production 部署（约 15 credits）
- 推送后我会做线上验证（browser / flow / rules / locale）
- ⚠ 推送后本文档也会进入 GitHub 仓库（其中含账号密码）；发布前如需保密，请先把第 2 节密码移除

### 5.4 待开发 / 待定

- **单轨账号功能**（见 5.2，待确认 3 个点）
- **您正在整理的新功能**：尚未发我，收到后会和当前改动一起本地测试、一起发布
- 图片题支持（尚未做）
- 独立“对话 / 写作 / 文化 / 听力”模块（此前决定延后）
- 视频播放/上传（当前仅文字占位）
- 更多课程与课时内容
- 目前两个链接仍共用同一份学习数据；单轨账号实现前，不要删除 `ivanov01` 的进度

### 5.5 建议的下一步

1. 本地验收四项规则
2. 确认单轨账号的 3 个问题
3. 把新功能需求发我，本地开发并更新本地预览
4. 全部确认后 `git push` 一起发布
5. 发布后线上验证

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

---

## 8. 相关文档

- [README.md](README.md) — 项目安装、运行、测试命令
- [HANDOVER.md](HANDOVER.md) — 开发交接、详细历史与第 15–18 节近期工作记录
- [DEPLOYMENT.md](DEPLOYMENT.md) — Supabase / Netlify 部署说明
- [REVISION-PLAN.md](REVISION-PLAN.md) — 早期修改计划（历史文档，部分内容可能过时）

> 本文件是可编辑的纯文本 Markdown 文档；请直接用文本编辑器修改，并在每次保存项目进度时同步更新。
