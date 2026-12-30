import {h,onTap} from '../ui/common/dom';
import {STICKERS} from '../data/unlock-catalog';
import {type Poet} from './catalog';

export function scroll(stage:HTMLElement,p:Poet,listen:()=>void,stop:()=>void){
  const card=h('div',{class:'poet-paper'});
  const action=(text:string,fn:()=>void)=>{
    const b=h('button',{class:'gg-btn',type:'button'},text);
    onTap(b,fn);
    return b;
  };
  function show(stickers:boolean){
    if(card.firstChild)stop();
    card.textContent='';
    const body=h('div');
    if(stickers){
      for(const id of p.stickers){
        const s=STICKERS.find(row=>row.id===id)!;
        body.appendChild(h('div',null,s.name+' · '+s.fact));
      }
    }else{
      body.appendChild(h('div',null,p.line+'　《'+p.work+'》'));
      body.appendChild(h('b',null,p.quote));
      body.appendChild(h('div',null,p.reading));
    }
    card.appendChild(body);
    const buttons=h('div',null,action('听名句',listen));
    if(p.stickers.length)buttons.appendChild(action(stickers?'回诗卷':'看贴纸',()=>show(!stickers)));
    card.appendChild(buttons);
  }
  show(false);
  stage.classList.add('poet-stage');
  stage.appendChild(card);
}
