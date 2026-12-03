# 单词擂台（WORD ARENA）· 项目规则

面向**课堂教学**（教室触控大屏）、**亲子教育**（家长与孩子同屏互动）和**儿童伙伴游戏**（小朋友之间双人比拼）的双人单词对战游戏：两人各答各的题（看英文选中文，4 选 1），答对了自己的角色出招打对方，一方血条打空就算输。后续迭代方向见 `升级规划.md`。

## 技术栈
- Vite 5 + TypeScript（strict），**不用任何前端框架**，原生 DOM。
- 构建产物是**一个自包含的 HTML**（`vite-plugin-singlefile`）：`dist/index.html`，另复制一份 `dist/单词擂台.html`。双击本地文件就能离线运行。
- 测试：Vitest（只测 `src/core` 纯逻辑）。

## 命令
```
npm run typecheck   # tsc --noEmit，必须 0 error
npm test            # vitest run
npx vite build      # 构建单文件
npm run dev         # 开发服务器 http://localhost:5188
```

## 目录与归属（文件锁：只改自己名下的文件）
| 路径 | 归属 | 说明 |
|---|---|---|
| `src/core/types.ts` | 主控 | **公共类型契约，只读**。要改先在报告里提，主控决定 |
| `src/app.ts`、`src/main.ts`、`src/ui/common/dom.ts`、`src/styles/base.css`、`src/characters.ts`、`src/audio/types.ts`、`index.html`、`vite.config.ts`、`package.json` | 主控 | 只读 |
| `src/core/*`（除 types.ts）、`src/data/*`、`tests/*` | A 引擎 | 战斗规则、出题、词表解析、本地存储、内置词表 |
| `src/audio/audio.ts`、`audio-test.html` | B 音效 | Web Audio 合成音效和背景音乐 |
| `src/ui/battle/*`、`src/styles/battle.css` | C 战斗界面 | 对战界面、动画、特效 |
| `src/ui/screens/home.ts`、`setup.ts`、`result.ts`、`src/styles/screens.css` | D1 菜单界面 | 主页、开局设置、结算 |
| `src/ui/screens/lists.ts`、`src/styles/lists.css` | D2 词表界面 | 词表管理和编辑 |
| `src/assets/*` | E 美术 | 角色立绘 SVG、场景背景 SVG |
| `_reports/` | 各自 | 每个任务的报告 |

## 铁律
1. **只改自己名下的文件**。发现别人的文件有问题，写进报告，不要动。
2. **不加 npm 依赖**，不联网下载任何东西。
3. **兼容旧浏览器**：一体机上常见 Chrome 61～90 内核。JS 由构建降到 ES2017；运行时 API 只用老浏览器有的（不用 `structuredClone`、`Array.prototype.at`、`replaceAll`、`Object.hasOwn`、`?.` 和 `??` 可以写，构建会降级）。CSS 不用嵌套、`:has()`、容器查询、`@layer`、`inset` 简写之外的新属性要谨慎（`gap` 用在 flex 上 Chrome 84+ 才支持，**flex 布局用 margin 代替 gap，grid 的 gap 可以用**）。
4. **舞台是固定 1920×1080 像素**，界面一律按这个尺寸写绝对像素，外壳会等比缩放。学生站在 1～3 米外看：正文不小于 28px，按钮文字不小于 36px，可点区域不小于 90×90。
5. **触屏优先**：点击统一用 `src/ui/common/dom.ts` 的 `onTap()`（pointerdown 立即响应、两人同时点互不影响）。不依赖 hover，不用双击、长按、拖拽。
6. **原创**：美术、角色、文案都是本项目原创。不得模仿任何现有游戏、动漫的角色和界面（尤其是 Roland 视频里那款游戏的「璃 ASTRA / 岚 GALE / WORD CLASH / TEMPEST DRAW」）。
7. 文件一律 UTF-8。界面文案用简体中文，口吻简短、像游戏，不写说明书腔。
8. 不碰 git，不删别人的文件。

## 报告格式（写到 `_reports/<任务名>.md`）
做了什么（按文件）→ 自己跑过的验收命令和输出 → 没做完 / 没验到的（老实写）→ 需要主控决定或别人配合的事。
