# 安卓平板（Android Pad）App 打包与发布方案（P 段）

> **定位**：把《星火学院》现有的纯离线 Web 应用封装为标准安卓平板 App（`.apk` / `.aab`），面向华为/小米/荣耀/OPPO/联想/学习机等安卓横屏平板与亲子家庭，实现**免浏览器、秒开、真沉浸全屏、完全离线、跨版本覆盖升级不丢存档**。本方案暂为设计建档，待排期确认后再启动工程实施。

立项与进度见[项目计划](../../../项目计划.md)。

---

## 一、目标、前提与不做的事

### 核心目标
1. **极速离线体验**：App 安装包自带全量图片、56 位角色语音、1,156 词离线英语发音、原创立体声配乐与 3D 样板模型，首次打开无需联网，冷启动显著快于 70MB 单文件 HTML。
2. **原生级平板交互**：强制横屏（支持双方向倒置）、真沉浸全屏隐藏导航条、接管系统返回键与防误触手势、切后台自动暂停并保存护眼时长、对局防息屏。
3. **主仓零污染**：不破坏现有 `AGENTS.md` 中的 Web 零运行时依赖、单文件离线分发、Chrome 61 兼容与旧存档隔离原则；Web 端打开时所有原生桥接自动静默回退。
4. **双轨分发能力**：既支持直接导出签名 APK 给家长/教室安装，也提前预留国内安卓应用商店与 Google Play 的合规能力（隐私弹窗、最小权限、教育类目合规）。

### 明确不做（范围红线）
- **不用 Java/Kotlin/Flutter 重写游戏逻辑**：100% 复用现有 TypeScript 游戏引擎与界面代码。
- **不引入联网账号、云存档、广告 SDK 或内购付费**：坚持纯离线、无广告、儿童隐私零收集。
- **不采用 TWA（Trusted Web Activity）作为国内方案**：TWA 依赖系统 Chrome 与线上 HTTPS，国产平板与离线学习机基本不可用。

---

## 二、技术路线选型与目录隔离

### 1. 路线对比

| 方案 | 离线能力 | 冷启动速度 | 硬件与系统桥接 | 国内安卓平板兼容性 | 维护成本 | 结论 |
|---|---|---|---|---|---|---|
| **Capacitor + `dist-hosted/`** | 100% 内置离线 | 快（分文件本地按需加载） | 完整（文件分享/TTS/返回键/沉浸屏） | 优（系统 WebView ≥ 80） | 低（单套 Web 代码） | **采用** |
| 单文件 HTML 塞入 WebView | 100% 内置离线 | 较慢（单次解析 70MB HTML） | 需手写全部 JSBridge | 中 | 中 | 不采用 |
| TWA（Chrome 壳） | 依赖首次联网 + SW | 依赖网络 | 弱 | 差（国产平板缺 Chrome） | 低 | 仅作海外备选 |

### 2. 构建与仓库隔离方案
- **资源输入**：复用 `npm run build:hosted` 生成的 `dist-hosted/`（已按需拆分为独立 JS/CSS/WebP/M4A/MP3/GLB，不内联 base64，体积约 55～65 MB）。
- **壳工程隔离**：在独立目录（如 `mobile-android/` 或独立私有打包仓，含自己的 `package.json` 与 Capacitor 依赖）维护 Android Gradle 工程，避免把 Capacitor/Android 原生依赖写入根仓库白名单（保护 `scripts/check/lint-repo.mjs` 的零运行时依赖与开发依赖白名单约束）。
- **Web 侧薄桥接**：在 `src/core/platform/native-bridge.ts`（后续实施时新增）仅通过 `window.SparkNative` / `window.Capacitor` 做运行时能力探测，**不静态 import 任何第三方包**；非 App 环境下全部自动退回原有 Web 实现。

---

## 三、针对本项目代码的 6 项必要适配清单

按当前代码库实测扫描，以下 6 处 Web 能力在 Android WebView 与桌面浏览器存在差异，实施 P02～P03 时需逐项落地：

### 1. 文件导出与涂色卡保存（替代 `blob:` 下载）
- **现有受影响点（5 处）**：
  - [backup-modals.ts](../../../src/ui/modals/backup-modals.ts)：全量存档 `.json` 导出
  - [data-export-modals.ts](../../../src/ui/modals/data-export-modals.ts)：匿名分析包 `.json` 与教师成绩表 `.csv` 导出
  - [lists.ts](../../../src/ui/screens/lists.ts)：自建词表 `.json` 导出
  - [trial.ts](../../../src/ui/screens/trial.ts)：双人试玩观察记录 `.json` 导出
  - [color-export.ts](../../../src/ui/common/color-export.ts)：英雄涂色卡 `.png` 导出与打印
- **问题**：Android System WebView 默认不执行 `<a href="blob:..." download>` 下载，点击后静默无反应。
- **方案**：在 `native-bridge.ts` 提供统一 `exportFile(filename, mime, contentOrBase64)`：
  - Web 环境继续走原 `URL.createObjectURL(blob)`；
  - Android App 内通过 `@capacitor/filesystem` 写入缓存/文档目录，并调用 `@capacitor/share` 拉起安卓系统分享/保存面板（方便家长直接发微信、存网盘或连接打印机打印涂色卡）。

### 2. 中文题干与兜底朗读（`speechSynthesis` 桥接）
- **现有受影响点**：[speech.ts](../../../src/audio/speech.ts)、[listening.ts](../../../src/audio/listening.ts)、[char-voice.lite.ts](../../../src/audio/char-voice.lite.ts)。
- **问题**：英语 1,156 个内置词与 56 位角色语音均自带 MP3，Android WebView 可直接播放（**打包务必基于完整资源，不可用精简版**）；但数学/语文/科学题干朗读与自建生词依赖 `window.speechSynthesis`，国产平板 WebView 常出现 `getVoices()` 为空或无声。
- **方案**：在 Android 壳接入原生 `TextToSpeech`（`android.speech.tts.TextToSpeech`），优先供 `speech.ts` 调用；若设备未装中文语音包，保持现有静默降级与听力题「切文字题」弹窗兜底。

### 3. 横屏锁定、沉浸式全屏与返回键接管
- **屏幕方向**：`AndroidManifest.xml` 中 `MainActivity` 固定 `android:screenOrientation="sensorLandscape"`（支持左右翻转横屏，永不触发竖屏，配合现有 `1920×1080` 等比缩放舞台）。
- **沉浸全屏与挖孔屏避让**：启用 `WindowInsetsControllerCompat` 隐藏系统状态栏与虚拟导航栏（滑动边缘临时呼出后自动收回，防止双人同屏答题时孩子误触 Home/返回条）；通过 `viewport-fit=cover` 与安全区边距确保左右边缘按钮不被挖孔/圆角遮挡；App 内自动隐藏右上角网页「全屏」按钮（[home.ts](../../../src/ui/screens/home.ts)）。
- **返回键与全面屏侧滑返回**：通过 `@capacitor/app` 监听 `backButton`：
  1. 若存在打开的弹窗（指引、家长中心、宝箱、暂停等），关闭最顶层弹窗；
  2. 若正在战斗/奇遇/探索中，触发「暂停弹窗」而非直接退出；
  3. 若在非首页的子界面，返回上一页/大厅；
  4. 若在首页，首次按提示「再按一次退出星火学院」（2 秒内二次按退出），防误操作。

### 4. 后台生命周期、音频暂停与防息屏
- **前后台切换**：监听原生 `appStateChange`（`isActive: false`）与 `pause`：
  - 立即触发战斗暂停、停止 BGM 与角色语音（避免锁屏或切微信后声音仍在后台播放）；
  - 立即调用 `flushPlaytime()` 与 `flushMetrics()`，防止护眼时长漏记或后台空转计时。
- **屏幕常亮**：进入对局/每日修炼/探索故事时开启 `FLAG_KEEP_SCREEN_ON`，回到大厅或进入护眼锁屏时释放，防止孩子思考 30 秒屏幕自动熄灭。

### 5. 最小权限原则（录音、选图与文件导入）
- **自定义 BGM 现场录音**（[sound-modal.ts](../../../src/ui/modals/sound-modal.ts)）：依赖 `getUserMedia({ audio: true })`，若开启需要申请 `RECORD_AUDIO` 敏感权限并在 WebView `onPermissionRequest` 放行。
  - **推荐策略**：App 商店上架版默认通过桥接标志隐藏「现场录音」按钮（保留「5 首内置换曲」与「本地导入音频」），实现**零麦克风权限**，大幅降低儿童类 App 审核阻力；直发 APK 调试版可按需开启。
- **上传角色图与导入存档**（[character-editor.ts](../../../src/ui/screens/character-editor.ts)、[backup-modals.ts](../../../src/ui/modals/backup-modals.ts)）：验证 Android WebView `onShowFileChooser` 在 Android 10～15（Scoped Storage / Photo Picker）下可无额外存储权限直接选图和导入 `.json`。

### 6. 图标、启动页、低配 GPU 兜底与升级保档
- **品牌资产**：生成标准安卓 Adaptive Icon（前景/背景分离，48～512px）与横屏 Splash 启动屏（复用星夜观星台底图 + 星火徽章）。
- **低配平板兼容**：安卓平板 GPU 碎片化明显，保留现有 3D 自动降档回退 2D（[webgl-stage.ts](../../../src/ui/battle/stage/webgl-stage.ts)）与「低特效模式」；检测 WebView 内核版本过低（< Chrome 80）时在启动页给出温和升级「Android System WebView」提示。
- **升级不丢档铁律**：
  - 固定唯一包名（如 `com.sparkacademy.pad`，一经发布永不更改）；
  - 固定 Capacitor 本地同源 Origin（`https://localhost`），确保升级覆盖安装后 `localStorage`（全部学习档案/星火奇遇/解锁）与 `IndexedDB`（对局明细/自动快照）100% 原样继承；
  - 正式签名 `keystore` 与口令离线双备份，严禁入 git。

---

## 四、分发渠道与上架合规清单

| 维度 | 渠道 1：直发签名 APK（家庭/教室/官网） | 渠道 2：国内安卓商店（华为/小米/OPPO/vivo/应用宝） | 渠道 3：Google Play（海外安卓平板） |
|---|---|---|---|
| **产物格式** | 签名 `.apk`（含全量离线资源） | 签名 `.apk`（64 位 `arm64-v8a`，可选双架构） | 签名 `.aab`（Android App Bundle） |
| **类目定位** | 不限 | **强烈建议归入「教育 / 学习工具」**，避开游戏版号（ISBN）硬门槛 | Education（勾选 **Families Policy**） |
| **必备资质** | 无 | ① **APP ICP 备案**（接入商代办，免费，1～2 周）；② **软件著作权**（约 30～60 天）；③ 开发者实名认证 | $25 开发者账号（无需版号与软著） |
| **应用内合规改造** | 无强制 | ① 首次启动「用户协议与隐私政策」弹窗（未同意前不初始化任何统计）；② 家长中心增加「隐私政策 / 关于与版本 / 备案号展示」入口；③ 遵循最小权限（零定位、零通讯录、零麦克风、零联网权限或仅声明无收集） | ① 公开隐私政策网页 URL；② 声明无广告/无内购/无第三方 SDK；③ 合规内容分级问卷 |
| **商店文案注意** | 按现版即可 | 标题、简介、5 张横屏截图突出「英语/数学/语文/科学练习、错题巩固、亲子互动学习」；**避免出现“网络游戏、抽卡、盲盒、氪金、肉鸽”等触发游戏版号复审的词汇** | 突出离线安全、无广告、儿童平板横屏体验 |
| **预计周期** | **2～3 天可出可用包** | 技术准备 1 天 + 资质备案审核 **2～6 周** | 技术准备 1 天 + 审核 **3～7 天** |

---

## 五、分期里程碑（P 段）与验收口径

| 编号 | 阶段 | 核心交付 | 验收标准 | 预估工期 |
|---|---|---|---|---|
| **P01** | 方案定稿 | 完成本设计方案、6 项 WebView 适配清单、渠道合规策略与分期里程碑 | 方案归档并关联项目计划 | 0.5 天 |
| **P02** | 原生桥接层（Web 侧） | 新增零依赖 `native-bridge.ts`：统一文件导出/分享、原生 TTS 优先通道、返回键回调、前后台暂停与防息屏钩子、App 内隐藏全屏钮 | 纯 Web 单文件与托管版 100% 零回归，单测全绿，`npm run lint` 0 违规 | 1 天 |
| **P03** | 安卓壳工程与签名 APK | 建立独立 Capacitor Android 工程，接入 `dist-hosted/`、横屏锁定、沉浸式全屏、自适应图标、启动页与签名脚本 | 本地一键产出签名 `.apk`（含全量离线音频），覆盖安装旧档 100% 保留 | 1.5 天 |
| **P04** | 安卓平板真机验收 | 在主流安卓平板（如华为/小米/联想，覆盖 Android 10～14）完成离线冷启动、双人同屏多点触控、音频/中文 TTS、存档导出、涂色卡分享、切后台护眼、星火奇遇与 3D 帧率实测 | 冷启动 ≤ 2 秒、双人同时点按零串扰、无崩溃无黑屏、导档与涂色卡可用 | 1～2 天 |
| **P05** | 商店合规与上架包 | 补齐首次启动隐私政策弹窗、隐私声明与备案号展示、最小权限清单（隐藏录音）、教育类目商店图文素材与 `.aab` / 64 位 `.apk` | 满足国内主流商店与 Google Play 提审机审与人工初审要求 | 1 天（不含外部备案/软著等待期） |
| **P06** | 渠道发布与线上回访 | 完成目标渠道上架（或首批家长 APK 试用分发），记录安装率、崩溃率与不同品牌平板反馈 | 形成首批安卓平板真机兼容清单，决定后续更新节奏 | 随渠道发布 |

---

## 六、待定决策（启动 P02 前确认）

1. **首期分发目标**：先做「直发签名 APK 给家长/教室试用」（2～3 天交付，零备案门槛），还是同步启动「软著 + APP ICP 备案」冲刺国内安卓应用商店？
2. **自定义录音取舍**：安卓 App 内是否直接隐藏「现场录音换 BGM」（仅保留内置换曲与导入音频），以换取零麦克风权限与更顺畅的商店审核？
3. **壳工程存放位置**：放在本仓库独立子目录 `android-app/`（不纳入根 `package.json` 依赖），还是新建独立打包仓库通过构建产物同步？
