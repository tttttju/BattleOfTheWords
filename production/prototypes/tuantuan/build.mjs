import { build } from 'esbuild';
import { readFileSync,writeFileSync } from 'node:fs';
import './model.mjs';
const base64=p=>readFileSync(p).toString('base64');
const art=['chars/tuantuan-idle','chars/tuantuan-attack','chars/tuantuan-hit','chars/tuantuan-win','legend/tuantuan'].map(s=>'data:image/webp;base64,'+base64('src/assets/'+s+'.webp'));
const {outputFiles}=await build({entryPoints:[import.meta.dirname+'/viewer.mjs'],bundle:true,minify:true,write:false,
  define:{ART:JSON.stringify(art),MODEL:JSON.stringify(base64('production/prototypes/tuantuan/output/tuantuan.glb'))}});
const license=readFileSync(import.meta.dirname+'/node_modules/three/LICENSE','utf8');
writeFileSync('production/prototypes/tuantuan/output/tuantuan.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>团团 · 动作试验场</title>
<style>${readFileSync(import.meta.dirname+'/stage.css','utf8')}</style><main>
<div class="sky"></div>
<section><div class="orbit"></div><canvas></canvas><img alt="左侧团团"><img alt="右侧团团"></section>
<header><div class="brand">✦ 传说守护者</div><aside></aside></header>
<article>
<div class="hero"><span>萌 趣 伙 伴　 /　 0 1</span><h1>团团</h1><p>星拳小勇士</p></div>
<nav></nav><footer></footer><output></output>
</article></main>
<!-- ${license} -->
<script>${outputFiles[0].text.replaceAll('</script','<\\/script')}</script></html>`);
