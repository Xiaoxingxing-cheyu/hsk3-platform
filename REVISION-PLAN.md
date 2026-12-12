# 改版方案：俄语 / 英语 双入口（同一套内容）

> 状态：**待确认**（本文档只做设计，不改代码）
> 目标版本：v0.2.0
> 前置：新版 HSK 教材内容

---

## 1. 需求

| 项 | 内容 |
| --- | --- |
| 两个链接 | ① 俄语母语学生学汉语 ② 英语母语学生学汉语 |
| 教师后台 | **保持不变**（一个后台，管理所有学生） |
| 题目与内容 | 两个链接**完全一致**：同一套题、同一套答案、同样的顺序 |
| 区别 | 只有"解释语言"不同：界面文案、释义、语法说明 |

---

## 2. 核心设计：一套内容，两种呈现

**不要复制题库。** 复制会导致两份内容逐渐漂移，且教师端要维护两遍。

现有数据结构已经支持这件事：

```
exercises.prompt (jsonb)      → ru / zh / meanings.ru / meanings.en / words[].ru / words[].en
exercises.options (jsonb)     → 与语言无关（选项文本本身是汉字/拼音/俄语/英语）
exercise_keys.answer (jsonb)  → 与语言完全无关（正确答案不变）
exercise_keys.explanation_ru  → 需要补 explanation_en
```

改版后每道题：

```jsonc
{
  "type": "choice",
  "prompt": {
    "ru": "Выберите правильный пиньинь",     // 俄语轨显示
    "en": "Choose the correct pinyin",       // 英语轨显示
    "zh": "选择正确的拼音",                   // 两轨都显示（第二行）
    "option_format": "pinyin"
  },
  "answer": { "correct_option_id": "a" }     // 两轨共用
}
```

渲染规则：
- **俄语轨**：俄语在上，中文在下
- **英语轨**：英语在上，中文在下
- 汉字/拼音/释义卡片：中文 + 拼音始终显示；释义行按轨道显示 `ru` 或 `en`
- 若某题缺 `en` → **回退到 `ru`**（避免半成品出现空白）

---

## 3. 链接形式（推荐子路径）

```
https://hsk3-platform.netlify.app/ru/login     ← 发给俄语学生
https://hsk3-platform.netlify.app/en/login     ← 发给英语学生
```

实现方式（改动很小）：

1. 应用启动时读 URL 第一段：`/en` → 英语，其余 → 俄语
2. `<BrowserRouter basename={locale === 'en' ? '/en' : '/'}>`
   → 现有所有 `<Link to="/student">` 自动变成 `/en/student`，**不用逐个改**
3. Netlify 的 `public/_redirects` 已经写好 `/* /index.html 200`，`/en/*` 硬刷新不会 404

备选（不推荐）：`ru.xxx.com` / `en.xxx.com` 两个子域名——要两条 DNS、两个站点、两套环境变量，维护成本翻倍。

---

## 4. 界面文案：从内联改成字典

现状：所有文案写成 `<Bi ru="Войти" zh="登录" />`（约 200 处）。

改版方案：

```jsx
// 组件层
<Bi k="login.submit" zh="登录" />   // 内部按 locale 取 ru/en
```

- 新增 `src/i18n/ru.js`、`src/i18n/en.js` 两份字典
- `<Bi>` 支持三语：`{ ru, en, zh }`，按当前 locale 取第一行
- 中文永远第二行（保持现有双语排版规则）
- 英语文案需要一轮审校（机器直译会有生硬感）

---

## 5. 教师端

界面**不改**，只增加信息：

- 学生列表加一列"轨道"：`RU` / `EN` 徽章
- 来源：学生**第一次从哪个链接登录**，写入 `profiles.locale`（默认 `ru`）
- 教师可按轨道筛选（可选）

---

## 6. 数据库变更（迁移 0005）

```sql
alter table public.profiles      add column if not exists locale text not null default 'ru'
  check (locale in ('ru','en'));
alter table public.exercise_keys add column if not exists explanation_en text;
```

其余表**不动**。题目、答案、成绩、设备限制全部共用——两个轨道的学生在同一套数据里，
教师看到的是一张总表。

---

## 7. 工作量分解

| # | 任务 | 预估 | 阻塞项 |
| --- | --- | --- | --- |
| 1 | i18n 脚手架 + `/en` 路由 + locale 上下文 | 0.5 天 | 无 |
| 2 | 界面文案 RU → EN 字典（约 200 条） | 1–1.5 天 | 需要审校 |
| 3 | 内容层：新教材 JSON 增加 `en` 字段 | 取决于教材 | **新教材** |
| 4 | 迁移 0005 + Edge Function 写入 locale | 2 小时 | 无 |
| 5 | 教师端"轨道"列 | 2 小时 | #4 |
| 6 | 测试：`test:browser` 增加英语轨用例 | 2 小时 | #1–#2 |
| 7 | 部署（Netlify 自动 + 函数重发） | 0.5 小时 | #4 |

---

## 8. 需要你确认的 4 件事

1. **新教材的英文释义由谁提供？**
   a) 教材自带英文版 → 我按结构导入
   b) 只有中文/俄文 → 我用现有 `en` 字段补全或翻译（需要您抽查）

2. **两个链接的账号是否要隔离？**
   a) 共用账号池（同一学生 /en 也能登录）—— 推荐，简单
   b) 严格隔离（俄语轨账号不能登英语轨）—— 需要在 profiles 加约束

3. **新教材的课程结构是否与现在一致？**
   现在是：课程 → 课 → 三个模块（预习 / 视频 / 复习）+ 综合测试。
   新书如果有"对话""写字""文化"等新模块，需要先定结构。

4. **旧内容怎么处理？**
   a) 保留「学」这一课作为示例，新教材并存
   b) 清空旧课程，只留新教材

---

## 9. 兼容与风险

| 风险 | 处理 |
| --- | --- |
| 现有学生 `ivanov01` 没有 locale | 迁移里默认 `ru`，不影响 |
| 英语文案不地道 | 上线前抽 20 条给您审校 |
| 两个链接被搜索引擎重复收录 | 加 `noindex`，或不做 SEO（内部教学平台） |
| 同一学生两个链接都开 → 设备占满 | 保持不变：2 台上限；教师可重置 |
| 内容里漏了 `en` | 渲染层回退 `ru`，不会白屏；`npm run content:check` 会提示缺失 |

---

## 10. 上线后的样子

```
https://hsk3-platform.netlify.app/ru/login   俄语学生
https://hsk3-platform.netlify.app/en/login   英语学生
https://hsk3-platform.netlify.app/teacher    教师（不变）
```

两个链接指向同一个数据库、同一套题目、同一个教师后台；学生端的语言由链接决定。
