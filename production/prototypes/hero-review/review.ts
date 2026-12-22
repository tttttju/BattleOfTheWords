import { CHARACTERS, CHARACTER_GROUPS, FREE_IDS } from '../../../src/characters';
import { BOOK_ORDER } from '../../../src/core/progression/guardians';
import { awakened } from '../../../src/ui/common/legend';
import { portraitStyle } from '../../../src/ui/common/portrait';
import { h } from '../../../src/ui/common/dom';
import type { BuiltinCharacterId } from '../../../src/core/types';

const ids = [...FREE_IDS,...BOOK_ORDER.map(g=>g.id)];
const samples: BuiltinCharacterId[] = ['blaze','frost','tuantuan','paopao','dou','shark'];
const series = (id: BuiltinCharacterId) => BOOK_ORDER.find(g=>g.id===id)?.series ??
  CHARACTER_GROUPS.find(g=>g.ids.includes(id))!.label;
const [group,view,size,bg] = document.querySelectorAll('select');
const main = document.querySelector('main')!;
for (const name of new Set(ids.map(series))) group.add(new Option(name));

function render() {
  const n = Number(size.value);
  const light = bg.selectedIndex === 1;
  const index = view.selectedIndex;
  main.style.setProperty('--size',n+'px');
  main.style.setProperty('--stage',bg.value);
  main.style.setProperty('--card',Math.max(168,(n+12)*[3,2,4,1][index]+16)+'px');
  const list = group.selectedIndex===0 ? samples : ids.filter(id=>group.selectedIndex===1 || series(id)===group.value);
  main.replaceChildren(...list.map(id=>{
    const c = CHARACTERS[id];
    function tile(label:string,src?:string,frame=false) {
      return h('figure',{style:{color:light?'#213350':'white'}},
        src ? h('img',{src,alt:c.nameZh+label,style:frame ? portraitStyle(id) : {}}) : h('span',null,'待补'),
        h('figcaption',null,label));
    }
    const face = tile('取景',c.portrait,true);
    const tiles = index===0 ? [face,tile('待机',c.idle),tile('觉醒',awakened(id))] :
      index===1 ? [tile('原头像',c.portrait),face] :
      index===2 ? [tile('待机',c.idle),tile('出招',c.attack),tile('受击',c.hit),tile('胜利',c.win)] : [face];
    return h('article',null,h('header',null,h('b',null,c.nameZh),h('small',null,series(id))),h('section',null,tiles));
  }));
}
for (const el of [group,view,size,bg]) el.onchange = render;
for (const b of document.querySelectorAll('button')) b.onclick = () => {
  b.setAttribute('aria-pressed', String(document.body.classList.toggle(b.id)));
};
render();
