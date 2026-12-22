# 单词擂台 · AI 离线配乐与动态混音升级设计稿

2026-12-16 · 设计稿 · 前提沿用 [star-academy.md](../../design/roadmap/star-academy.md) 与 [AGENTS.md](../../../AGENTS.md)：**运行时纯离线单文件、零外部 API、兼容 Chrome 61、全部原创**。

核心思路：**开发期使用音乐/音效大模型离线生产高质量原创素材，经自动化管线裁剪无缝循环并轻量化编码后打进完整版；运行期采用「AI 成品底轨 + Web Audio 动态交互层」纯离线混音**，精简版（`build:lite`）自动回退到升级后的 Web Audio 合成引擎，保持 0 体积增长。

---

## 一、现状诊断

当前音频实现位于 [audio.ts](../../../src/audio/audio.ts)（1,759 行）与 [types.ts](../../../src/audio/types.ts)：

1. **循环过短，易听觉疲劳**：战斗 BGM 固定 150 BPM、仅 **4 小节（约 6.4 秒）** 机械重复，缺少 A/B 段落变化和鼓点加花，一局 1～2 分钟重复 10～20 遍。
2. **裸波形干声，缺少空间层次**：`triangle / sawtooth / sine` 直接输出，缺少铺底和弦（Pad）和轻空间混响/延迟，听感偏蜂鸣器。
3. **非战斗场景全静默**：`startBgm()` 仅在 [battle.ts](../../../src/ui/battle/battle.ts) 调用，大厅、星火远征、每日修炼、收藏室均无氛围音乐。
4. **风格与动态偏单薄**：`playful` 仅 8 个固定音符且未响应 `boss / intense` 分层；`src/assets/sfx/` 加载机制虽已存在，但目前为空目录且仅支持单一 `bgm` 槽位。

---

## 二、总体架构：AI 成品底轨 + Web Audio 动态层

```mermaid
flowchart LR
  subgraph 开发期离线生产 production/audio
    AI["音乐/音效大模型<br/>（Lyria / ElevenLabs / ACE-Step 等）"] --> RAW["原始母带 .wav/.mp3"]
    RAW --> PIPE["scripts/audio/build-bgm.mjs<br/>拍点裁切 + 40ms 无缝淡化 + loudnorm + 48kbps"]
    PIPE --> ASSETS["src/assets/bgm/*.mp3"]
  end
  subgraph 运行期纯离线
    ASSETS --> FULL["bgm-clips.ts（完整版内嵌）"]
    LITE["bgm-clips.lite.ts（精简版空实现）"] -.-> MIX["audio.ts 双轨混音器"]
    FULL --> MIX
    SYNTH["Web Audio 合成引擎<br/>（16 小节 + 轻延迟，精简版兜底）"] --> MIX
    MIX --> DYN["动态控制层<br/>Crossfade / 决胜提速 / 滤波 / 朗读与大招避让"]
  end
```

| 层面 | 负责内容 | 完整版 | 精简版（`build:lite`） |
|---|---|---|---|
| **底轨（质感）** | 多场景无缝循环主乐、结算短乐句 | **AI 生成原创 MP3**（+1.0～1.2 MB） | 回退升级后的 Web Audio 合成（+0 KB） |
| **动态层（交互）** | 400ms Crossfade、决胜提速/提亮、连击点缀、朗读与大招避让 | Web Audio 实时控制 | Web Audio 实时控制 |
| **高光音效** | 大招、召唤、宝箱、护盾、KO 等 6～8 个音效 | AI 拟音短采样（~180 KB） | Web Audio 合成 |
| **超短 UI 音** | 按钮轻点、作答选中、倒计时滴答 | Web Audio 零延迟合成 | Web Audio 零延迟合成 |

---

## 三、大模型选型与生产分工

| 素材类型 | 推荐模型方向 | 选型要点 |
|---|---|---|
| **场景配乐（BGM Loops）** | 云端：**Lyria / ElevenLabs Music / Suno / Udio**<br>本地开源：**ACE-Step / Meta MusicGen (Large/Melody)** | 云端编曲拟真度最高，需确认商用/发行授权；本地开源零版权顾虑，适合按固定 BPM/调性批量生成「普通 + 紧张」变奏 |
| **结算短乐句 & 高光 SFX** | **ElevenLabs Sound Effects / Stable Audio Open** | 生成 1～3 秒高质感器乐短乐句与魔法/木偶拟音，避免纯波形刺耳感 |

---

## 四、场景曲目规划与统一 Prompt 规范

围绕「云海学院 · 微缩木偶」世界观，所有曲目统一采用 **C 大调 / A 小调家族** 与**一致的音色基底**，保证跨场景切换自然和谐。

**通用基底词（所有 BGM 共用）**：
> `whimsical miniature puppet theater, floating sky academy, warm marimba, celesta, pizzicato strings, soft woodwinds, Nintendo and Ghibli inspired, clean loopable game BGM, instrumental only, no vocals, warm acoustic mix`

| 槽位 | 场景 | 情绪与配器 | 目标时长 | BPM | 目标响度 | 48kbps 预估体积 |
|---|---|---|---:|---:|---:|---:|
| `bgm-lobby` | 大厅 / 星火远征 | 温暖八音盒 + 马林巴 + 轻弦乐 | 32s | 96 | -22 LUFS | ~190 KB |
| `bgm-battle` | 普通对战 | 弹性拨弦贝斯 + 木琴主旋律 + 轻快军鼓 | 40s | 132 | -18 LUFS | ~240 KB |
| `bgm-boss` | 合作恶魔 / 云海巨龙 | 低音大鼓 + 铜管/弦乐脉冲 + 英雄号角动机 | 40s | 142 | -18 LUFS | ~240 KB |
| `bgm-study` | 每日修炼 / 收藏室 | 极简竖琴/钢琴琶音，舒缓不抢注意力 | 30s | 84 | -22 LUFS | ~180 KB |
| `stinger-win` | 结算胜利 | 4s 明亮铜管与木琴收尾号角 | 4s | — | -16 LUFS | ~25 KB |
| `stinger-lose` | 结算惜败 | 3s 温柔木琴安抚和弦 | 3s | — | -16 LUFS | ~20 KB |
| 6～8 个高光 SFX | 大招 / 召唤 / 宝箱 / 护盾 / KO / 答对星火 | 0.6～2s 拟音短采样 | 共 ~10s | — | -12 LUFS | ~180 KB |
| **总计** | — | — | — | — | — | **≈ 1.08 MB（约占完整版 3.9%）** |

**分场景 Prompt 示例**：
- **大厅 (`bgm-lobby`)**：`<通用基底>, gentle sunny morning floating island mood, music box and soft marimba melody, calm 96 BPM, cozy and inviting`
- **普通对战 (`bgm-battle`)**：`<通用基底>, upbeat playful duel, bouncy pizzicato bass, bright marimba lead, crisp light snare groove, energetic 132 BPM, kid-friendly excitement`
- **首领战 (`bgm-boss`)**：`<通用基底>, heroic cloud dragon boss battle, dramatic timpani, warm brass horn motif, driving strings ostinato, adventurous 142 BPM, exciting not scary`
- **每日修炼 (`bgm-study`)**：`<通用基底>, peaceful study garden, delicate harp and felt piano arpeggio, minimal percussion, focused 84 BPM`

---

## 五、离线后处理管线与运行时动态控制

### 5.1 离线音频管线（复用 `production/pronunciation/` 模式）

- **工作目录**：`production/audio/`（存原始母带、Prompt 清单 `manifest.json`、体积报表 `bgm-size.json`，不打进最终产物）。
- **批处理脚本**：`scripts/audio/build-bgm.mjs`（调用本机 `ffmpeg`）：
  1. 按 `manifest.json` 中配置的精确起止时间（对齐 16/32 小节拍点）裁切；
  2. 首尾施加 **40ms 等功率交叉淡化（crossfade loop）**，消除循环接缝爆音；
  3. 用 `ffmpeg loudnorm` 统一拉齐各场景响度（避免盖过 `-14 LUFS` 的英语朗读）；
  4. 统一转码为 **48kbps / 32kHz MP3** 输出到 `src/assets/bgm/`，并输出体积统计报表。

### 5.2 运行时动态交互

1. **场景平滑切换（Crossfade 400ms）**：维护双 `AudioBufferSourceNode` + 独立 `GainNode`，从大厅进战斗或切入结算时 400ms 交叉淡入淡出，避免硬截断。
2. **决胜时刻 / 红血 / 恶魔狂暴动态增强**：
   - 对正在播放的战斗底轨平滑提速 `playbackRate`（`1.0 → 1.05`，Chrome 61 原生支持）；
   - 打开 `BiquadFilterNode` 高架提亮 + 叠加 Web Audio 轻量高频节拍脉冲（无需多塞一整首紧张 MP3）。
3. **连击升温**：连对 ≥ 3 题叠加轻击节拍，连对 ≥ 6 题在答对瞬间触发清脆星火和声点缀。
4. **智能避让（Ducking）**：沿用 `setBgmDuck(true)`，在**英语朗读**与**大招蓄力/释放**瞬间平滑压低 BGM 至 22%，结束后恢复。
5. **性能与省电保护**：
   - 音频解码采用懒加载（首次解锁后按当前场景优先解码），不拖慢首屏启动；
   - `lowFx` 省电模式下关闭额外滤波器与混响叠加层，仅保留单轨基础播放；
   - 完整版/精简版通过 `src/audio/bgm-clips.ts` 与 `src/audio/bgm-clips.lite.ts` 在 [vite.config.ts](../../../vite.config.ts) 中做别名隔离。

---

## 六、代码改动范围

| 文件 | 改动说明 |
|---|---|
| [src/audio/types.ts](../../../src/audio/types.ts) | 新增 `BgmScene = 'lobby' \| 'battle' \| 'boss' \| 'study'`；扩展 `startBgm(scene?)`、`setBgmIntensity(combo)`、`playStinger('win' \| 'lose')` |
| `src/audio/bgm-clips.ts` / `bgm-clips.lite.ts`（新增） | 完整版 `import.meta.glob` 加载 `src/assets/bgm/*.mp3`；精简版导出空映射 |
| `src/audio/bgm-tracks.ts`（新增） | 拆出 Web Audio 16 小节多场景合成编曲（精简版兜底，减轻 `audio.ts` 体积） |
| [src/audio/audio.ts](../../../src/audio/audio.ts) | 实现双轨 Crossfade、场景切换、`playbackRate` 动态提速、轻延迟空间总线与 `lowFx` 降级 |
| [vite.config.ts](../../../vite.config.ts) | `lite` 模式增加 `bgm-clips` → `bgm-clips.lite.ts` 别名 |
| `src/ui/screens/{home,forest,daily,collection,result}.ts` & [battle.ts](../../../src/ui/battle/battle.ts) | 接入各场景 `startBgm(scene)`、大招避让与结算短乐句 |
| `scripts/audio/build-bgm.mjs`（新增） | AI 原始母带 → 无缝循环裁切 + `loudnorm` + 48kbps MP3 批处理脚本 |

---

## 七、分期计划与验收

| 期 | 内容 | 验收标准 | 估时 |
|---|---|---|---|
| **M1 · 架构与合成兜底** | 多场景 `BgmScene`、Crossfade、大招避让、决胜提速、`bgm-clips` 完整/精简隔离、Web Audio 16 小节升级 | 断网打开精简版与完整版，各场景音乐切换平滑、听力朗读正常压低音量、`lint/typecheck/test/e2e` 全通过 | 1～1.5 天 |
| **M2 · AI 生成与管线** | 建 `production/audio/` 与 `scripts/audio/build-bgm.mjs`，用大模型生成并筛选 4 首 BGM + 2 段结算乐句接入完整版 | 无缝循环无爆音、响度一致不盖人声、完整版增量 ≤ 1.2 MB、精简版增量 0 KB | 0.5～1 天 |
| **M3 · 高光音效升级（可选）** | 用 AI 音效模型替换大招、召唤、宝箱、护盾、KO、答对星火等 6～8 个音效 | 单文件总增量 ≤ 200 KB，老设备无解码卡顿 | 0.5 天 |
