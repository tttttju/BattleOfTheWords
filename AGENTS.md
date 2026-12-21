# 单词擂台
- 亲子儿童同屏，教室触屏视距1～3米。离线单文件，原生DOM+TypeScript，无框架。
- 提交前用 `git var GIT_AUTHOR_IDENT` 核对作者 `tttttju <13072494+tttttju@users.noreply.github.com>`，仅本仓库配置。
- 1920×1080等比缩放，正文≥28px，按钮文字≥36px，热区≥90×90。不依赖hover、双击、长按或拖拽。
- 美术、角色、文案原创，简体中文游戏短句。
- 玩家可见改动同步 src/core/guide.ts、练习和测试。数值引用配置，操作与界面一致，见 docs/guide.md。
- 仅维护项目计划.md，链接方案。展示进度附最新图，按勾选统计。未勾选行末标【待验收】橙、【进行中】、【待验证】或【未开发】灰。任务或状态变化运行 `node scripts/plan-progress.mjs`，同步提交计划和生成的 docs/img/plan-progress.svg。
- 验证 npm run lint、npm run typecheck、npm test、npm run build。
