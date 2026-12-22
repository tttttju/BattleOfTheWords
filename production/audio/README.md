# AI 离线配乐制作工作区

运行时完全离线：这里的原始母带与 manifest 不打进游戏产物，只有经 `scripts/audio/build-bgm.mjs` 处理后的音频（默认 44.1kHz / 128kbps 立体声 AAC `.m4a`）会进入 `src/assets/bgm/`。

## 槽位清单（8 轨）

| 槽位 | 类型 | 说明 |
|---|---|---|
| `bgm-lobby` | 场景 | 大厅、设置、星火远征 |
| `bgm-battle` | 场景 | 双人 / 人机普通对战 |
| `bgm-battle-intense` | 变奏 | 对战决胜 / 红血时刻（无缝交叉淡入，不变调） |
| `bgm-boss` | 场景 | 合作打恶魔 / 云海巨龙 |
| `bgm-study` | 场景 | 每日修炼、收藏室 |
| `bgm-explore` | 场景 | 星火探索 · 森林营地 |
| `stinger-win` | 短乐句 | 结算胜利号角 |
| `stinger-lose` | 短乐句 | 结算温柔安抚和弦 |

## 流程

1. 将 AI 音乐/音效模型生成的原始母带放到 `production/audio/raw/`（文件名与 `manifest.json` 的 `source` 对应，建议 WAV/FLAC 44.1k 或 48k 立体声）。
2. 按 `manifest.json` 中每个条目的 `start` / `end` 对齐整数小节拍点；若使用默认的 `tail-wrap` 余韵回卷模式，母带在 `end` 之后保留至少 `1.5s`（`tailMs`）自然混响尾音。若母带没有多余尾音，可在单轨配置 `"loopMode": "crossfade"`。
3. 在本机执行（需要 `ffmpeg`）：

   ```bash
   npm run audio:build             # 生成 src/assets/bgm/*.m4a 与 production/audio/bgm-size.json
   npm run audio:check             # 只校验 manifest 并打印计划，不处理音频
   npm run audio:build -- --only bgm-battle
   ```

4. 管线默认执行：裁切 → **1.5s 余韵回卷无缝循环** → `loudnorm` 统一响度 → **44.1kHz / 128kbps 立体声 AAC (`.m4a`)**（可在 `manifest.json` 切回 `"format": "mp3"`）。
5. 重新 `npm run build` 后完整版通过 `bgm-clips.ts` 自动内嵌 `src/assets/bgm/` 的采样；`build:lite` 通过别名使用空实现，回退到 `src/audio/bgm-tracks.ts` 的升级版物理乐器拟真 Web Audio 合成编曲，体积不增长。

> 请确认所选模型/素材的商用与发行授权，并保留原创 Prompt 与生成记录。未放入采样时完整版也会自动回退内置合成编曲。
