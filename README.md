# 单词擂台 WORD ARENA

双人英语单词对战游戏，适合**课堂教学**（教室触控大屏）、**亲子教育**（家长与孩子同屏互动）和**儿童伙伴游戏**（小朋友之间双人比拼）。两人各答各的题，看英文选中文（四选一），答对就出招打对方，先把对方血条打空的人赢。

![对战画面](docs/img/battle.jpg)

- **在线试玩**：https://finderchangchang.github.io/word-arena/
- **下载单文件**：去 [Releases](https://github.com/Finderchangchang/word-arena/releases/latest) 下载 `word-arena.html`，拷到一体机、电脑或平板上打开就能玩。不用联网，也不用安装。

## 能干什么

- 两人可以同时点，互不影响（多点触控）；在普通电脑上也可以双人同键盘玩（左边 `A/S/D/F`，右边 `J/K/L/;`）。左边是 P1，右边是 P2。
- 连续答对伤害越打越高，答对 3 题攒满大招，每人还有一次护盾。一局一两分钟。
- 内置 13 份词表，覆盖小学启蒙到高中。老师或家长也可以录自己的词表：从 Excel 或 Word 整列复制粘贴就行。词表能导出、导入，方便互相分享。
- 整个游戏打包为一个自包含的 HTML 文件，断网也能用。构建降到 ES2017，照顾一体机上常见的老内核（Chrome 61～90）。
- 美术、角色、文案全部原创。音效和背景音乐是用 Web Audio 实时合成的，没有音频文件。

| 主页 | 开局设置 | 大招 |
|---|---|---|
| ![主页](docs/img/home.jpg) | ![开局设置](docs/img/setup.jpg) | ![大招](docs/img/super.jpg) |

| K.O. | 结算 |
|---|---|
| ![K.O.](docs/img/ko.jpg) | ![结算](docs/img/result.jpg) |

怎么用、规则细节、词表格式，见 [使用说明.md](使用说明.md)。离线分发与线上托管步骤，见 [部署说明.md](部署说明.md)。后续迭代方向见 [升级规划.md](升级规划.md)。

## 开发

需要 Node 18 以上。

```
npm install
npm run dev     # 开发服务器 http://localhost:5188
npm test        # 引擎单元测试（Vitest）
npm run build   # 产物 dist/index.html（单文件），同时复制出 dist/单词擂台.html 和 docs/index.html
```

技术栈：Vite 5 + TypeScript，没用前端框架，直接写原生 DOM。`vite-plugin-singlefile` 把脚本、样式、图片全部打进一个 HTML。

`docs/index.html` 就是 GitHub Pages 上的在线试玩版，每次 `npm run build` 都会自动更新它。

## 怎么做出来的

这个项目是用 AI 多 agent 协作写出来的：一个主控负责拆活、定公共类型、做验收，其他 agent 按文件分工，分别做引擎、音效、战斗界面、菜单、词表管理和美术。分工规则写在 [AGENTS.md](AGENTS.md) 里。

`scripts/record-promo.mjs` 是录宣传视频用的脚本：它用无头 Edge 跑一局演示对战，直接从游戏的 Web Audio 输出里录声音。

## 许可

[MIT](LICENSE)。学校、老师、家长和个人随便用，随便改。
