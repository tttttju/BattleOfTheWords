# 主要背景音乐分场景替换 · 验证记录

## 方案与规则

- 五个音乐场景：大厅待机（`lobby`）、热血对战（`battle`）、首领决战（`boss`）、学习修炼（`study`）、星野探索（`explore`）。
- 每个场景可独立选用 5 首内置曲目中的任意一首（`Settings.bgmTracks` 持久化目标场景 → 内置场景曲，自映射不落盘），也可为该场景单独上传音频或录音（IndexedDB 槽 `bgm-scene-<scene>`）。
- 引擎优先级（`src/audio/bgm-options.ts` 的 `resolveBgmChoice`）：单场景自定义 > 旧版全局 `bgm` 自定义 / 打包 `bgm` 槽 > 所选曲目的紧张变奏 > 所选基础曲 > 所选场景的合成兜底。目标场景没有内嵌文件（如 `study`）或精简版无内嵌曲时，合成器也按被映射曲目的场景风格演奏。
- 兼容旧档：升级前上传的 `'bgm'` 全局自定义曲继续生效，并在「主要背景音乐」页顶部显示横幅与「清除统一替换」按钮；「全部恢复默认」同时清空全部自定义音频与内置换曲映射。
- 试听与关闭弹窗：点曲目选项立即替换、切到该场景并平滑交叉淡化试听；关闭弹窗恢复进入弹窗前正在播放的音乐场景，避免预览其他场景后停留在错误场景。

## 开发与自动化验证（2026-12-22）

- `npm run lint`：0 violations。
- `npm run typecheck`：通过。
- `npm test`：包含新增 [tests/bgm-replacement.test.ts](../../tests/bgm-replacement.test.ts)（映射清洗、槽位解析、选曲优先级、旧档解析、分场景自定义存储隔离与运行时接口）。
- 构建产物：`dist/星火学院.html` 约 67.2MB，`dist/星火学院-精简版.html` 约 56.6MB（未改动任何曲目文件，体积无新增音频开销）。
- 无头 Chromium 离线实测（完整版与精简版单文件，`file://` + Network offline，1920×1080 视口）：
  - 家长验证进入 → 「音效设置」默认显示 5 个场景卡片；
  - 弹窗内可见按钮设计尺寸均 ≥90×90px、按钮文字 ≥36px，弹窗和卡片无横向/纵向越界；
  - 第二行「热血对战」点「大厅曲」立即写入 `bgmTracks.battle = 'lobby'`，卡片状态与试听同步更新；
  - 「音效音色」页与「主要背景音乐」页切换正常，音效页保留 7 个原音效槽（原笼统的「战斗 BGM」槽已由分场景替换取代）；
  - 关闭后重新打开弹窗，内置换曲选择仍保留；点「全部恢复默认」后 `bgmTracks` 清空；全程无未捕获运行时异常。

## 新增备选曲母带（2026-12-22，盲听筛选中）

用内置 `text_to_music` 生成纯器乐母带，截取主歌稳定段经 `buildFfmpegArgs` 做 200ms 交叉淡化循环、44.1kHz 立体声 128k m4a 与响度归一化。原始母带和提示词/URL 记录保存在本地 `素材/bgm-candidates/`（gitignored，不入库），生产参数表在 [bgm-candidates.json](../../production/audio/bgm-candidates.json)。

| 候选 ID | 文件名（`src/assets/bgm/`） | 风格方向 | 母带 URL | 成品规格 |
|---|---|---|---|---|
| `lobby-alt-a` | `bgm-track-lobby-alt-a.m4a` | 大厅备选·轻快校园（木琴/马林巴/跳音弦乐/尤克里里，108 BPM） | https://aka.doubaocdn.com/s/bRirZPzrTC | 32.0s · 528KB · -22.3 LUFS · TP -6.8 dBFS |
| `lobby-alt-b` | `bgm-track-lobby-alt-b.m4a` | 大厅备选·星夜八音盒（八音盒/电钢琴/竖琴/弦乐铺底，82 BPM） | https://aka.doubaocdn.com/s/6jLasdjWPA | 32.0s · 517KB · -22.2 LUFS · TP -7.6 dBFS |
| `battle-alt-a` | `bgm-track-battle-alt-a.m4a` | 对战备选·铜管律动（切分铜管/放克贝斯/鼓组，124 BPM） | https://aka.doubaocdn.com/s/AIDJ28GQR6 | 32.0s · 528KB · -17.9 LUFS · TP -3.8 dBFS |
| `battle-alt-b` | `bgm-track-battle-alt-b.m4a` | 对战备选·复古街机（8-bit 琶音+现代电子鼓，136 BPM） | https://aka.doubaocdn.com/s/VbP9RZFIwh | 32.0s · 566KB · -18.3 LUFS · TP -2.4 dBFS |

- 版权拦截记录：另一版「活力冒险摇滚 140 BPM」提示词首次生成被平台曲库相似度检查拦截（非歌词问题），未重试原提示词，改用上述铜管放克方向生成成功。
- 筛选结果与正式标签：2026-12-22 用户盲听后确认「都留」，4 首全部转为正式内置曲目。内部 ID 与 `bgm-track-*.m4a` 文件名保持不变，正式显示名为「轻快校园曲 / 星夜八音盒曲 / 铜管律动曲 / 复古街机曲」，卡片短标签为「轻快曲 / 星夜曲 / 铜管曲 / 街机曲」。
- 候选验证：完整版离线 Chromium 中点击「备选·星夜」「备选·铜管」后，确认 `bgmTracks` 写入对应 ID，且 `AudioBufferSourceNode` 以 `loop=true` 实际播放了 32s 解码 Buffer，弹窗未越界、无运行时异常。候选曲使完整版单文件由约 67.2MB 增至约 70.1MB（约 +2.85MB base64 内嵌体积），精简版不内嵌、无体积增长。

## 待真人补记（并入 F04）

- 家长/儿童在真机触屏上点按「大厅曲 / 对战曲 / 首领曲 / 修炼曲 / 探索曲」试听并确认换曲听感满意；
- 用真实麦克风录一段声音确认替换效果与清除恢复；
- 不同浏览器对 m4a/mp3/ogg 解码兼容性（解码失败时当前表现为保留原曲播放，可在 F04 根据反馈补提示文案）。
