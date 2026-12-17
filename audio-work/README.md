# AI 离线配乐制作工作区

运行时完全离线：这里的原始母带与 manifest 不打进游戏产物，只有经 `scripts/audio/build-bgm.mjs` 处理后的 48kbps MP3 会进入 `src/assets/bgm/`。

## 流程

1. 将 AI 音乐/音效模型生成的原始母带放到 `audio-work/raw/`（文件名与 `manifest.json` 的 `source` 对应，建议 WAV/MP3 44.1k 或 48k）。
2. 按 `manifest.json` 中每个条目的 `start` / `end` 对齐整数小节拍点；BGM 的 `end - start` 至少覆盖 16 小节循环段。
3. 在本机执行（需要 `ffmpeg`）：

   ```bash
   npm run audio:build             # 生成 src/assets/bgm/*.mp3 与 audio-work/bgm-size.json
   npm run audio:check             # 只校验 manifest 并打印计划，不处理音频
   npm run audio:build -- --only bgm-battle
   ```

4. 管线会裁切、对循环接缝施加 40ms 等功率交叉淡化、用 `loudnorm` 拉齐到目标响度、转码为 32kHz / 48kbps 单声道 MP3，并输出体积统计。
5. 重新 `npm run build` 后完整版通过 `bgm-clips.ts` 自动内嵌 `src/assets/bgm/` 的采样；`build:lite` 通过别名使用空实现，回退到 `src/audio/bgm-tracks.ts` 的 16 小节 Web Audio 合成编曲，体积不增长。

> 请确认所选模型/素材的商用与发行授权，并保留原创 Prompt 与生成记录。未放入采样时完整版也会自动回退合成编曲。
