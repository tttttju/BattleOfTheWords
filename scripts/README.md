# 脚本目录

在仓库根目录运行。常用入口见 `package.json` 的 `scripts`。

| 目录 | 用途 |
|---|---|
| `build/` | 一键启动、构建后处理与本机预览：`play.mjs`（`npm start`）、`copy-single.mjs`、`serve-hosted.mjs` |
| `check/` | 构建门禁与报表：仓库规范 `lint-repo.mjs`、模型 `check-models.mjs`、预算 `budget-report.mjs`、体积 `size-report.mjs`、进度图 `plan-progress.mjs` |
| `verify/` | 发布门禁端到端回归 `e2e.mjs`（`npm run e2e`） |
| `acceptance/` | 按[项目计划](../项目计划.md)任务编号命名的浏览器验收脚本（如 `v06.cjs` 对应 V06），`ui-verify.mjs` 统一运行 V/K 系列；需外部 Playwright，见各脚本头部 |
| `content/` | 题库校验与内容审计（`npm run content:audit`） |
| `audio/` `voice/` `pronunciation/` `models/` `art/` `media/` | 配乐、角色语音、发音、3D 模型、美术审计、录屏抽帧等素材生产工具，工作数据在 `production/` |
| `analyze/` | 匿名分析包合并与报告（`npm run analyze`） |

新增脚本放进对应目录；只服务单个任务的验收脚本放 `acceptance/` 并以任务编号命名。
