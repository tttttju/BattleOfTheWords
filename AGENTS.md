# 单词擂台 · 开发须知

教室触控大屏（1～3 米视距）、亲子双人同屏的纯离线单文件游戏（原生 DOM + TypeScript，无框架）。

## 提交
- 作者统一 `tttttju <13072494+tttttju@users.noreply.github.com>`，配置仅限本仓库，提交前用 `git var GIT_AUTHOR_IDENT` 核对。

## 人工准则（可执行规则由 lint/test 自动检查）
- 舞台 1920×1080 等比缩放；正文 ≥28px、按钮字 ≥36px、可点区 ≥90×90；不依赖 hover、双击、长按、拖拽。
- 文案：简体中文，短句像游戏，不写说明书腔。
- 美术、角色、文案保持原创。
- 新增或调整玩家可见功能时，同步更新 `src/core/guide.ts` 与练习、测试；数值引游戏配置，入口提示与界面一致，见 `docs/guide.md`。
- 进度只写 `项目计划.md`，技术方案由它链接。

## 验证
- `npm run lint` / `npm run typecheck` / `npm test` / `npm run build`
