import { build } from 'esbuild';
import { readFileSync,writeFileSync } from 'node:fs';
import './model.mjs';
const base64=p=>readFileSync(p).toString('base64');
const art=['chars/tuantuan-idle','chars/tuantuan-attack','chars/tuantuan-hit','chars/tuantuan-win','legend/tuantuan'].map(s=>'data:image/webp;base64,'+base64('src/assets/'+s+'.webp'));
const {outputFiles}=await build({entryPoints:[import.meta.dirname+'/viewer.mjs'],bundle:true,minify:true,write:false,
  define:{ART:JSON.stringify(art),MODEL:JSON.stringify(base64('docs/prototypes/tuantuan.glb'))}});
const license=readFileSync(import.meta.dirname+'/node_modules/three/LICENSE','utf8');
writeFileSync('docs/prototypes/tuantuan.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>团团 · 动作试验场</title>
<style>
body{margin:0;background:#080d24;color:white;overflow:hidden;font:700 36px system-ui}
main{position:absolute;top:50%;left:50%;width:1920px;height:1080px;margin:-540px -960px;text-align:center;background:radial-gradient(ellipse at 25% 55%,#304e77,transparent 42%),radial-gradient(ellipse at 75% 55%,#523973,transparent 42%),#101933}
h1{margin:0 94px;text-align:left;font-size:55px;line-height:120px;color:#ffd987}
output{float:right;font-size:30px;color:#a0dfed}
section{height:700px;position:relative}
img{position:absolute;height:570px;width:600px;object-fit:contain;bottom:56px;left:190px}
img+img{left:auto;right:190px;transform:scaleX(-1)}
section:before,section:after{content:'';position:absolute;left:150px;bottom:26px;width:680px;height:110px;border-radius:50%;background:radial-gradient(#111627,#579cc0);border:3px solid #80cff9;box-shadow:0 0 60px #4faaff55}
section:after{left:auto;right:150px}
.sheet section:before{left:64px;width:1792px;height:78px}
.sheet section:after{display:none}
canvas,img{z-index:1;position:absolute}canvas{left:0;top:0}
button{font:inherit;border:2px solid #516592;border-radius:24px;min-height:94px;padding:0 40px;background:#25395d;color:white;margin:10px;cursor:pointer}
button.active{color:#201332;background:#ffcf68}
</style><main><h1><output></output>团团　·　动作试验场</h1><section><canvas></canvas><img alt="左侧团团"><img alt="右侧团团"></section><nav></nav><aside></aside></main>
<!-- ${license} -->
<script>${outputFiles[0].text.replaceAll('</script','<\\/script')}</script></html>`);
