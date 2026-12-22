# 内置英语示范发音升级 · 制作流水线

设计稿：`docs/archive/specs/2026-12-08-builtin-pronunciation-design.md`。
本目录脚本负责制作与发布流程中的可自动化环节；读音对错、音色偏好、教学清晰度
仍由人工盲听与校听判定。所有候选与中间产物放在 `src/assets/` 之外
（默认 `production/pronunciation/`），避免被构建误收录（§1）。

## 环境准备

- 制作机安装 `ffmpeg` / `ffprobe`（校验用），Node 22+。
- 供应商 API 密钥只从制作机环境变量读取，不写入仓库与脚本。
- 先与供应商确认生成音频允许随游戏离线分发，并记录模型、音色标识、计费单位和价格日期。

## 流程与命令（在 `word-arena/` 下运行）

| 步骤 | 命令 | 对应设计稿 |
| --- | --- | --- |
| 提取词表与释义，生成提示词、制作记录、冲突登记、资源清单、样音计划 | `node scripts/pronunciation/extract-words.mjs` | §2、§3.1、§3.2、§3.5 |
| 样音盲听（旧版 vs 候选音色 A/B，文件命名 `<词>--<来源>.mp3`） | `node scripts/pronunciation/blind-listen.mjs <样音目录> --seed 20261208` | §2 |
| 候选 / 成品音频机械校验 | `node scripts/pronunciation/check-audio.mjs <目录…>` | §3.3、§3.4 |
| 记录升级前资源清单 | `node scripts/pronunciation/verify-release.mjs paths` | §4 |
| 发布前资源校验（路径对照、词键唯一、可解码） | `node scripts/pronunciation/verify-release.mjs assets` | §4 |
| 构建前后 HTML 字节数记录与差值 | `verify-release.mjs html record` → 构建 → `html diff` | §4 |

## 各输出文件

`extract-words.mjs` 写入 `production/pronunciation/`：

- `manifest.json` — 当前内置音频的词键、合并释义、所属词表、样词标记、多释义标记。包含主题词表、研究与论证、一至五年级及剑桥分级词汇。
- `prompts.json` — 逐词生成输入（正文只传目标词；多释义词把释义放进指令字段，生成前需先完成 `conflicts.csv` 评审）。
- `conflicts.csv` — 同键多释义单独登记，由教学评审确定本期词义后再录制。
- `production-record.csv` — 每词一行制作记录：词键、释义、输入参数已填好；生成批次、文件哈希、校听结论、返修原因由制作负责人回填。
- `paths-baseline.json` — 内置音频相对路径清单，供 `assets` 子命令核对。
- `sample-plan.md` — 十个样词的听辨重点与盲听入选条件。

`blind-listen.mjs` 写入 `<样音目录>/blind/`：打乱后的 `t01.mp3…`、试听表 `blind-sheet.csv`、答案表 `answer-key.csv`（先收好，听完再对）。

## 提示词版本

`lib.mjs` 里的 `TTS_INSTRUCTION` 是锁定的提示词（`PROMPT_VERSION = 'v1'`）。
改写指令必须升级版本号，并把改动记录到 `production-record.csv` 的输入参数列，
改动后的样音需重新过盲听。

## 校验口径

- 机械检查：单声道、44.1 kHz、码率 ≥ 96 kbps、可完整解码、时长 0.15–8 s、
  起音空白 ≤ 350 ms、收尾空白 ≤ 450 ms、样本峰值 ≤ −1 dBFS（比设计建议的
  −1 dBTP 真峰值更严格）、无全静音。阈值可用 `check-audio.mjs` 的选项调整。
- 人工检查（无法自动化）：词义对应读音、重音、清晰度、自然度；错读、漏音、
  截尾、额外口播、失真一律返修；第二位评审批复争议词与返修词。
- 项目检查沿用仓库四条命令：`npm run lint` / `typecheck` / `test` / `build`。
- 离线实机：断网、无本地英语音色的设备，试听设置页、听力题重播、结算页点读，
  确认同词同音；双人听力依次播放，退出听力场景即停。
