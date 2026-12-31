# 角色发音制作工作区

方案见 [docs/design/heroes/character-voice.md](../../docs/design/heroes/character-voice.md)。

运行时完全离线：本目录的母带与试听版都不打进游戏产物，只有 `scripts/voice/build-voice.mjs` 处理后的
32 kbps / 22.05 kHz 单声道 mp3 会进入 `src/assets/char-voice/`。

## 目录

| 路径 | 内容 | 是否入库 |
|---|---|---|
| `raw/` | 文生音频一次直出的 WAV 母带（44.1 kHz 立体声） | 否，本地保留 |
| `samples/` | 32 kbps AAC 试听版，用于盲听定调 | 是，仅作参考 |
| `manifest.json` | 样音与正式四槽清单：指令、文本、母带、`release`、`buildSource`、`codeHash`（去标点文本哈希）、`mp3Sha256`（成品哈希） | 是 |

## 槽位

每位角色固定四槽（首领两槽），键名即文件名后缀 `<id>-<kind>.mp3`：

| 槽位 | 内容 | 时长上限 | 触发 |
|---|---|---|---|
| `name` | 纯名字，不带后缀，供认字（文本=`nameZh`） | 0.8 s | 图鉴、收藏室、选人点击，可连点复读 |
| `call` | 报名词，含角色名与性格短句 | 1.8 s | 对局开场（双人错开 700 ms） |
| `super` | 招式名，取 `superZh` 原字 | 1.15 s | 放大招、守护者召唤 |
| `end` | 胜者一句，≤9 字 | 1.6 s（目标 0.8 s） | 结算 320 ms 后 |

## 流程

1. 文案先进代码（`voiceLine` / `superZh`），作为唯一文本源；改文案必须重录。
2. 每条角色用内置文生音频出 1 条 3～5 s 音色母带，盲听挑一条放 `raw/<id>-master.wav`。
3. 以母带为参考（`@音频1`）续写四条台词（`name`/`call`/`super`/`end`），保证同一角色跨条同人。`name` 槽指令另加"只念名字本身，不带任何后缀台词"。
4. `node scripts/voice/check-voice.mjs` 做机械校验，再按方案做人工盲听（名字条 100%，其余抽 20%）。
5. `npm run voice:build` 归一化并编码入 `src/assets/char-voice/`（需要 `ffmpeg`，参数同
   [production/pronunciation/reencode.mjs](../../scripts/pronunciation/reencode.mjs)：`-ac 1 -ar 22050 -b:a 32k -map_metadata -1`）。
6. 回填 `manifest.json`：指令、模型、日期、校听结论，并在试听通过后用 `node scripts/voice/refresh-voice-hashes.mjs` 同步 `codeHash` / `mp3Sha256` 等门禁字段。

> 生成指令里的负面约束固定写死：不要背景音乐，不要混响，不要念标题，不要拖长音，不要加笑声。
> 生僻字读音先按方案里的注音表写进指令，仍读错就换同音引导重生成，不改字幕迁就语音。

## 试听版为什么是 AAC

发布版是 mp3，与现有词音同一条解码路径。本机目前只有 `afconvert`（macOS 自带，不能编码 mp3），
所以 `samples/` 用 `afconvert -f m4af -d aac@22050 -b 32000 -c 1` 出 32 kbps AAC 试听版。
体积不能直接对照发布版：`afconvert` 的 m4a 每个文件多约 4.9 KB 容器开销，1 s 短句会翻倍；
预算一律按 mp3 的 4.2 KB/s 估算。

## 文本哈希与清单门禁（O05 已收口）

`npm run voice:check` 先运行 `scripts/voice/voice-gate.mjs` 做文本哈希与清单完整性门禁，通过后再逐条做机械校验：

1. **名单与清单一致**：`src/characters.ts`（含 `guardians.ts`）的 56 位可选角色四槽共 224 槽，必须与 `CHAR_VOICE_FAMILY`、`build-voice.mjs` 的 `SOURCES`、`src/assets/char-voice/*.mp3` 以及 `manifest.json` 四槽条目一一对应——无缺失、无重复、无孤儿 mp3；旧目录 `src/assets/beast-voice` 不得残存。
2. **文本哈希（防改了文案没重录）**：`name`/`call`/`super` 的 `codeHash` 必须与代码 `nameZh`/`voiceLine`/`superZh`（guardians 对应 `name`/`voice`/`move`）及 manifest `text` 的去标点归一 sha256 一致。句末 `！`/`。` 差异不误报，字词增删改立即报「文案已改未重录」。`end` 无代码字段，其 `codeHash` 绑定 manifest 记录的实际朗读文本。
3. **成品哈希绑定**：`mp3Sha256` 必须与磁盘上 `src/assets/char-voice/<id>-<kind>.mp3` 实际字节一致，`release` 与 `buildSource` 与 `SOURCES` 对齐；重编码或替换 mp3 未同步 manifest 即失败。

**重录后的同步顺序**：替换源 WAV 并确认 manifest 条目的 `text` 等于实际录音文本后，依次执行 `npm run voice:build` → `node scripts/voice/refresh-voice-hashes.mjs`（自带防误刷保护：若 `text` 与代码字词不一致会拒绝写哈希）→ `npm run voice:check` 与内部 ASR 自检 → 用户试听验收。未获用户验收的条目不得标为验收通过。

## 诗人系列四槽专属配音（32 句，已验收并两版内嵌）

八位诗人（`src/poets/catalog.ts` 编号 101～108）原为 `name`/`end` 两槽 16 句；2026-12-31 用户反馈「新增诗人放大招没有语音」并追加「报名词也添加」后，补齐 `call`（`catalog` 的 `voice`）与 `super`（`move`）各 8 句，两批分别试听并获用户「验收通过」，现为完整四槽 32 句：

- 槽位文本（`poetTextBySlot`）：`name`＝「我是＋名字！」（`speechText(p,'name')`）、`call`＝`p.voice`、`super`＝`p.move`、`end`＝名句＋「！」（`speechText(p,'end')`）。
- 资产在 `src/assets/poet-voice/<id>-<kind>.mp3`（32 kbps / 22.05 kHz 单声道，32 条合计 170.2 KB，时长 0.88～1.59s），`src/audio/poet-voice.ts` 通过独立 `import.meta.glob` 内嵌，因此**完整版与精简版都包含这 32 句预录 mp3**；精简版其余 56 位角色仍仅 `name` 走 `speechSynthesis` 兜底，不会把 224 条角色 mp3 拖进精简包。
- 每位一个专属音色母带（`raw/poet-<id>-master.wav`）同源续写四槽；发布源 WAV 为 `raw/poet-<id>-<kind>-release.wav`（`production/voice/raw/` 已 gitignore，不进 git），`build-poet-voice.mjs` 可从这 32 个源 WAV 确定性重建 32 个 mp3（新增 16 条与试听通过件 SHA-256 一致）。
- 构建脚本：`npm run poet-voice:build`（`scripts/voice/build-poet-voice.mjs` 的 `POET_SOURCES`，转码参数与 `build-voice.mjs` 一致）。
- 清单与门禁：清单写在 `manifest.poetLines`（共 32 条，不放 `samples` 四槽集合）。`voice-gate.mjs` 的 `evaluatePoetVoiceGate` 核对 8 人名单、`POET_SOURCES`、`poet-voice/*.mp3` 与 `poetLines` 四方恰好 32 条，且四槽 `codeHash` 分别绑定上述代码槽位文本真值（与 `poets.test.ts` 同源），改任一句台词未重录即拦截。
- 机械校验：`npm run voice:check` 校验 224 条角色四槽＋32 条诗人四槽共 **256 条零豁免**；诗人时长上限 `POET_LIMITS`：`name` ≤1.5s、`call` ≤1.8s、`super` ≤1.15s、`end` ≤1.6s，峰值 ≤ −0.9 dBFS 等指标与其余条一致。运行时 `poet-voice.ts` 用 `<audio>` 自然播完（不加墙钟定时器截尾），`call`/`super` 调用 `beginSpeechDuck()` 压低背景音乐，同名重播、跨诗人与跨角色互斥、静音拦截，`preload` 支持四槽预载。
- 诗人重录同步：替换 `raw/poet-<id>-<kind>-release.wav` 并同步 `manifest.poetLines` 对应条目的 `text` 后，执行 `npm run poet-voice:build` → `node scripts/voice/refresh-voice-hashes.mjs`（会一并刷新 `poetLines` 与 `samples` 哈希并校验文本与代码一致）→ `npm run voice:check` → 用户试听验收。
