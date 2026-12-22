# 角色发音制作工作区

方案见 [docs/design/heroes/character-voice.md](../../docs/design/heroes/character-voice.md)。

运行时完全离线：本目录的母带与试听版都不打进游戏产物，只有 `scripts/voice/build-voice.mjs` 处理后的
32 kbps / 22.05 kHz 单声道 mp3 会进入 `src/assets/char-voice/`。

## 目录

| 路径 | 内容 | 是否入库 |
|---|---|---|
| `raw/` | 文生音频一次直出的 WAV 母带（44.1 kHz 立体声） | 否，本地保留 |
| `samples/` | 32 kbps AAC 试听版，用于盲听定调 | 是，仅作参考 |
| `manifest.json` | 每条样音的指令、文本、时长、体积、听辨重点 | 是 |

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
6. 回填 `manifest.json`：指令、模型、日期、文本哈希、校听结论。

> 生成指令里的负面约束固定写死：不要背景音乐，不要混响，不要念标题，不要拖长音，不要加笑声。
> 生僻字读音先按方案里的注音表写进指令，仍读错就换同音引导重生成，不改字幕迁就语音。

## 试听版为什么是 AAC

发布版是 mp3，与现有词音同一条解码路径。本机目前只有 `afconvert`（macOS 自带，不能编码 mp3），
所以 `samples/` 用 `afconvert -f m4af -d aac@22050 -b 32000 -c 1` 出 32 kbps AAC 试听版。
体积不能直接对照发布版：`afconvert` 的 m4a 每个文件多约 4.9 KB 容器开销，1 s 短句会翻倍；
预算一律按 mp3 的 4.2 KB/s 估算。
