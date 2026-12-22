# 单词擂台 · 家庭版 10 倍升级执行方案

2026-12-14 建档 · 前提：**家庭亲子 · 坚持离线 · 暂不收费** · 任务勾选与证据记在 [项目计划.md · F 家庭版](../../../项目计划.md#f--家庭版2026-12-14-起优先)

评估结论：工程健康（lint、类型检查、272 条测试全部通过），功能已经很多，但试玩计分表里只有帧率在无头浏览器测过，其余 7 项都没有真人数据。单文件 17.6MB，其中发音占 13MB 以上；档案只存在浏览器里，无法备份；科学只有 24 题。10 倍升级不靠继续加功能，靠“打开门槛 × 每天回来 × 真的学会 × 内容覆盖”这四项一起乘上去。

## 0. 目标与边界

**北极星指标**：孩子在没人提醒的情况下，一周里主动打开 ≥ 4 天。

| 指标 | 现状 | 6 周目标 | 数据来源 |
|---|---|---|---|
| 打开到可选玩家 | 未测 | ≤ 2 秒（2026-12-19 新增，替代体积上限） | `npm run e2e` |
| 首页到首题（快速开始） | 未测 | ≤ 5 秒 | M1 本机度量 |
| 首局后主动再战率 | 未测 | ≥ 70% | M1 |
| 7 日回访天数（中位数） | 未测 | ≥ 4 天 | M1 |
| 有错题时主动复习率 | 未测 | ≥ 50% | M1 |
| 档案可迁移 | 不支持 | 换浏览器后完整恢复 | M3 验收 |
| 单文件体积 | 17.6MB | 不设上限，只记录体积（2026-12-19 取消原 ≤ 10MB / ≤ 5MB 目标） | M0、M5 |
| 科学 / 语文题量 | 24 / 497 | ≥ 200 / ≥ 1,500 | M6 |

**不做**：云同步、远程统计、账号、付费；新英雄、新首领、新特效；教室淘汰赛；教师工具新功能（只修缺陷）。

**所有任务都要遵守的约束**（来自 `word-arena/AGENTS.md` 和 `scripts/check/lint-repo.mjs`）：
- 零运行时依赖；ES2017 和 Chrome 61 兼容，CSS 不用 flex `gap`，不用嵌套写法。
- UI 事件用 `onTap`；可点区域 ≥ 90×90；按钮文字 ≥ 36px；不依赖悬停或长按。
- 简体中文，文案短，像游戏不像说明书。
- 改了玩家能看到的功能，就要同步更新 `src/core/guide/guide.ts`、`docs/guides/guide.md` 和相关测试。
- 每个里程碑结束时，在 `word-arena/` 里依次跑通 `npm run lint`、`typecheck`、`test`、`build`。

## 1. 路线总览

```mermaid
flowchart LR
  M0["M0 基线与发音压缩<br/>0.5～1 天"] --> M1["M1 本机度量<br/>2 天"]
  M1 --> M2["M2 孩子首页 + 家长中心<br/>3 天"]
  M2 --> M3["M3 档案备份<br/>2 天"]
  M3 --> G{"家庭试用一周<br/>3～5 个家庭"}
  G --> M4["M4 本周战报<br/>2～3 天"]
  G --> M5["M5 精简版构建<br/>1～2 天"]
  G --> M6["M6 内容扩充<br/>持续"]
  M4 --> M7["M7 工程地基<br/>贯穿进行"]
```

开发约 11～13 人日，内容和试用另计。试用一周的数据决定 M4～M6 的先后顺序。

---

## M0 · 基线与发音压缩（0.5～1 人日）

**为什么**：内置发音是 96kbps、44.1kHz 的 MP3，占了 13MB 以上，也是单文件 17.6MB 的主要来源。改成 32kbps、22.05kHz 单声道，儿童跟读完全够用，体积约降到三分之一。

| 任务 | 文件 | 说明 |
|---|---|---|
| 体积报表 | 新增 `scripts/check/size-report.mjs` | 统计 `dist/index.html` 中各类内联资源（mp3、webp、js、css）的体积，输出到 `production/pronunciation/html-size.json`（已有这个文件，沿用格式） |
| 发音重编码 | 新增 `scripts/pronunciation/reencode.mjs` | 调用本机 ffmpeg：`-ac 1 -ar 22050 -b:a 32k -map_metadata -1`，原地覆盖 `src/assets/voice/**`，每个文件打印前后大小。一次性执行，提交产物 |
| 听感抽检 | — | 随机抽 20 个词，含长词、爆破音、/θ/ 音，人工确认清晰 |
| 修文档 | `README.md` | 删除或改正失效的 `升级规划.md` 链接，在 README 里记录新的构建大小 |

**验收**：单文件 ≤ 10MB；`tests/word-clips.test.ts` 和 `tests/pronunciation-tools.test.ts` 通过；抽检无明显失真。

---

## M1 · 本机度量（2 人日）

**目标**：不联网、不记名字，也能自动算出再战率、回访天数、开局耗时，由家长一键导出。

### 数据结构 · 新增 `src/core/analytics/metrics.ts`

```ts
export const METRICS_KEY = 'wordarena.metrics.v1';
const MAX_EVENTS = 600;            // 环形缓冲，约 60KB 以内

export type MetricEvent =
  | { t: number; e: 'open' }                                   // 应用启动
  | { t: number; e: 'home' }                                   // 首页可操作
  | { t: number; e: 'start'; mode: string; subject: string; ai: boolean; quick: boolean }
  | { t: number; e: 'first-q' }                                // 首题出现
  | { t: number; e: 'end'; mode: string; ms: number; done: boolean; acc: [number, number]; missed: number }
  | { t: number; e: 'after'; act: 'rematch' | 'review' | 'setup' | 'home' | 'next' }
  | { t: number; e: 'daily-stamp' }
  | { t: number; e: 'backup'; dir: 'out' | 'in' };

export function track(ev: Omit<MetricEvent, 't'>, now?: number): void;   // 写入 kv，失败静默
export function loadEvents(): MetricEvent[];
export function summarize(events: MetricEvent[], now: number): MetricSummary; // 纯函数
export function exportMetrics(now: number): string;                     // JSON：原始事件 + 汇总
```

`MetricSummary` 字段：`startSecMedian`（`home` 或 `open` 到 `first-q` 的中位数）、`rematchRate`（`end.done` 之后紧跟 `after: rematch` 的比例）、`reviewRate`（`missed > 0` 时选择 `review` 的比例）、`activeDays7` / `activeDays14`、`gamesPerDay`、`avgGameSec`，以及每项对应的分子和分母。

### 埋点位置（尽量少改）

| 事件 | 位置 |
|---|---|
| `open`、`home` | `src/app.ts` 的 `startApp`，以及 `ctx.go('home')` 挂载完成后 |
| `start`、`first-q`、`end` | `src/ui/battle/battle.ts`：开局、首题渲染，以及第 302 行 `recordBattleHistory` 和第 1092 行 `flushPlaytime` 附近 |
| `after` | `src/ui/screens/result.ts`：再战（第 444、451、571 行）、复习、设置、回大厅、下一关等按钮的回调 |
| `daily-stamp` | `src/core/learning/mastery.ts` 发星章的地方 |

### 导出入口
先放在现有“教师工具”面板（`home.ts` 第 137 行）里的「导出试玩数据」，M2 再移进家长中心。导出的 JSON 里附一段中文汇总，可以直接对照填写 `项目计划.md` 的计分表。

### 测试 · 新增 `tests/metrics.test.ts`
- 超过 600 条后丢弃最早的事件；kv 写入失败不抛异常。
- `summarize`：构造事件序列，验证再战率、复习率的分母只算有效样本；跨日回访天数按本地日期计算；没有数据时返回 `null`，不返回 0。
- 导出内容不含任何玩家名字（断言 JSON 里没有 roster 中的名字）。

**验收**：在本机连续玩 3 局并再战 1 次，导出的汇总显示再战率 1/3（或按实际情况）；`lint`、`test` 全部通过。

---

## M2 · 孩子首页 + 家长中心（3 人日）

**问题**：首页现在有 14 个以上的按钮（开始对战、词表管理、双人合作、远征、每日修炼、收藏室、今日复习、上次配置再玩、教师工具、战绩、音效、限时、主题、全屏……），孩子不容易找到“开打”。

### 新首页布局（1920×1080）

```
┌──────────────────────────────────────────────────────┐
│ [主题切换]                              [🔊] [⛶] [家长] │
│                                                      │
│        ┌──────────────┐   ┌──────────────┐            │
│        │   一个人打   │   │   两个人打   │  ← 主按钮 ≥ 360×200 │
│        └──────────────┘   └──────────────┘            │
│   [今日复习·N]  [每日修炼]  [星火远征]  [双人合作]  [收藏室] │
└──────────────────────────────────────────────────────┘
```

- **一个人打 / 两个人打**：有可用的上次配置（`lastGame()`）就沿用学科、题包和角色，把人数改成 AI 或双人后直接进战斗。没有就用默认快速局：英语一年级词表、焰对霜、短局、每题不限时，AI 选中档。
- 在 `setup.ts` 里抽出纯函数 `quickBattle(settings, players: 1 | 2): BattleParams`，放到新文件 `src/core/battle/quick.ts`，便于测试。
- 第二行入口沿用现有按钮，只调整样式和位置。
- 右上角「家长」进入家长中心，用 `playtime.ts` 里现成的 `createParentChallenge` 做算术验证。

### 家长中心 · 新增 `src/ui/screens/parent.ts`（在 `app.ts` 的 `ScreenName` 中注册 `'parent'`）

| 分组 | 内容（全部是现有功能搬家） |
|---|---|
| 学什么 | 完整开局设置（进入原 `setup`）、词表管理、题库管理 |
| 看进度 | 战绩与学习进度（`history-modal`）、本周战报（M4） |
| 管时间 | 护眼限时（`playtime-modal`） |
| 声音 | 音效设置（`sound-modal`） |
| 档案 | 存档、读档（M3）；导出试玩数据（M1） |
| 其他 | 教师工具（原样保留，折叠到最后） |

### 配套
- `src/core/guide/guide.ts`、`docs/guides/guide.md`：更新“首页”和“开局”相关篇目，入口名称要和界面一致。
- `src/styles/screens.css`：新增首页布局样式，遵守 Chrome 61 CSS 规则。
- 顺带拆分 `home.ts`：把首页按钮分组函数拆出来，避免继续变大。

### 测试
- `tests/quick.test.ts`：有或没有上次配置、上次配置失效、1 人对 2 人时生成的 `BattleParams` 都正确；AI 局的 P2 名字合法。
- 更新 `tests/guide.test.ts`，确保指引里引用的入口真实存在。

**验收**：首次打开时，从首页点到出第一题 ≤ 5 秒（M1 度量的 `startSecMedian`）；首页按钮 ≤ 10 个；进入家长中心必须先通过验证；原有功能在家长中心里都能找到。

---

## M3 · 档案备份与迁移（2 人日）

### 新增 `src/core/platform/backup.ts`

```ts
export interface BackupFile {
  app: 'word-arena'; kind: 'backup'; v: 1;
  exportedAt: number;
  keys: Record<string, string>;   // 原样保存 localStorage 里的字符串
}
// 白名单：settings、lists、choicepacks、mastery、matches、missed、collection、forest、
// guide、roster、playtime、audio、last-game、preset.*；不含 trial、metrics、lobby-still
export function buildBackup(now: number): BackupFile;
export function validateBackup(raw: string): { ok: true; file: BackupFile } | { ok: false; reason: string };
export function applyBackup(file: BackupFile): { written: number; failed: string[] };
export async function requestPersist(): Promise<'granted' | 'denied' | 'unsupported'>;
```

- **导出**：生成 Blob 下载文件，文件名 `单词擂台-存档-20261214.json`。如果下载失败（部分 iOS 下直接打开的 file:// 页面），改为在弹窗里显示文本，提供「全选复制」。
- **导入**：选择文件，或粘贴文本。先校验：`app`、`kind`、`v` 要匹配；键必须在白名单里；每个值都要能 JSON 解析，`settings` 还要过 `parseSettings`。界面先提示「会覆盖这台设备上的进度」，并提供「先存一份当前档案」按钮。确认后写入并刷新页面。
- **防清理**：首次完成一局后调用 `navigator.storage.persist()`（先检测是否支持），家长中心显示「已防清理 / 可能被浏览器清理」。
- **提醒**：如果有学习进度，且距离上次备份超过 14 天，家长按钮上显示小红点。
- **暂不做**：二维码（不能引入运行时依赖，体积也超出二维码容量）、多设备合并（v2 再按条目最近作答时间合并 mastery）。

### 自动存档快照（2026-12-15 追加）

- 新增 `src/core/platform/snapshots.ts`：复用 `buildPayload()` 生成白名单快照，写入 IndexedDB（`wordarena.snapshots.v1`），不占 localStorage 的 5MB 配额。
- 触发：打开页面、进入家长中心、结算页各尝试一次；5 分钟内节流，内容哈希相同不重复写。
- 保留：最近 7 个有快照的日期各一份，再往前每个自然周一份；改数据后当天只留最新副本，单份典型 30～150KB。
- 恢复：`applyBackup()` 原样写入，失败字段照旧报告；自动快照只解决误删和改坏，换设备仍靠导出文件。
- 关闭开关：`wordarena.snapshot-auto.v1` 为 `'0'` 时不再自动写；手动「立即存一份」不受影响。

### 测试 · 新增 `tests/backup.test.ts`
- 导出再导入后，所有白名单键内容完全一致。
- 拒绝错误的 app 或版本、白名单外的键、损坏的 JSON，以及含 `__proto__` 的对象。
- 写入失败（超出配额）时返回失败的键，不能只写了一半却提示成功。

**验收**：在 Chrome 上玩出进度，导出后到另一个浏览器导入，星章、收藏室、远征星数、自建词表全部恢复。

---

## 家庭试用关口（1 周，与 M4 并行准备）

- 招募 3～5 个家庭，孩子 6～11 岁，设备包括平板、笔记本、电视投屏各至少 1 台。
- 发 M3 的单文件，附一页家长说明：怎么打开、怎么导出试玩数据。
- 第 7 天收回导出文件，汇总到 `项目计划.md` 的计分表，同时补完 A06 和 B05 两项待验收任务。
- **决策规则**：
  - 再战率 < 50%：先回头改战斗节奏和结算页，暂缓 M6。
  - 回访天数 < 3：先做 M4 周报和每日修炼的提醒。
  - 家长反馈“打开慢、发不出去”：先做 M5。

---

## M4 · 本周战报（2～3 人日）

### 数据补充（`src/core/learning/mastery.ts`，向后兼容）
在 `MasteryProfile` 里加一个可选字段 `agg?: Record<string, [answered, right, newlyMastered]>`，按 `dayKey` 记录，只保留 60 天（复用 `MAX_DAYS`）。在 `applyAnswer` 中累计；档位升到 `MASTERED_BOX` 时，`newlyMastered` 加 1。旧档案没有这个字段时按 0 处理。

### 新增 `src/core/learning/weekly.ts`（纯函数）
`weeklyReport(profile, now)` 返回：本周练习天数、答题数、正确率、新掌握数、到期待复习数、易错前 5（按本周答错次数排序，带中文和英文）、与上周对比（箭头加差值）。

### 界面 · `src/ui/modals/weekly-modal.ts`
从家长中心「看进度」进入，按玩家切换。所有内容放在一屏内，方便家长截图发给家人。底部按钮「用易错词开一局」，直接开复习局（复用 `buildReviewBattle`）。

### 测试 · 新增 `tests/weekly.test.ts`
- 跨周边界（周日到周一）和跨年统计正确。
- 旧档案没有 `agg` 时不报错。
- 同一道题当天反复作答，不会重复计入“新掌握”。

---

## M5 · 精简版构建（1～2 人日）

- 新增脚本 `npm run build:lite`：用 `vite --mode lite` 构建，通过 `resolve.alias` 把 `src/audio/word-clips.ts` 换成一个空的 `word-clips.lite.ts`，不内嵌任何 mp3，改走现有的本机英语语音兜底。
- `copy-single.mjs` 额外输出 `dist/单词擂台-精简版.html`。`docs/index.html` 继续用完整版。
- 精简版在设置里显示一行提示：「这是精简版，发音使用本机语音」。
- 角色图用 PIL 按 q=75 重新压缩并对比画质，只采纳体积减少 ≥ 25% 且看不出差别的文件。

**验收**：精简版 ≤ 5MB；完整版功能不退化；没有本机英语语音的设备上，听力题会给出提示。

---

## M6 · 内容扩充（持续）

| 步骤 | 说明 |
|---|---|
| 题目格式 | 沿用现有 `ChoicePack` 和 `math-grade-questions.ts` 的数据结构，不新增格式 |
| 生产流水线 | 新增 `scripts/content/`，参考 `scripts/pronunciation`：①按教材单元写提示词，由 LLM 起草题目（在离线环境外完成，产物入库）；②`validate.mjs` 自动校验：唯一正确答案、四个选项不重复、干扰项长度差不过大、题干字数适合大屏、按年级检查用字；③人工抽检 20% |
| 优先顺序 | 科学（24 → 200 题，按小学 3～6 年级单元）→ 语文（497 → 1,500 题）→ 英语按课本单元打标签 |
| 新题型（1 种） | **看图选词**：复用 `src/assets/word-pics` 和 `tests/word-pics.test.ts`，题干展示图片，选项是英文单词。只改出题和题板渲染，不动战斗规则 |
| 测试 | 每个新题包都要通过现有的 `choice-questions`、`*-grade-packs` 测试，再加上 `validate.mjs` 的检查 |

---

## M7 · 工程地基（贯穿进行，约 3 人日）

- 动到哪个文件就顺手拆哪个：M2 拆 `home.ts`，把 `setup.ts` 中的快速开局逻辑抽到 `core/quick.ts`；M4 期间从 `battle.ts` 抽出“结算与记录”部分。
- **自动化回归**：把 `scripts/acceptance/a01.cjs`、`a06.cjs` 等 Playwright 脚本整理成 `npm run e2e`（Playwright 已在本机，不加入 package.json，避免违反依赖白名单）。主路径覆盖：首页、快速开局、答题、放大招、结算、再战、家长中心、存档和读档，并检查断网直接打开单文件。
- `项目计划.md` 的“F · 家庭版”任务段：M0～M7 每项完成后打勾并附上证据链接，沿用原有的维护方式。

---

## 风险与对策

| 风险 | 对策 |
|---|---|
| 手机横屏时 1920×1080 舞台缩小约 0.35 倍，文字偏小 | 主推平板、电脑和投屏；手机列为“能玩但不推荐”。M2 的快速开始按钮做大一些，减轻影响 |
| iOS 下直接打开 file:// 页面时可能无法下载文件 | M3 提供复制文本的兜底；家长说明里推荐用 GitHub Pages 在线版打开 |
| localStorage 容量约 5MB | M1 环形缓冲限制在 600 条；M3 导入前先估算总大小，超出就拒绝并提示 |
| 压缩后发音变差 | M0 人工抽检；不合格就改用 40kbps |
| 改版首页后老用户找不到入口 | 新手指引按篇提醒更新；家长中心里保留所有原入口 |

## 执行顺序

1. M0 → M1 → M2 → M3：约 7～8 人日，完成后进入家庭试用。
2. 试用一周，同时准备 M6 的内容流水线。
3. 根据试用数据，决定 M4、M5、M6 的先后，并记入 [进度与决策日志](../../../项目计划.md#进度与决策日志)。
