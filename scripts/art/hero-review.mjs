// 独立美术对照页，不进入游戏构建。只嵌入本地素材。
import { build } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { resolve } from 'node:path';

await build({
  configFile:false, root:resolve('production/prototypes/hero-review'), base:'./',
  plugins:[viteSingleFile()],
  build:{outDir:resolve('_reports/hero-review'),emptyOutDir:false},
});
