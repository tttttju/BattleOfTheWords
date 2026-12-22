# 团团动作试验场

[打开离线页](../../docs/prototypes/tuantuan.html)或[下载 GLB](../../docs/prototypes/tuantuan.glb)。正式游戏构建不会加载本目录。Three.js 的 MIT 许可内嵌在试验场 HTML 中。

从仓库根目录用 Node 24 重建。以下命令把样板工具安装到临时目录，保持正式游戏依赖不变。

```sh
tools_dir=$(mktemp -d)
cp prototypes/tuantuan/*.mjs prototypes/tuantuan/stage.css "$tools_dir/"
npm install --prefix "$tools_dir" three@0.170.0 sharp@0.33.5 esbuild@0.28.2
node "$tools_dir/build.mjs"
```

第三版从「特写」开始，可用「左转」和「右转」查看造型。[第二版离线页](../../docs/prototypes/tuantuan-v2.html)与[第二版 GLB](../../docs/prototypes/tuantuan-v2.glb)保留供对照。

`sculpt.mjs` 生成主体曲面、耳廓和细节。`model.mjs` 建立骨骼、材质和动作。`viewer.mjs` 加载内嵌模型，调用 `fleece.mjs` 生成短绒、`effects.mjs` 绘制光效。`build.mjs` 负责打包。大招在 1.30 秒抵达命中位置，1.66 秒回位。低特效用关键姿势定格。试验场帧率仅用于同设备对照，详见[验收计划](../../docs/design/heroes/character-production.md)。

## 检查动作与战甲

运行 `node prototypes/tuantuan/check.mjs`，检查 GLB 内嵌资源、关节、动画和大招时序，核对 HTML 使用同一份模型。这个命令只需要 Node。

1. 断网打开离线页，点「胜利」检查笑眼和张嘴。转动视角查看耳廓和短绒。在「3D + 2D」中点「觉醒」。对照原画检查金冠、肩甲和胸前宝石。
2. 点「双 3D」再点「出拳」。两侧应朝中心出拳，战甲保持可见。点「无敌滚滚球」检查光环跟随、星屑和回位。
3. 点「三视图」，用「战甲」切换服装。开启「低特效」后逐个点动作，查看关键姿势。低特效关闭额外短绒、光环和星屑。
4. 禁用 WebGL 再打开页面，应显示两侧 2D 角色。独立 GLB 只包含模型与动画，额外短绒、环境反光、光效、投影和战甲跨动作保留由演示页控制。
