import {readFileSync,writeFileSync,mkdirSync,copyFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.argv[2];
mkdirSync('dist-poets',{recursive:true});
for(const [from,to] of [['dist/index.html','full.html'],['dist-lite/index.html','lite.html'],['dist-poets/results.json','results.json']]){
 copyFileSync(join(root,from),'dist-poets/'+to);
}
const data=JSON.parse(readFileSync('dist-poets/results.json','utf8'));
const image=readFileSync('production/prototypes/first-heroes/art/libai-idle.webp').toString('base64');
writeFileSync('dist-poets/index.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>诗韵千年 · 荣耀解锁推演</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#102e36;color:#143f44;font:30px/1.35 system-ui}
main{position:absolute;top:50%;left:50%;width:1920px;height:1080px;padding:42px 84px;background:#faf3df;transform-origin:center}
header{height:206px;background:#134850;color:white;border-radius:34px;display:flex;align-items:center;padding:0 36px}
h1{font:700 60px serif;letter-spacing:4px;margin:0 0 18px;color:#ffdf9b}
img{height:224px;margin-right:20px}
nav{margin-left:auto}a,button,input{font:700 36px system-ui;border-radius:16px;min-height:92px;min-width:96px;text-align:center;color:#163f44;background:#ffdc92;border:none}
a{display:inline-block;padding:20px;text-decoration:none}button{cursor:pointer}
input{width:214px;background:white;border:2px solid #8fada4;margin:0 10px}
section{display:flex;align-items:center;justify-content:space-between;height:138px}
table{border-collapse:collapse;width:100%;text-align:left}td,th{padding:9px 24px;height:65px}th{background:#185560;color:white}tr:nth-child(even){background:#ede7ce}
b{color:#9d441e}footer{margin-top:17px;font-size:28px}
</style><main><header><img alt="李白" src="data:image/webp;base64,${image}"><div><h1>诗韵千年 · 荣耀解锁</h1>第 101～108 位　/　积分提案　/　离线预览</div>
<nav><a href="gallery.html">八人画册</a> <a href="full.html">完整版</a> <a href="lite.html">精简版</a></nav></header>
<section><label>已有荣耀<input type="number" min="0" value="0"></label>
<label>每周新增<input type="number" min="0" value="250"></label>
<div>${data.weeklyAssumptions.map(n=>'<button>'+n+'</button>').join(' ')}</div><strong></strong></section>
<table><thead><tr><th>编号</th><th>诗人</th><th>荣耀</th><th>还需</th><th>胜利名句</th><th>模拟胜率</th><th>平均局长</th></tr></thead>
<tbody>${data.rows.slice().sort((a,b)=>a.score-b.score).map(p=>'<tr><td>'+p.number+'</td><td>'+p.name+'</td><td>'+p.score+'</td><td data-score="'+p.score+'"></td><td>'+p.clips[1].text+'</td><td>'+p.stats.rate+'%</td><td>'+p.stats.meanSeconds+' 秒</td></tr>').join('')}</tbody></table>
<footer>按固定周增量估算，不写存档。标准 AI 换边共 ${data.games} 局。预览入口在「收藏室 → 英雄图鉴 → 下一页」。<br>八位诗人均可查看觉醒。朗读需本机普通话。请使用独立浏览器配置，勿导入家庭备份。</footer></main>
<script>
var main=document.querySelector('main'),inputs=document.querySelectorAll('input');
function resize(){main.style.transform='translate(-50%,-50%) scale('+Math.min(innerWidth/1920,innerHeight/1080)+')'}
function show(){
 var owned=0,total=Math.max(0,Math.floor(+inputs[0].value)),weekly=Math.max(0,Math.floor(+inputs[1].value));
 document.querySelectorAll('[data-score]').forEach(function(cell){
  var left=+cell.dataset.score-total;
  if(left<=0)owned++;
  cell.textContent=left<=0?'已解锁':weekly?Math.ceil(left/weekly)+' 周':'差 '+left+' 分';
 });
 document.querySelector('strong').textContent='已解锁 '+owned+' / 8';
}
document.querySelectorAll('button').forEach(function(b){b.onclick=function(){inputs[1].value=b.textContent;show()}});
window.onresize=resize;document.oninput=show;resize();show();
</script></html>`);

const poses=['portrait','idle','attack','hit','win','awaken'];
const cast=data.rows.map(({id,name,number})=>({
 name,number,images:poses.map(pose=>{
  const group=id==='libai'?'first-heroes':'poets';
  return 'data:image/webp;base64,'+readFileSync('production/prototypes/'+group+'/art/'+id+'-'+pose+'.webp').toString('base64');
 })
}));
writeFileSync('dist-poets/gallery.html',`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>诗韵千年 · 八人画册</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#112737;color:#163f44;font:30px system-ui}
main{position:absolute;left:50%;top:50%;width:1920px;height:1080px;background:#fbf3dc;padding:32px 52px}
header,nav{display:flex;align-items:center;justify-content:space-between}
h1{font:700 52px serif;margin:0}button{background:#e6e0c9;color:inherit;font:700 36px system-ui;border:0;border-radius:18px;min-width:140px;height:90px;cursor:pointer;padding:0 28px}
button[aria-pressed=true]{background:#19555b;color:white}nav button{margin-left:10px}
section{display:flex;flex-wrap:wrap;justify-content:space-between}
article{width:443px;text-align:center;margin-top:18px;border-radius:24px;background:#f0e7cc;padding:10px 0}
img{display:block;margin:auto;width:365px;height:365px;object-fit:contain}
b{font-size:36px}small{font-size:28px;color:#af5231;margin-right:22px}main.night{background:#14263e;color:#fff4d4}
.night article{background:#203951}.night small{color:#ffce86}.night button{background:#324963}.night button[aria-pressed=true]{background:#fbd382;color:#13253e}
</style><main><header><h1>诗韵千年</h1><nav></nav><button id="theme">深色背景</button></header><section></section></main>
<script>
var cast=${JSON.stringify(cast)},main=document.querySelector('main'),panel=document.querySelector('section'),nav=document.querySelector('nav'),theme=document.getElementById('theme');
function fit(){main.style.transform='translate(-50%,-50%) scale('+Math.min(innerWidth/1920,innerHeight/1080)+')'}
window.onresize=fit;fit();
cast.forEach(function(p){var a=document.createElement('article');a.innerHTML='<img alt="'+p.name+'"><small>'+p.number+'</small><b>'+p.name+'</b>';panel.appendChild(a)});
['头像','待机','出击','受击','胜利','觉醒'].forEach(function(label,i){
 var b=document.createElement('button');b.textContent=label;nav.appendChild(b);
 b.onclick=function(){
 Array.from(nav.children).forEach(function(btn){btn.setAttribute('aria-pressed',String(btn===b))});
 document.querySelectorAll('img').forEach(function(img,j){img.src=cast[j].images[i]});
 };
});
theme.onclick=function(){theme.textContent=main.classList.toggle('night')?'浅色背景':'深色背景'};
nav.children[1].click();
</script></html>`);
