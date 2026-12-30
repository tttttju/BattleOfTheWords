# 双渲染模式方案：2D 与 3D 可选

2026-12-17 · 目标设备 Mac 与 M 系列 iPad · 全角色 3D 品质优先 · 2D 与 3D 并存可切换

本文承接[角色生产与渲染方案](../heroes/character-production.md)的路线 A 与 D，把「样板验证」推进为「双后端并行」。教室大屏与其他平板不在保证范围。

## 一、已拍板的前提

| 项 | 设定 |
|---|---|
| iPad | 仅保证 M 系列（iPad Pro 11/13、iPad Air M 系列），iPadOS 26+，横屏，只通过 HTTPS 托管访问，不支持本地文件打开 |
| Mac | Chrome / Safari，开发与家庭使用；离线单文件版仅供 Mac 双击打开 |
| 渲染 API | WebGL2 为基线；WebGPU 作为后期可选加速（见第八节 P5） |
| 覆盖范围 | 44 位可选角色（12 初始 + 16 西游与山海 + 16 传说守护者）、9 位首领与恶魔全部制作 3D；玩家自定义角色除外 |
| 品质 | 3D 以「明显优于现有 2D 精灵」为底线，不以省面为目标 |
| 并存 | 2D 是一等公民；玩家在设置里选择，战斗中也能切 |

## 二、总体思路：一个舞台协议，两个渲染后端

战斗界面不再直接操作角色图片，改为向「舞台」发事件。舞台有两个实现，共用同一套事件与同一份战斗引擎。

```
battle.ts（题板、计时、触控、HUD）
   │  StageEvent：mount / setCharacter / play(clip) / hit / awaken / ko / ult / facing / fxLevel
   ▼
StageRenderer 接口（src/ui/battle/stage/types.ts）
   ├── SpriteStage   现有 DOM + WebP 姿态图，行为不变，抽成独立模块
   └── WebGLStage    Three.js，上半屏舞台；自定义角色用精灵贴片同台显示
```

- 事件只描述「发生了什么」，不含渲染细节。伤害、连击、胜负仍由 `engine.ts` 判定。
- 两种舞台读同一份 `CharacterDef`、同一份觉醒与装扮状态，切换渲染不改存档。
- 动作名统一为八段：`idle / run / attack / hit / win / awaken / ultimate / ko`。2D 用姿态图切换，3D 用动画片段交叉淡化，事件名一致。
- 低特效（`Settings.lowFx`）对两个后端同时生效：2D 减 CSS 动画，3D 减短绒层数、关阴影与泛光，但不关闭 3D。

## 三、玩家怎么选

设置新增 `renderMode: '2d' | '3d' | 'auto'`，旧存档缺省视为 `auto`。

| 场景 | auto 的行为 |
|---|---|
| WebGL2 可用 | 进 3D |
| 非 M 系列 iPad 或老 Mac | 仍进 3D，但动态分辨率会把像素比降到 1.0 兜底；家长中心可手动固定 2D |
| WebGL2 不可用、上下文丢失两次、模型加载失败 | 本局降为 2D，题板与血量不中断，右上角提示一次 |
| 自定义角色 | 永远用玩家上传的图片作精灵贴片，与 3D 角色同台 |
| 3D 资源尚未到位的角色 | 过渡期内用精灵贴片；P3 完成后不再存在这种情况 |

入口：家长中心「画面风格」三选一；战斗暂停面板放「切换 2D / 3D」快捷键。切换入口与提示同步写入 `src/core/guide/guide.ts` 及练习、测试，按钮文字 ≥ 36px、可点区域 ≥ 90×90，不依赖长按。

## 四、3D 品质规格（Mac / M 系列 iPad 预算）

| 项 | 可选角色 | 首领与恶魔 | 说明 |
|---|---|---|---|
| 三角面 | ≤ 60k | ≤ 120k | 目标 GPU 是 Apple GPU，面数不是瓶颈；瓶颈在填充率与材质切换 |
| 贴图 | 身体 2K、战甲 1K | 2K | 目标 KTX2（Basis）压缩；团团 v4 实测仍是 256px PNG（见 P2 行待办） |
| 单个 GLB | ≤ 1.5 MB（量化 + meshopt 后） | ≤ 3 MB | 解码器内嵌在 three 的 `meshopt_decoder.module.js`，离线单文件可用 |
| 材质数 | ≤ 4 | ≤ 6 | 身体、战甲、眼睛、特效各一 |
| 骨骼 | ≤ 40 关节 | ≤ 60 | 按第六节的骨架模板复用 |
| 动作 | 八段，交叉淡化 120ms，受击用叠加层 | 五段（idle / attack / hit / ko / intro） | 受击不打断出招 |
| 光照 | 1 盏主光 + 阴影（Mac 2048²，iPad 1024²）、1 盏轮廓光、共享 PMREM 环境贴图、ACES 色调映射 | 同左 | 品质感主要来自光照与绒面，不来自面数 |
| 短绒 | 4 层壳，仅身体 | 按需 | 低特效 1 层 |
| 后期 | 半分辨率泛光、FXAA | 同左 | 低特效关闭泛光 |
| 像素比 | Mac 上限 2，iPad 上限 2 | 同左 | 动态分辨率：连续 2 秒平均帧时 > 20ms 则降 0.25，最低 1.0 |
| 帧率目标 | iPad 60 FPS，最慢帧 < 33ms；Mac 60 FPS | 同左 | 双 3D 同屏、同时放大招 |

## 五、制作流水线：3D 为母版，2D 派生

每位角色先出 3D，再从 3D 渲染 2D 姿态图。两种模式剪影、比例、配色天然一致，装扮也能共用一份部件。

1. **设定**　高清立绘与正、侧、背三视图，定普通与觉醒两套造型。
2. **粗模**　Meshy / Tripo / 混元 3D 出块面，或 Blender 直接雕。团团的程序化网格只适用于球体仓鼠，不作批量方案。
3. **修形与拓扑**　Blender 套用对应骨架模板重拓扑到预算内，整理 UV，重点检查短四肢、大拳套、耳、尾的穿插。
4. **材质**　Substance 或 Blender 绘制，输出底色、法线、粗糙度。
5. **绑定与动作**　套用模板骨架与共享动作，只单独制作 `ultimate` 与 `awaken`；觉醒战甲作为可分离网格，供装扮挂点复用。
6. **导出与压缩**　GLB → `gltf-transform`（resample、prune、dedup、quantize、meshopt）→ `scripts/check/check-models.mjs` 把关（已实现，见 `scripts/models/compress-models.mjs`；改用 meshopt 是为了单文件离线版能内嵌解码器）。
7. **派生 2D**　用同一光照从模型渲染 1024px 高的姿态图，再按现有插画风格轻修。现有精灵多为 310～620px，舞台角色框 370×438 CSS px 在 iPad 上实际需要 ≥ 900px，这一步同时解决模糊。
8. **自定义角色**　不做 3D，保留现有上传流程；3D 舞台上以带光照的精灵贴片显示。

`check-models.mjs` 检查项：三角面上限、最大贴图尺寸、动作名齐全、关节数、包围盒无 NaN、材质数、文件大小；任一不过即构建失败。

## 六、骨架模板：让 44 位做得完

八段动作全部逐位手做是 44 × 8 = 352 段，不现实。按体型建六个模板，共享六段通用动作，每位角色只做 2 段专属动作。

| 模板 | 覆盖角色（示例） | 共享动作 | 专属动作 |
|---|---|---|---|
| T1 人形 | 空、能、净、扇、牛、圣、莲、陆吾 | idle / run / attack / hit / win / ko | ultimate / awaken |
| T2 小双足萌宠 | 潮、砂、讙、团团及其余守护者 | 同上 | 同上 |
| T3 四足 | 驳、夔 | 同上 | 同上 |
| T4 长体 | 龙 | 同上 | 同上 |
| T5 鸟形 | 精卫、毕方 | 同上 | 同上 |
| T6 特殊 | 帝江、蠃鱼 | 单独制作 | 单独制作 |
| T0 首领 | 9 位首领与恶魔 | idle / attack / hit / ko / intro | 全部 |

- T1 可直接用 Mixamo 兼容骨架，其余模板在 Blender 内各做一次。
- 公共动作库（Mixamo、ActorCore 等）可用于六段通用动作，重定向到模板骨架后按项目比例与体型微调；`ultimate` 与 `awaken` 两段仍单独制作，保持原创（2026-12-22 确认，公共动作库按用户决定不视为破坏原创约束）。
- 新角色先归模板，再出粗模；模板不适配时先改模板，不为单个角色另起骨架。
- 每完成 8 位发布一次，2D 贴片兜底保证任意时刻游戏可玩。

## 七、打包与交付

iPad 只走托管，macOS 离线版单独保留，因此构建产物分成三种：

| 产物 | 命令 | 内容 | 体积估算 |
|---|---|---|---|
| 托管版 | `npm run build:hosted` | 输出 `dist-hosted/`：HTML 只留题库与 UI；精灵、背景与 GLB 按内容哈希分文件，进哪局加载哪两位；带 manifest、主屏幕图标与 Service Worker | 当前 27 MB（JS 5.2 MB + 资源 24 MB，按需加载）；首屏约 6 MB，每局 +3～5 MB，浏览器与 Service Worker 缓存 |
| 离线单文件 | `npm run build:offline` | 全部内嵌，Mac 双击即开 | 约 130 MB（2D 派生图 +15 MB，3D 约 +90 MB base64） |
| 精简版 | `npm run build:lite` | 2D、无离线发音，不含 3D | 约 13 MB |

- 现状（2026-12-17）：`npm run build` 仍是离线单文件（同时产出 `dist/星火学院.html` 与 `docs/index.html`，离线单文件内嵌模型 base64，当前 32 MB）；托管分文件走 `npm run build:hosted`，等托管部署切换后再决定是否把默认构建换成托管版。
- 托管版已落地：`vite.config.ts` 的 `--mode hosted` 把 GLB 输出为 `models/<id>-<hash8>.glb` 并把地址清单写进 `#wa-model-urls`；`model-source.ts` 有内嵌块就解码、没有就按清单 `fetch`。`public/manifest.webmanifest`、`public/icons/icon-{180,192,512}.png`、`public/sw.js`（页面网络优先 + 断网兜底，带哈希的静态资源与模型缓存优先，Range 请求不缓存）；`src/core/platform/pwa.ts` 只在页面带 manifest 且为 HTTPS/localhost 时注册 Service Worker，离线单文件不注册。
- Three.js 与 Draco / KTX2 解码器作为 `devDependencies` 在构建期内联，`package.json` 的 `dependencies` 仍为零，只需把 `three` 加入 lint 白名单。
- 离线单文件中 GLB 以 base64 写在 `<script type="text/plain">` 块中，不进 JS 源码，用到谁解码谁。
- 托管版增加 `manifest.webmanifest` 与 Service Worker：首次访问后离线可玩、「添加到主屏幕」全屏横屏、音频在首次触摸时解锁。托管版需要 HTTPS（麦克风与 Service Worker 均要求）。
- 托管版资源按内容哈希命名，更新版本不中断正在进行的对局。

## 八、分阶段与验收

| 阶段 | 内容 | 验收 |
|---|---|---|
| P0 协议抽取 | 抽出 `SpriteStage`，定义事件接口，加 `renderMode` 与引导 | `lint / typecheck / test / build` 全过；2D 行为与现在逐帧一致（**2026-12-17 已完成**：新增 `src/ui/battle/stage/`，家长中心「画面风格」，`WEBGL_STAGE_READY=false`，3d/auto 暂落精灵舞台） |
| P1 现有样板接入（**2026-12-17 已完成代码与 Mac 验证**） | 团团第三版 GLB 进实战上半屏（`WebGLStage` + `ThreeActor` + 短绒），像素比上限 2、连续 2 秒慢帧才降 0.25 的动态分辨率；断 WebGL 自动回 2D；托管版分文件 + manifest + Service Worker 搭好 | 已验证：M3 Mac 真 GPU（Chrome `--headless=new --use-angle=metal`）双 3D 全屏 3840×1220 下 60 FPS、ratio 2.00；混合/低特效/2D 冒烟通过；模拟 WebGL 上下文丢失自动回 2D；托管版本地 http 冒烟通过（SW 激活、断网重载可玩、断网 3D 60 FPS）。**未验证**：M 系列 iPad 真机帧率；旧样板 26 FPS 在真 GPU 未复现（软件渲染 SwiftShader 仅 4～6 FPS，低帧数主要来自无硬件加速环境） |
| P2 品质样板（**2026-12-17 程序化部分已完成**） | 团团 v4：Blender 无头脚本把 29 材质合并为 4（颜色烘进顶点色）、减面 65,180→59,000、补齐第 8 段 `Ko`；`resample/prune/quantize/meshopt` 压缩（替代 Draco，离线单文件可内嵌解码器）；派生 2D 七姿态 1024px；T2 模板规格+参考脚本 `docs/design/heroes/model-templates.md`；`check-models` 门禁接入三种构建。正式包沿用 256px PNG。独立 [T2 工坊](../heroes/model-templates.md#六t2-空白骨架与动作复用)提供空白模板、通用动作及 2K PNG 候选。人工修形与 KTX2 未并入 | 三方同屏对比 `docs/img/tuantuan-v4/compare.webp`（v4 与 v3 肉眼一致，2D 精灵 310px 放大偏糊）；GLB 3.12→**0.77 MB**、材质 29→4、59,000 面、24 关节、8 动作全过门禁；Mac M3 真 GPU 双 3D 全屏 3840×1220 60 FPS；**iPad 真机最慢帧仍待测** |
| P3a 初始英雄 | 12 位，先建 T1、T2 模板 | 每位过 `check-models.mjs`；默认选人页全部 3D |
| P3b 西游与山海 | 16 位，补建 T3～T6 模板 | 同上 |
| P3c 传说守护者 | 16 位，套用模板 | 同上；托管版首屏不变、每局加载 < 2 秒 |
| P3d 首领与恶魔 | 10 位，T0 模板 | 合作局与远征首领 3D；同屏一位首领 + 两位角色 60 FPS |
| P4 装扮挂点 | 战甲与装扮作为挂点网格，2D 同步派生 | 换装在两种模式下一致，存档不变 |
| P5 可选 | Three.js WebGPU 渲染器评估（iPadOS 26 Safari 支持） | 同场景帧时较 WebGL2 下降 ≥ 20% 才切换 |

P2 不过关不开 P3 的批量支出；每完成 8 位发布一次。

## 九、对现有仓库的改动清单

| 位置 | 改动 |
|---|---|
| `src/ui/battle/stage/types.ts` | 新增 `StageRenderer` 与 `StageEvent` |
| `src/ui/battle/stage/sprite-stage.ts` | 从 `battle.ts` 的 `makeActor` 抽出，行为不变 |
| `src/ui/battle/stage/webgl-stage.ts` | Three.js 后端，含精灵贴片混合显示与动态分辨率 |
| `src/ui/battle/stage/index.ts` | 按 `renderMode` 与能力检测选后端，处理上下文丢失 |
| `src/ui/battle/battle.ts` | 删除直接操作 `.bt-actor` 图片的代码，改发事件；HUD 类名保留 |
| `src/core/types.ts`、`src/app.ts` | `Settings.renderMode`、默认值、降级提示、首次触摸解锁音频 |
| `src/ui/screens/parent.ts`、暂停面板 | 「画面风格」入口与战斗内切换 |
| `src/data/models.ts`、`src/assets/models/` | 角色到 GLB、动作名、锚点、缩放、骨架模板的清单 |
| `vite.config.ts`、`scripts/build/copy-single.mjs` | 托管版分文件（`build:hosted` → `dist-hosted/`）、离线版全内嵌（`build` → `dist/` + `docs/index.html`） |
| `public/manifest.webmanifest`、`src/sw.ts` | PWA 与缓存 |
| `scripts/check/lint-repo.mjs`、`scripts/check/check-models.mjs` | 依赖白名单；模型质量门禁接入 `build` |
| `src/core/guide/guide.ts`、`docs/guides/guide.md`、`README.md`、`docs/guides/部署说明.md` | 新手指引、三种产物说明、iPad 托管步骤 |
