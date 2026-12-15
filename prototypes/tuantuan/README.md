# 团团动作试验场

[打开离线页](../../docs/prototypes/tuantuan.html)或[下载 GLB](../../docs/prototypes/tuantuan.glb)。正式游戏构建不会加载本目录。Three.js 的 MIT 许可内嵌在试验场 HTML 中。

从仓库根目录用 Node 24 重建。以下命令把样板工具安装到临时目录，保持正式游戏依赖不变。

```sh
tools_dir=$(mktemp -d)
cp prototypes/tuantuan/*.mjs "$tools_dir/"
npm install --prefix "$tools_dir" three@0.170.0 sharp@0.33.5 esbuild@0.28.2
node "$tools_dir/build.mjs"
```

模型由 model.mjs 建立骨骼、材质和动作。viewer.mjs 加载内嵌模型，build.mjs 负责打包。大招在 1.30 秒抵达命中位置，1.66 秒回位。低特效用关键姿势定格。试验场帧率仅用于同设备对照，详见[验收计划](../../docs/character-production.md)。
