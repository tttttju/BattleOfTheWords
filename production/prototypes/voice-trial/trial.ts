import {h} from '../../../src/ui/common/dom';
import {portraitStyle} from '../../../src/ui/common/portrait';
import type {CharacterId} from '../../../src/core/types';
type Slot='name'|'call'|'super'|'end';
type Hero={id:CharacterId;face:string}&Record<Slot,{text:string;src:string}>;
declare const CAST: Hero[];
const slots:Slot[]=['name','call','super','end'];
const main=document.querySelector('main')!;
function fit(){main.style.transform='translate(-50%,-50%) scale('+Math.min(innerWidth/1920,innerHeight/1080)+')';}
fit();window.addEventListener('resize',fit);
const byId=(id:string)=>document.getElementById(id)! as HTMLButtonElement;
const panel=document.querySelector('section')!;
const note=byId('status');
const logs:{slot:Slot;id:string;choice:string|null;plays:number}[]=[];
function shuffle<T>(items:T[]){
  const copy=items.slice();
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
let slot=0,plays=0,locked=false,sound:HTMLAudioElement|undefined;
const pending=slots.map(()=>shuffle(CAST));
function stop(){if(sound){sound.pause();sound=undefined;}}
byId('stop').onclick=stop;
window.addEventListener('pagehide',stop);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
function choose(id:CharacterId|null){
  if(locked||!plays)return;
  locked=true;
  stop();
  const target=pending[slot][0];
  logs.push({slot:slots[slot],id:target.id,choice:id,plays});
  Array.from(panel.children).forEach(b=>{
    const item=CAST.find(c=>c.id===b.getAttribute('data-id'))!;
    b.classList.toggle('correct',target===item);
    b.lastChild!.textContent=item.name.text;
  });
  note.textContent=(target.id===id?'找对啦！':'听，是'+target.name.text+'。')+'　'+target[slots[slot]].text;
  byId('next').disabled=false;
  byId('skip').disabled=true;
}
function reset(){
  stop();plays=0;locked=false;
  if(!pending[slot].length)pending[slot]=shuffle(CAST);
  const target=pending[slot][0];
  note.textContent='听完再点头像，猜猜是谁。';
  byId('count').textContent='本轮第 '+(CAST.length-pending[slot].length+1)+' / '+CAST.length+' 题';
  byId('next').disabled=byId('skip').disabled=true;
  buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===slot)));
  panel.textContent='';
  const options=shuffle([target,...shuffle(CAST.filter(c=>c!==target)).slice(0,3)]);
  options.forEach((c,i)=>{
    const b=h('button',{'data-id':c.id},h('img',{src:c.face,alt:'',style:portraitStyle(c.id)}),h('span',null,String(i+1)));
    b.disabled=true;
    b.onclick=()=>choose(c.id);
    panel.appendChild(b);
  });
  byId('play').onclick=()=>{
    stop();
    const a=new Audio(target[slots[slot]].src);
    sound=a;
    a.onplaying=()=>{
      if(sound!==a || locked)return;
      plays++;
      note.textContent='点头像，或选「没听清」。';
      byId('skip').disabled=false;
      panel.querySelectorAll('button').forEach(b=>b.disabled=false);
    };
    const fail=()=>{if(sound===a)note.textContent='播放失败，请再试一次。';};
    a.onerror=fail;a.play().catch(fail);
  };
}
function advance(){
  if(locked)pending[slot].shift();
}
const buttons=['名字','登场','招式','胜利'].map((name,i)=>{
  const b=h('button',null,name);
  b.onclick=()=>{if(i!==slot){advance();slot=i;reset();}};
  document.querySelector('nav')!.appendChild(b);
  return b;
});
byId('skip').onclick=()=>choose(null);
byId('next').onclick=()=>{advance();reset();};
byId('save').onclick=()=>{
  if(!logs.length){note.textContent='先完成一题吧。';return;}
  const url=URL.createObjectURL(new Blob([JSON.stringify(logs,null,2)],{type:'application/json'}));
  h('a',{href:url,download:'角色盲听.json'}).click();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
};
reset();
