# 3D 角色生产：T2 小双足萌宠模板与团团 v4 参考实现

2026-12-17 · 配合[双渲染模式方案](../visual/dual-render-plan.md)第六节

T2 模板覆盖「小双足萌宠」体型：团团及大多数传说守护者、潮、砂、讙等都先归 T2。新角色套用同一套骨架、材质槽、动作名与导出流水线，只做 `Ultimate` 与 `Awaken` 两段专属动作，其余六段动作在模板内共享。团团的第四版模型（`src/assets/models/tuantuan.glb`）是 T2 目前唯一按本规格跑通的参考实现。

## 一、骨架（24 关节）

根骨骼 `Pelvis`，全部为 FK，限额 ≤ 40 关节：

```
Pelvis（根，站立时高度 1.22）
├── Head（1.68）
│   ├── Diadem（头冠，战甲节点，静止缩放 0.001）
│   ├── EarR / EarL
│   ├── EyeR / EyeL
│   ├── HappyR / HappyL（眯眼笑，胜利时放大）
│   ├── BrowR / BrowL
│   └── Smile
├── Armor（胸甲，战甲节点，静止缩放 0.001）
├── Cape（披风）
├── ShoulderR → ElbowR → WristR（拳套） / MantleR（肩甲，战甲节点）
├── ShoulderL → ElbowL → WristL（拳套） / MantleL（肩甲，战甲节点）
├── FootR
└── FootL
```

约定：

- 角色正面朝 **-Y**、上为 **+Z**（Blender 坐标；导出 glTF 时自动转 Y-up）。`Pelvis` 高约 1.2 个世界单位，脚底在 z≈0。
- 战甲节点固定命名 `Armor / Diadem / MantleL / MantleR`，静止缩放 `0.001`（看不见），仅 `Awaken` 动作里有放大到 1 的缩放轨道；运行时由 `ThreeActor.setGear()` 按觉醒状态开关。`HappyL / HappyR` 同样静止 0.001，由 `Victory` 放大。
- 换体型不换命名；T2 内的差异（耳朵长短、尾巴）用同一骨架的附加骨骼或缩放表达，不新建模板。

## 二、八段动作（文件名即动作名）

| 动作名 | 时长（24 fps） | 循环 | 说明 |
|---|---|---|---|
| `Idle` | 约 2.4 s | 循环 | 待机 |
| `Run` | 约 0.56 s | 循环 | 移动/冲刺演出 |
| `Attack` | 约 0.87 s | 单次 | 出拳，命中键约 0.35 s |
| `Hit` | 约 0.66 s | 单次 | 受击，运行时叠加/交叉淡化 120ms |
| `Victory` | 约 1.44 s | 单次保持 | 胜利，`HappyL/R` 放大 |
| `Awaken` | 约 1.68 s | 单次 | 穿战甲：`Armor/Diadem/MantleL/R` 缩放到 1 |
| `Ultimate` | 约 1.66 s | 单次 | 大招，命中键 1.30 s 与 `SUPER_HIT_MS=1300` 对齐 |
| `Ko`（v4 新增） | 1.0 s | 单次保持 | 后仰倒地：`Pelvis` 绕 X 转 -90°、下移 0.80、后移 0.15，四肢放松；`ThreeActor.tipOver()` 优先播它，老模型没有 `Ko` 才退回枢轴倒下的补间 |

## 三、材质与贴图（≤ 4 个材质槽）

v4 把 v3 的 29 个纯色/毛绒材质合并成 4 个，颜色全部烘进顶点色 `COLOR_0`（glTF 规则：`baseColor = baseColorFactor × baseColorTexture × COLOR_0`）：

| 槽名 | 金属度 / 粗糙度 | 贴图 | 用途 |
|---|---|---|---|
| `Plush` | 0 / 0.82 | 底色纹理 × 顶点色 + 法线贴图（强度 0.46），双面 | 身体、耳、手脚、脸颊等毛绒部件；运行时短绒层挂在这个材质的网格上 |
| `Armor` | 0.55 / 0.22 | 无 | 拳套、腰带扣、宝石底座等金属件 |
| `Gloss` | 0 / 0.22 | 无 | 眼睛高光、鼻头等光滑非金属 |
| `Matte` | 0 / 0.82 | 无 | 其余哑光纯色部件 |

- 颜色烘焙：`COLOR_0 = 旧顶点色 × 旧 baseColorFactor`；新材质 `baseColorFactor` 留白。`scripts/check/check-models.mjs` 会校验每个图元都带 `COLOR_0`。
- 贴图上限 2K、同模型 ≤ 6 张。当前团团的两张程序噪声贴图是 v3 原样的 256×256（PNG 244 KB）；升级 2K 需要美术源贴图与 KTX2/Basis 转码器，见第六节待办。

## 四、预算与门禁（`scripts/check/check-models.mjs`，已接入 `build` / `build:hosted` / `build:lite`）

| 项 | 门禁 |
|---|---|
| 单文件 | ≤ 1.5 MB（boss ≤ 3 MB 另立） |
| 三角面 | ≤ 60,000 |
| 关节 | ≤ 40，必须有蒙皮 `skins` |
| 材质 | ≤ 4 |
| 动作 | 必须含 `Idle / Run / Attack / Hit / Victory / Awaken / Ultimate / Ko` 八段 |
| 贴图 | 内嵌、单边 ≤ 2048 px、数量 ≤ 6 |
| 压缩 | `extensionsRequired` 必须含 `EXT_meshopt_compression`，只允许扩展 `EXT_meshopt_compression`、`KHR_mesh_quantization` |
| 几何 | 每个图元带 `JOINTS_0 / WEIGHTS_0 / COLOR_0`，`POSITION` 包围盒无 NaN，不引用外部缓冲 |

团团 v4 实测：**0.77 MB · 59,000 面 · 24 关节 · 4 材质 · 8 动作**，全部通过。

## 五、制作流水线（可复制到新角色）

1. **建模与绑定**：Blender 里按上表骨架建 24 关节；或从 `production/prototypes/tuantuan/output/tuantuan-v3.glb` 复制骨架后改网格。顶点组权重写满、颜色属性名 `Color`。
2. **合材质**：照抄 `scripts/models/build-tuantuan-v4.py` 的分组规则（`Plush / Armor / Gloss / Matte`）与顶点色烘焙、减面（`ratio` 自动算到 ≤ 59,000 面）。
3. **动作**：六段共享动作从模板/上一角色复制；`Ultimate`、`Awaken` 单独做；`Ko` 按上表关键帧。新动作放进独立 NLA 轨道，按 `NLA_TRACKS` 导出。
4. **导出后处理**：脚本末尾会把战甲节点静止缩放设成 0.001，并删掉除 `Awaken` 外所有动作里的战甲缩放轨道（与 v3 语义一致，避免动作把已隐藏的战甲重新露出来）。
5. **压缩**：`node scripts/models/compress-models.mjs <raw.glb> src/assets/models/<id>.glb`
   内部顺序：`resample → prune → dedup → quantize(位置14/法线10/UV12/颜色8/权重8) → meshopt(level high) → prune`。
   **为什么不是 Draco / KTX2**：离线单文件版（Mac 双击打开）不能外链 `.wasm` 解码文件；meshopt 的解码器 `meshopt_decoder.module.js` 自带内嵌 wasm，能随 JS 一起打进单文件，压缩后团团从 2.98 MB 降到 0.77 MB。KTX2 的 Basis 转码器是独立 wasm + js 文件，要等带外链资源的托管版专用管线再接（见第六节）。
6. **登记与验证**：在 `src/ui/battle/stage/model-source.ts` 的 `MODEL_BY_CHAR` 登记角色 → 模型 id；`npm run typecheck && npm run lint && npm test && npm run build`（构建自动过 `check-models`）。
7. **派生 2D**：用与游戏相同的灯光（Hemisphere 0.89 + 主光 1.39 + 轮廓光 4 + 补光 0.64 + 程序环境贴图）从 v4 渲染 1024×1024 透明底姿态图，再用 `cwebp -q 88 -alpha_q 90` 转 WebP。团团 v4 的七张派生图在 `docs/img/tuantuan-v4/`（idle / run / attack / win / awaken / ultimate / ko）。

## 六、T2 模板当前交付与待办

已交付：
- 本规格文档（骨架、材质槽、八段动作、预算、门禁、流水线）；
- 可运行参考实现：`scripts/models/build-tuantuan-v4.py`（Blender 5.2 无头）、`scripts/models/compress-models.mjs`、`scripts/check/check-models.mjs`；
- v3 样板备份 `production/prototypes/tuantuan/output/tuantuan-v3.glb`，v4 资产 `src/assets/models/tuantuan.glb`；
- 三方同屏对比与派生 2D 姿态图：`docs/img/tuantuan-v4/`。

待补（需要美术/真机，程序无法替代）：
- 真正的「空白 T2 模板 .blend / .glb」与六段共享动作库（当前共享动作仍来自 v3 团团的动作，下一位 T2 角色复制后改写 `Ultimate/Awaken` 即可，但尚未抽出不含角色特征的公共动作文件）；
- 人工 Blender 修形与重拓扑（v4 是程序化减面 + 材质合并，没有手工修形）；
- 2K 贴图与 KTX2 压缩（需要源贴图与托管版解码器安排）；
- M 系列 iPad 真机的最慢帧实测（本机只有 M3 Mac 的 Metal GPU 数据）。
