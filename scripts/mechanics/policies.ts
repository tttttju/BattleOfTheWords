// 只在模拟和测试中导入。所有计数按单个玩家建立，不读写游戏存档。
import {dayKey, dueAfterCorrect, MASTERY_BOX_ACCURACY as prior} from '../../src/core/learning/mastery';
import {startOfWeek} from '../../src/core/learning/weekly';
import {fairTargets} from '../../src/core/questions/selection';

export class WeekTrial {
  private days = new Map<string,Set<string>>();
  constructor(private claimed=new Set<string>()) {}
  record(now:number,finished:boolean,stamp:boolean) {
    const week=dayKey(startOfWeek(now));
    const days=this.days.get(week) || new Set<string>();
    if (finished || stamp) days.add(dayKey(now));
    this.days.set(week,days);
    const chest=days.size>=4 && !this.claimed.has(week);
    if(chest)this.claimed.add(week);
    return {week,days:days.size,chest};
  }
}

export function reviewMode(box:number,attempt:number,picture:boolean,audio:boolean) {
  if(box<=2)return 'en2zh';
  if(box===3)return (picture?['en2zh','zh2en','pic2en']:['en2zh','zh2en'])[attempt%(picture?3:2)];
  return audio && attempt%2===1?'listen':'zh2en';
}

type Bin = [number,number];
export class Calibration {
  private bins=new Map<string,Bin[]>();
  add(key:string,box:number,ok:boolean){
    const rows=this.bins.get(key)||prior.map(():Bin=>[0,0]);
    rows[box][1]++;
    if(ok)rows[box][0]++;
    this.bins.set(key,rows);
  }
  predict(key:string,k=20){
    const rows=this.bins.get(key);
    // 加权保序回归，合并相邻逆序桶；不将易题数据混入其他学科或难度。
    const blocks:{sum:number;weight:number;length:number}[]=[];
    if(!(k>0))throw Error('先验权重必须为正');
    prior.forEach((p,i)=>{
      const [hits,total]=rows?.[i]||[0,0];
      blocks.push({sum:hits+k*p,weight:total+k,length:1});
      while(blocks.length>1){
        const b=blocks[blocks.length-1],a=blocks[blocks.length-2];
        if(a.sum/a.weight<=b.sum/b.weight)break;
        a.sum+=b.sum;a.weight+=b.weight;a.length+=b.length;
        blocks.pop();
      }
    });
    const result:number[]=[];
    for(const b of blocks)for(let j=0;j<b.length;j++)result.push(b.sum/b.weight);
    return result;
  }
}

export function interval(box:number,r:number,w:number,now:number) {
  const serial=(t:number)=>{const d=new Date(t);return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate());};
  const base=(serial(dueAfterCorrect(box,now))-serial(now))/86400000;
  // 按整数日处理，取整后仍须落在 ±30% 内。首见题不外推。
  const factor=!r && !w?1:w===0?1.2:w>=Math.max(1,r)*.5?.7:1;
  return Math.min(Math.floor(base*1.3),Math.max(Math.ceil(base*.7),Math.round(base*factor)));
}

type Observation={ok:boolean;ms:number};
export function liveTargets(anonymous:boolean,levels:[number,number],a:Observation[],b:Observation[]) {
  const fixed=fairTargets(...levels);
  if(!anonymous && fixed)return fixed;
  if(Math.min(a.length,b.length)<5)return null;
  const windows=[a.slice(-5),b.slice(-5)];
  const times=windows.map(w=>w.reduce((n,e)=>n+Math.max(1,e.ms),0));
  const fastest=Math.min(...times);
  const scores=windows.map((w,i)=>.7*w.filter(e=>e.ok).length/5+.3*fastest/times[i]);
  return fairTargets(scores[0],scores[1]);
}

type Fighter={hp:number;maxHp:number;talent?:{hero:string;reserve:number}};
export const trial={
  perOrb:0,half:false,rescue:false,bonuses:0,halves:0,
  extra(p:Fighter){
    if(!this.perOrb || p.talent?.hero!=='nova' || !p.talent.reserve)return 0;
    this.bonuses++;
    return Math.min(2,p.talent.reserve)*this.perOrb;
  },
  heal(amount:number,foe:Fighter,self:Fighter){
    if(this.half && amount>0 && foe.hp<foe.maxHp && (foe.hp-self.hp)*10>3*foe.maxHp){
      this.halves++;
      return Math.floor(amount/2);
    }
    return amount;
  },
};
