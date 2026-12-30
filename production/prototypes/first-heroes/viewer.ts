import { h } from '../../../src/ui/common/dom';

import { portraitStyle } from '../../../src/ui/common/portrait';
import type { CharacterId } from '../../../src/core/types';
declare const ART: Record<string,Record<string,string>>;
const heroes = [
  { id:'libai', name:'李白', py:'lǐ bái', team:'唐诗四友', title:'月下诗仙',
    clue:'看月牙发簪、毛笔和诗卷。', call:'我是李白！', super:'银河落九天', end:'长风破浪会有时！', note:'《行路难·其一》' },
  { id:'hornram', name:'角锤', py:'jiǎo chuí', team:'化石小队', title:'三角龙',
    clue:'看三只角、青围巾和化石腰扣。', call:'角锤，开路啦！', super:'角尖开路', end:'道路通啦！', note:'听到笛声，再推石头。' },
  { id:'snipbug', name:'剪剪', py:'jiǎn jiǎn', team:'微光虫社', title:'锹甲',
    clue:'看铜色大颚、叶子领巾和橡果扣。', call:'剪剪，来修枝！', super:'一剪开枝', end:'小路亮起来啦！', note:'给灯米剪开挡光的树枝。' },
];
const anchors: [string,string][]=[['tieshan','铁扇'],['erlang','二郎'],['blaze','焰'],['frost','霜'],['tuantuan','团团'],['paopao','泡泡'],['dou','功夫豆'],['shark','鲨闪']];
const poses=['idle','attack','hit','win','portrait','awaken'];
const labels=['待机','出招','受击','胜利','头像','觉醒'];
const main=document.querySelector('main')!;
const stage=document.getElementById('stage')!;
const message=document.getElementById('message')!;
let selected=0,mode=0,pose=0,muted=false,bg=0,active:SpeechSynthesisUtterance|undefined;
const logs:{target:string,choice:string,pose:string,background:string,mirror:boolean,silhouette:boolean}[]=[];
const backgrounds=['夜蓝','米白','暖红'];
const scale=()=>main.style.transform='translate(-50%,-50%) scale('+Math.min(innerWidth/1920,innerHeight/1080)+')';
window.addEventListener('resize',scale);
scale();
function stop(){
  if(active){active=undefined;window.speechSynthesis.cancel();}
}
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
function speak(text:string){
  stop();
  message.textContent=text;
  if(muted)return;
  const synth=window.speechSynthesis;
  const voices=synth?.getVoices().filter(v=>v.localService && /^zh[-_](CN|Hans)/i.test(v.lang)) || [];
  const voice=voices.find(v=>v.name.startsWith(['Eddy','Reed','Sandy'][selected])) || voices[0];
  if(!voice || !window.SpeechSynthesisUtterance){message.textContent='无本机普通话语音 · 请看字幕';return;}
  const u=new SpeechSynthesisUtterance(text);
  active=u;
  u.lang='zh-CN';
  u.voice=voice;
  u.onend=()=>{if(active===u)active=undefined;};
  u.onerror=()=>{if(active===u){active=undefined;message.textContent='朗读不可用 · 请看字幕';}};
  synth.speak(u);
}
window.speechSynthesis?.getVoices();
function btn(label:string,fn:()=>void,on?:boolean){
  const b=h('button',{type:'button'},label);
  if(on!==undefined)b.setAttribute('aria-pressed',String(on));
  b.onclick=fn;
  return b;
}
function pic(id:string,key:string,subject=true){
  return h('img',{src:ART[id][key],class:subject?'subject':'',style:key==='portrait'?portraitStyle(id as CharacterId):{},alt:'',draggable:false});
}
function update(){
  stop();
  const hero=heroes[selected];
  const img=stage.querySelector<HTMLImageElement>('#model')!;
  img.src=ART[hero.id][poses[pose]];
  img.alt=hero.name+labels[pose];
  const caption=stage.querySelector('#caption')!;
  caption.textContent=pose===3?hero.end:pose===1?hero.super:pose===5?'觉醒 · '+hero.name:hero.clue;
  stage.querySelectorAll('.choices button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===pose)));
}
function show(){
  const hero=heroes[selected];
  const tabs=heroes.map((c,i)=>{
    const b=btn(c.name,()=>{
      if(selected!==i){selected=i;pose=0;draw();stage.querySelectorAll<HTMLButtonElement>('.tabs button')[i].focus();}
      speak(c.id==='libai'?c.call:c.name);
    },i===selected);
    b.insertBefore(pic(c.id,'portrait',false),b.firstChild);
    return b;
  });
  const actions=labels.map((label,i)=>{
    const b=btn(label,()=>{pose=i;update();});
    b.insertBefore(pic(hero.id,poses[i],false),b.firstChild);
    return b;
  });
  const lines=[hero.id==='libai'?hero.call:hero.name,hero.id==='libai'?'提笔，写星河！':hero.call,hero.super,hero.end];
  const captions=['听名字','听登场','听招式',hero.id==='libai'?'听名句':'听胜利'];
  stage.appendChild(h('div',{class:'land'},h('img',{id:'model',class:'subject'}),h('div',{id:'caption'})));
  stage.appendChild(h('div',{class:'panel'},h('div',{class:'tabs'},tabs),
    h('div',{class:'name'},h('h2',null,hero.name),h('span',null,hero.py),h('span',null,hero.team+' · '+hero.title)),
    h('div',{class:'choices'},actions),
    h('div',{id:'info'},h('p',null,'招式　',hero.super),h('p',null,h('b',{class:'tag'},hero.end),'　',hero.note)),
    h('div',{class:'voices'},captions.map((label,i)=>btn(label,()=>{
      const line=lines[i];
      stage.querySelector('#caption')!.textContent=line;
      speak(line);
    })))));
  update();
}
function compare(){
  const hero=heroes[selected];
  const key=pose===4?'idle':poses[pose];
  const members:[string,string][]=[[hero.id,hero.name],...anchors];
  for(const [id,name] of members){
    const tile=h('figure',{class:'tile'});
    if(mode===2){
      tile.appendChild(h('div',{class:'faces'},[52,82,128].map(n=>{
        const img=pic(id,'portrait');
        img.style.width=img.style.height=n+'px';
        return h('div',null,img,h('span',null,String(n)));
      })));
    }else tile.appendChild(pic(id,key));
    tile.appendChild(h('b',null,name));
    stage.appendChild(tile);
  }
  message.textContent=mode===2?'头像 · 52 / 82 / 128 像素':'同屏 · '+labels[poses.indexOf(key)]+'　回角色页换动作';
}
function quiz(){
  const order=[0,1,2];
  for(let i=2;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [order[i],order[j]]=[order[j],order[i]];
  }
  const target=heroes[selected];
  const key=logs.length%2?'awaken':'idle';
  let done=false;
  const prompt=h('h2',null,'找一找，哪个是同一个伙伴？');
  const list=h('div',{class:'row'});
  const next=btn('下一题',()=>{selected=(selected+1)%heroes.length;draw();});
  next.disabled=true;
  order.forEach((index,i)=>{
    const c=heroes[index];
    const b=btn(String(i+1),()=>{
      if(done)return;
      done=true;
      logs.push({target:target.name,choice:c.name,pose:key,background:backgrounds[bg],mirror:main.classList.contains('flip'),silhouette:main.classList.contains('sil')});
      prompt.textContent=(index===selected?'找对啦！':'看这里，'+(order.indexOf(selected)+1)+' 号是'+target.name+'。')+target.clue;
      Array.from(list.children).forEach((child,k)=>child.setAttribute('aria-pressed',String(order[k]===selected)));
      next.disabled=false;
      message.textContent='已记录 '+logs.length+' 次首次选择';
    });
    b.className='pick';
    b.insertBefore(pic(c.id,key),b.firstChild);
    list.appendChild(b);
  });
  stage.appendChild(h('div',{class:'row top'},pic(target.id,'portrait',false),prompt));
  stage.appendChild(list);
  stage.appendChild(next);
}
const sides=[0,0],stances=[0,0];
function pair(){
  for(const i of [0,1]){
    const panel=h('section',{class:'side panel'});
    const figure=pic(heroes[sides[i]].id,poses[stances[i]]);
    function refresh(){
      const hero=heroes[sides[i]];
      figure.src=ART[hero.id][poses[stances[i]]];
      figure.alt=hero.name+labels[stances[i]];
      panel.querySelectorAll('.row button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===sides[i])));
      panel.querySelectorAll('.choices button').forEach((b,j)=>b.setAttribute('aria-pressed',String(j===stances[i])));
    }
    panel.appendChild(h('div',{class:'row'},heroes.map((c,j)=>btn(c.name,()=>{sides[i]=j;refresh();}))));
    panel.appendChild(figure);
    panel.appendChild(h('div',{class:'choices'},labels.map((label,j)=>btn(label,()=>{stances[i]=j;refresh();}))));
    stage.appendChild(panel);
    refresh();
  }
  message.textContent='左右各选一位 · 可以选同一个伙伴';
}
const tabs=['看动作','同屏对照','头像对照','双人','认一认'].map((t,i)=>btn(t,()=>{mode=i;draw();}));
tabs.forEach(b=>document.querySelector('nav')!.appendChild(b));
function draw(){
  stop();
  message.textContent=muted?'已静音':'本机朗读 · 独立样板';
  tabs.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===mode)));
  stage.textContent='';
  stage.className=['','grid','grid facesMode','pair','quiz'][mode];
  if(!mode)show();else if(mode===3)pair();else if(mode===4)quiz();else compare();
}
document.getElementById('bg')!.onclick=()=>{
  bg=(bg+1)%3;
  main.classList.toggle('light',bg===1);
  main.classList.toggle('rust',bg===2);
};
for(const id of ['flip','sil'])document.getElementById(id)!.onclick=function(){
  document.getElementById(id)!.setAttribute('aria-pressed',String(main.classList.toggle(id)));
};
document.getElementById('mute')!.onclick=()=>{
  stop();muted=!muted;
  document.getElementById('mute')!.textContent=muted?'开声音':'静音';
  message.textContent=muted?'已静音':'已开启本机朗读';
};
document.getElementById('export')!.onclick=()=>{
  if(!logs.length){message.textContent='先去「认一认」试一题吧';return;}
  const url=URL.createObjectURL(new Blob([JSON.stringify(logs,null,2)],{type:'application/json'}));
  const link=h('a',{href:url,download:'新伙伴辨认记录.json'});
  link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
};
draw();
