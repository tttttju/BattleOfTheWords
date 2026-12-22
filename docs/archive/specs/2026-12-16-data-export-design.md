# 单词擂台 · 游戏数据记录与导出方案

2026-12-16 · 设计稿 · 前提沿用 [star-academy.md](../../design/roadmap/star-academy.md)：**纯离线、不做远程统计和云同步**。数据只存在本机，由家长或教师手动导出，再交给开发侧做离线分析。

---

## 一、现状盘点

| 数据 | 位置 | 记了什么 | 上限 | 导出入口 | 主要缺口 |
|---|---|---|---|---|---|
| 匿名度量 | [metrics.ts](../../../src/core/analytics/metrics.ts) `metrics.v1` | open/home/start/first-q/end/after/daily-stamp/backup | 600 条环形缓冲（约 1～2 周） | 家长中心「导出试玩数据」 | `end` 没有胜者、结束原因、英雄、时长档、每题秒数、AI 难度；没有中途退出位置 |
| 对战战绩 | [history.ts](../../../src/core/analytics/history.ts) `matches.v1` | 词表、双方名字、胜者、用时、正确率 | **30 局** | 只能在弹窗里看 | 不含合作、巨龙和多学科题包；没有题型和配置 |
| 错词统计 | `missed.v1` | 英文错词的次数和局数 | 不限 | 只能在弹窗里看 | 不含选择题包；不知道误选了哪个干扰项 |
| 掌握度 | [mastery.ts](../../../src/core/learning/mastery.ts) `mastery.v1` | 每题档位、对错累计、每日聚合 `agg`、`sessions`、`calib` | 8 档案 / 1000 题 / 200 局 / 60 天 | 只在全量存档里 | 没有反应时，也没有单次作答明细 |
| 教师试玩 | [trial.ts](../../../src/core/modes/trial.ts) `trial.v1` | 4 局固定流程、出招次数、观察评级 | 只保留最近 1 组 | 「导出记录」 | 出招统计只在试玩模式里有 |
| 护眼时长 | [playtime.ts](../../../src/core/learning/playtime.ts) | 当日已用时长 | **只有今天** | 无 | 看不到历史趋势和触发限时的次数 |
| 全量存档 | [backup.ts](../../../src/core/platform/backup.ts) / [snapshots.ts](../../../src/core/platform/snapshots.ts) | 白名单键原样打包 | 4.5MB | 「导出存档」 | 用于迁移，不适合分析，而且带名字 |

**结论**：现在的数据能回答「孩子回不回来玩」这类留存问题，回答不了「题目难不难、平衡好不好、哪一步卡住」这类改进问题。主要短板有三个：

1. **没有逐题记录。** 反应时、误选的干扰项、超时和答错的区别、听音重播、跳过，这些信息只在战斗进行时存在，结束后就丢了。
2. **没有对局机制记录。** 大招、强化、守护、决胜时刻、血量走势、翻盘，只在教师试玩里统计过。正式对局是空白，平衡调整只能靠猜。
3. **导出零散。** 现在有 3 个入口、3 种格式，没有统一的 schema，也没有跨设备合并的工具，F04 家庭试用收回的文件只能手工整理。

---

## 二、设计原则

1. **本地优先，主动导出。** 不联网，不自动上传，每次导出都要过家长算术锁。
2. **分级隐私。** 匿名分析包里没有名字，档案名用本机加盐哈希代替；只有教师成绩表带真实姓名，并在导出前明确提示。自由文本（试玩备注）默认不进匿名包。
3. **不能影响游戏。** 写入失败静默处理；战斗中只在内存里攒数据，结算时一次写入。
4. **存储有上限。** 明细放 IndexedDB 滚动保存，localStorage 只放汇总。
5. **Schema 带版本。** 每个包都带 `schema`、`appVersion`、`build`（full/lite），分析脚本按版本兼容。

---

## 三、数据架构

```mermaid
flowchart LR
  subgraph 战斗内存
    E["引擎事件流 BattleEvent"] --> R["MatchRecorder：逐题 + 机制 + 血量采样"]
  end
  R -->|结算一次写入| IDB[("IndexedDB：wordarena-log")]
  R --> M["metrics v2 事件环形缓冲"]
  UI["界面 / 漏斗事件"] --> M
  P["护眼时长"] --> D["日汇总 daily.v1（60 天）"]
  M --> X{"导出中心（家长锁）"}
  IDB --> X
  D --> X
  MS["mastery / missed"] --> X
  X --> A["① 匿名分析包 .json"]
  X --> T["② 教师成绩表 .csv"]
  X --> B["③ 全量存档（现有）"]
  A --> S["scripts/analyze：多份合并成报告"]
```

### 3.1 新增：对局明细 MatchLog（IndexedDB）

每局结束后写入一条，正式对战、合作、巨龙、远征和多学科题包都记录。教师试玩也写入，但打上 `trial: true` 标记。

```ts
interface MatchLog {
  id: string; at: number; schema: 1;
  // 配置快照：决定这局怎么玩
  cfg: {
    mode: 'duel' | 'coop' | 'dragon' | 'forest' | 'daily' | 'review';
    subject: 'english' | 'math' | 'chinese' | 'science';
    qmode: QuestionMode; secPerQ: number; duration: string;   // 时长档
    packs: string[];            // 词表/题包 id，自建词表用哈希
    ai: AiDifficulty | null; solo: boolean; quick: boolean; trial: boolean;
    heroes: [CharacterId, CharacterId]; advanced: boolean;      // 进阶技能是否开启
  };
  players: [PlayerRef, PlayerRef];  // { pid: 加盐哈希, guest, age? }，不存名字
  end: {
    reason: 'ko' | 'time' | 'cleared' | 'defeated' | 'quit' | 'playtime-lock';
    winner: 0 | 1 | null; ms: number; pausedMs: number; pauses: number;
    sudden: boolean;            // 是否进入决胜时刻
    comeback: boolean;          // 胜者曾落后 ≥ 40% 血量
  };
  stats: [SideStats, SideStats];    // 正确/错误/超时/跳过、最大连击、伤害、大招/强化/守护/支援次数
  answers: AnswerRow[];             // 逐题明细（见下）
  hp?: [number, number, number][];  // 每 5 秒采样 [t秒, p1血, p2血]，用于画血量曲线
}

// 紧凑数组，单条约 30～40 字节
type AnswerRow = [
  t: number,        // 距开局毫秒
  side: 0 | 1,
  key: string,      // 'w:apple' / 'c:math-g3-012'，与 mastery 同一套 key
  qm: number,       // 本题题型（mixed 模式下实际出的类型）
  rt: number,       // 反应时 ms（openQuestion → answer，已扣除暂停）
  res: 0 | 1 | 2 | 3, // 对 / 错 / 超时 / 跳过
  pick: number,     // 选中的选项下标，-1 表示超时或跳过
  distractor?: string, // 答错时误选的选项文本（分析干扰项用）
  box: number,      // 作答前的掌握档位
  due: 0 | 1,       // 是否到期复习题
  replay: number,   // 听音重播次数
];
```

**体积估算**：每局约 40 题，单局约 2～3KB；保留最近 **500 局 ≈ 1.5MB**，按时间滚动淘汰。IndexedDB 不占 localStorage 的 5MB，也**不进全量存档**，以免撑爆 4.5MB 上限。

**挂接点**：
- [battle.ts](../../../src/ui/battle/battle.ts) 已经按顺序消费引擎事件（`question / correct / wrong / timeout / super / boost / sudden / ko`）。在同一处把事件交给 `MatchRecorder.feed(ev, now)`，在 `complete()` 里调用 `recorder.flush(summary)`。
- 反应时直接用引擎里的 `questionStartedAt`，暂停时引擎已经顺延这个时间戳（engine.ts:345），可以直接相减。
- 中途退出走 battle.ts:1600 的 `done:false` 分支，同样写一条 `reason:'quit'`，并记下 `answers.length`，用于定位玩家在第几题放弃。

### 3.2 升级：metrics v2（界面漏斗与健康度）

保持匿名，环形缓冲从 600 条扩到 **2000 条**，或迁到 IndexedDB。新增事件：

| 事件 | 字段 | 回答的问题 |
|---|---|---|
| `screen` | `name, from` | 各入口的使用率，玩家在哪个页面流失 |
| `entry` | `btn`（solo/duo/coop/daily/forest/replay-last…） | 首页双大按钮和次入口的点击占比 |
| `end` v2 | 原字段 + `reason, winner, heroes, dur, sec, ai, sudden` | 只看 metrics 也能分析平衡 |
| `guide` | `step, act: show/done/skip` | 新手指引在哪一步被跳过 |
| `setting` | `key, from, to`（只记枚举类设置） | 哪些默认值经常被家长改掉，比如护眼时长、题目秒数 |
| `lock` | `kind: playtime/parent-gate, act` | 护眼限制触发频率，家长延长或解除的频率 |
| `perf` | `boot ms, firstPaint ms, fpsP10, dpr, w×h, build` | 低端平板和投屏设备的性能 |
| `err` | `where, msg`（截断到 120 字） | 存储写入失败、音频解码失败、未捕获异常 |
| `audio` | `speech: ok/none, clip: hit/miss` | lite 版本机语音的可用率 |

### 3.3 新增：日汇总 daily.v1（localStorage，保留 60 天）

`{ 'YYYY-MM-DD': { min, games, opens, lockHit, bonusMin, firstOpenHour } }`。护眼时长现在每天清零，加这份汇总才能看出趋势，北极星指标「一周主动打开 ≥ 4 天」也能直接算。这份数据很小，可以进全量存档。

---

## 四、导出产品形态

所有导出都归到家长中心的 **「数据导出」** 分组，界面为一屏卡片，按钮 ≥ 90×90。

| 包 | 对象 | 内容 | 名字 | 格式 |
|---|---|---|---|---|
| **① 匿名分析包** | 开发 / 产品 | metrics v2 + MatchLog（可勾选最近 N 天）+ daily + 掌握度聚合（`agg`、`calib`、每档人数）+ 设备信息 + 中文摘要 | ❌ 用 pid 哈希代替 | `.json`，文件名 `单词擂台-分析-{装机短ID}-{日期}.json` |
| **② 教师成绩表** | 教师 / 家长 | 每人 × 每词表：局数、正确率、平均反应时、新掌握数、待复习数、Top 错题 | ✅（导出前二次确认） | `.csv`（UTF-8 BOM，Excel 直接打开），可选多表合一的 `.zip`，单文件内用纯 JS 打包 |
| **③ 全量存档** | 换机 / 恢复 | 沿用现有实现 | ✅ | `.json` |
| 本周战报 | 孩子 / 家长 | 沿用 F05，在界面内查看 | — | — |

**补充细节**
- **装机 ID**：首次启动生成 8 位随机串 `install.v1`，与名字无关，用来在合并多份文件时去重、区分家庭。
- **pid**：`hash(installSalt + 档案名)`，同一台机器上稳定，跨机器不可逆。
- **下载失败兜底**：复用 F03 的「全选复制」弹窗。导出 JSON 体积较大时，先给出精简版（不含 `answers`）。
- 匿名包导出后记一条 `backup`/`export` 事件，以后可以统计家长导出数据的意愿。

---

## 五、离线分析工具 `scripts/analyze/`

用零依赖的 Node 脚本把多份匿名包合并，生成 Markdown 报告和若干 CSV：`npm run analyze -- exports/*.json`。

| 报告章节 | 指标 | 对应的改进决策 |
|---|---|---|
| **留存与习惯** | 7 日活跃天数分布、北极星达成率、首开时段、单日分钟数、护眼触发率 | F04 决策规则；默认护眼时长 |
| **开局漏斗** | 打开→首题耗时 P50/P90、各入口占比、`screen` 路径、退出页 | 首页布局，是否继续砍步骤 |
| **局后行为** | 再战率、复习率、回首页率，按胜负和模式拆分 | 结算页按钮排序，失败安抚 |
| **题目难度** | 每题正确率 p、平均反应时、超时率、区分度（高分组正确率减低分组正确率） | 标出太难或太简单的题，修正数学/语文分档 |
| **干扰项质量** | 每题各错误选项的被选比例；从未被选的干扰项 | 重写无效干扰项；`content-validate` 加规则 |
| **计时设定** | 反应时分布对比每题秒数；超时集中在哪些年级和题型 | 每题默认秒数，听力题是否加时 |
| **对战平衡** | 英雄胜率（座位修正，排除 AI 局）、大招和强化使用率、决胜时刻触发率、翻盘率、时长分布 | [hero-balance](../../../tests/hero-balance.test.ts) 参数；B05 技能取舍 |
| **AI 陪练校准** | 各难度下玩家胜率（目标约为 简单 70% / 普通 50% / 困难 30%） | AI 正确率和反应时参数 |
| **合作 / 巨龙** | 通关率、合击与支援次数、谁先倒下 | 恶魔血量、偷袭频率 |
| **记忆曲线** | `calib` 各档实际正确率对比 `MASTERY_BOX_ACCURACY` 目标；到期复习命中率 | 间隔复习参数 |
| **成长节奏** | 解锁英雄所需局数的实际值对比 [legend-heroes.md](../../design/heroes/legend-heroes.md) 的估算 | 荣誉值数值 |
| **稳定性** | `err` Top 列表、性能 P10、lite 版本机语音缺失率 | 修 bug；设备兼容清单 |

报告第一屏给出 **「本期最该改的 5 件事」**，按影响人数乘以偏离程度自动排序。

---

## 六、分期计划

| 期 | 内容 | 价值 | 估时 |
|---|---|---|---|
| **P0**（F04 家庭试用前） | metrics v2 的 `end` 扩字段、`quit` 位置、`entry`/`screen`/`err`；daily.v1；装机 ID；匿名包合并现有 metrics、mastery 聚合和 daily | F04 收回的数据直接可用，不浪费一次试用 | 1～1.5 天 |
| **P1** | MatchRecorder + IndexedDB MatchLog（逐题、机制、血量采样）；匿名包加入明细；`scripts/analyze` 首版（难度、干扰项、平衡、AI 校准） | 支撑内容和平衡迭代 | 2～3 天 |
| **P2** | 教师成绩表 CSV/zip；perf 和 audio 事件；家长中心「数据导出」分组 UI 与新手指引更新 | 满足课堂场景，覆盖设备健康度 | 1.5 天 |
| **P3**（可选） | 分析报告生成 HTML 图表（离线单页）；在家长中心内展示血量曲线和题目难度榜 | 教师可以自助查看 | 按需 |

**测试要求**（照 F01 的惯例）：
- 匿名包 JSON 里不能出现 roster 中的任何名字（断言）。
- MatchLog 的滚动淘汰、损坏记录跳过，IndexedDB 不可用时降级为只写汇总。
- 反应时扣除暂停；跳过和超时分开计数。
- 合并脚本覆盖重复文件去重、schema v1/v2 混合输入。
- 写入失败不影响结算流程（模拟 `setItem` 抛错）。
- 按 AGENTS.md 同步更新 `guide.ts` 中家长中心的相关说明。

---

## 七、需要你决定的问题

1. **逐题明细是否收集干扰项文本？** 对内容改进最有用，但会让体积增加约 30%。备选方案是只记下标，再用题库反查。
2. **教师成绩表是否在本期实现？** 它是唯一带真实姓名的导出，需要你确认课堂场景是否真的需要。
3. **分析脚本的产出形式**：Markdown + CSV（快），还是离线 HTML 图表（直观，工作量 +1 天）？
4. **P0 是否赶在 F04 家庭试用之前上线？** 建议赶上，否则这次试用只能收回现有的 6 项汇总指标。
