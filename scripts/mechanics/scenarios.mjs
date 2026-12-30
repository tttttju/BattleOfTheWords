import assert from 'node:assert/strict';
import {createBattle} from '../../src/core/battle/engine';
import {createAiPlayer} from '../../src/core/battle/ai';
import {HERO_TRAITS,BEAST_TALENTS} from '../../src/core/battle/heroes';
import {createCoopBattle,COOP_RAGE_MAX} from '../../src/core/battle/coop';
import {DEFAULT_CONFIG,PLAYERS,COOP_MAX_HP} from '../../src/core/types';
import {mulberry32} from '../../src/core/rng';
import {wordKey,MASTERY_BOX_ACCURACY as prior} from '../../src/core/learning/mastery';
import {fairTargets} from '../../src/core/questions/selection';
import {trial,liveTargets,Calibration,WeekTrial,interval,reviewMode} from './policies';

const words=['one','two','three','four','five','six'].map((en,i)=>({en,zh:String(i)}));
const pct=(n,d)=>+(100*n/d).toFixed(2);
export const report={};
const baselines=new Map();
function balance(ids,perOrb=0,half=false,wait=false){
  Object.assign(trial,{perOrb,half,bonuses:0,halves:0});
  const wins=ids.map(()=>0);
  const outcomes=[];
  let games=0,delays=0,seconds=0;
  for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
    for(let n=1;n<=20;n++)for(const [l,r] of [[i,j],[j,i]]){
      const seed=n+100*(i*ids.length+j);
      const e=createBattle(words,{...DEFAULT_CONFIG,heroes:{p1:ids[l],p2:ids[r]}},mulberry32(seed));
      const s=e.state;
      const ai={p1:createAiPlayer('normal',mulberry32(seed*2)),p2:createAiPlayer('normal',mulberry32(seed*2+1))};
      const held={p1:false,p2:false};
      e.start(0);
      for(let t=100;t<=180000 && s.status==='fighting';t+=100){
        e.update(t);
        for(const id of PLAYERS){
          const view=id==='p2'?s:{...s,players:{p1:s.players.p2,p2:s.players.p1}};
          const a=ai[id].step(view,t);
          if(!a)continue;
          if(a.type==='answer')e.answer(id,a.index,t);
          if(a.type==='guard')e.releaseGuard(id,t);
          if(a.type==='boost')e.releaseBoost(id,t);
          if(a.type==='super'){
            const p=s.players[id],threshold=p.maxHp*s.config.redHpRatio;
            // 已红血会直接加强。只在距红血一档伤害内且无法斩杀时等一次 AI 周期。
            if(wait && !held[id] && p.talent?.hero==='nova' && !p.redSuperUsed &&
               p.hp>threshold && p.hp<=threshold+Math.max(...s.config.damageLadder) &&
               view.players.p1.hp>s.config.superDamage+100){held[id]=true;delays++;continue;}
            e.releaseSuper(id,t);
          }
        }
      }
      assert.ok(s.winner);
      wins[s.winner==='p1'?l:r]++;
      seconds+=s.endedAt/1000;
      outcomes.push(s.winner);
      games++;
    }
  }
  const rates=Object.fromEntries(ids.map((id,i)=>[id,pct(wins[i],40*(ids.length-1))]));
  const outside=ids.filter(id=>Math.abs(rates[id]-50)>(id==='nova'?3:5));
  if(!perOrb && !half)baselines.set(ids,outcomes);
  const flips=outcomes.filter((winner,i)=>winner!==baselines.get(ids)[i]).length;
  return {games,rates,outside,flips,seconds:+(seconds/games).toFixed(2),delays,bonuses:trial.bonuses,halves:trial.halves};
}
const ids=Object.keys(HERO_TRAITS);
report.duel={base:balance(ids),orb:balance(ids,50),hold:balance(ids,50,false,true),heal:balance(ids,0,true)};
const expanded=ids.concat(Object.keys(BEAST_TALENTS));
report.expanded={base:balance(expanded),orb:balance(expanded,50),heal:balance(expanded,0,true)};
Object.assign(trial,{perOrb:0,half:false});

// 同一张合成题库，按玩家自己的答题序号取随机数，换座后保持能力和速度。
const library=Array.from({length:60},(_,i)=>({en:'item'+i,zh:'词'+i}));
const keys=new Map(library.map((w,i)=>[wordKey(w.en),i%6]));
const actual=[[.38,.54,.67,.76,.86,.94],[.6,.72,.83,.89,.94,.98]];
const calibrated=actual.map((curve,role)=>{
  const table=new Calibration(),rng=mulberry32(770+role);
  curve.forEach((p,b)=>{for(let i=0;i<100;i++)table.add('english:basic',b,rng()<p);});
  return table.predict('english:basic');
});
report.calibration={prior,actual,calibrated};
function family(kind){
  const equal=kind.startsWith('equal'),speed=kind.startsWith('speed');
  let weakWins=0,assigned=0,wrongSide=0,weakAnswers=0,strongAnswers=0;
  const cold=kind.startsWith('new'),dynamic=kind.endsWith('Live');
  const known=kind.startsWith('known');
  for(let seed=1;seed<=200;seed++)for(const weak of PLAYERS){
    const role=id=>id===weak?0:1;
    const curves=kind==='knownCalibrated'?calibrated:[prior,prior];
    const levels=PLAYERS.map(id=>known?curves[role(id)].reduce((a,b)=>a+b,0)/6:.6);
    const staticTargets=fairTargets(...levels);
    const obs={p1:[],p2:[]},rng=[mulberry32(2000+seed),mulberry32(4000+seed)];
    const selectors=Object.fromEntries(PLAYERS.map(id=>[id,{isDue:()=>false,
      predict:key=>cold?undefined:curves[role(id)][keys.get(key)],target:staticTargets?.[id]}]));
    const game=createBattle(library,{...DEFAULT_CONFIG},mulberry32(seed),selectors);
    game.start(0);
    for(let t=100;t<220000 && game.state.status==='fighting';t+=100){
      game.update(t);
      for(const id of PLAYERS){
        const p=game.state.players[id],r=role(id),ms=t-p.questionStartedAt;
        if(game.state.status!=='fighting'||p.phase!=='answering'||!p.question||ms<(r||equal?2300:2800))continue;
        const q=p.question;
        const ok=rng[r]()<actual[equal||speed?1:r][keys.get(wordKey(q.word.en))];
        game.answer(id,ok?q.answerIndex:(q.answerIndex+1)%4,t);
        obs[id].push({ok,ms});
        if(r)strongAnswers++;else weakAnswers++;
        if(dynamic){
          const next=liveTargets(!cold,levels,obs.p1,obs.p2);
          for(const seat of PLAYERS)selectors[seat].target=next?.[seat];
          if(next){assigned++;if(next.weak!==weak)wrongSide++;}
        }
      }
    }
    assert.ok(game.state.winner);
    if(game.state.winner===weak)weakWins++;
  }
  return {games:400,weakWin:pct(weakWins,400),weakAnswers,strongAnswers,assigned,wrongSide};
}
report.fair=Object.fromEntries(['knownPrior','knownCalibrated','anonymous','anonymousLive','new','newLive','equal','equalLive','speed','speedLive'].map(k=>[k,family(k)]));
assert.deepEqual(family('anonymousLive'),report.fair.anonymousLive);

// 合作试验：明确构造倒地瞬间，避免把条件样本误报为自然倒地率。
const coop=(seed=1,target=24)=>createCoopBattle(words,{...DEFAULT_CONFIG,maxHp:COOP_MAX_HP,shields:0},mulberry32(seed),target);
function rescueCase(enabled){
  trial.rescue=enabled;
  let wait=0,clears=0,returned=0,downs=0,rescuedGames=0;
  for(let seed=1;seed<=100;seed++)for(const down of PLAYERS){
    const game=coop(seed),s=game.state;
    let rescued=false;
    const partner=down==='p1'?'p2':'p1';
    game.start(0);
    const kid=s.players[down],adult=s.players[partner];
    kid.hp=1;
    game.answer(down,(kid.question.answerIndex+1)%4,100);
    assert.equal(kid.phase,'down');
    const rnd={p1:mulberry32(seed*3),p2:mulberry32(seed*3+1)};
    for(let t=200;t<=180000 && s.status==='fighting';t+=100){
      if(kid.phase==='down')wait+=100;
      game.update(t);
      for(const id of [partner,down]){
        const p=s.players[id];
        if(p.phase!=='answering'||!p.question||s.status!=='fighting')continue;
        if(p.rage===COOP_RAGE_MAX){
          const dead=kid.phase==='down';
          game.smash(id,t);
          if(dead && kid.phase==='answering'){returned++;rescued=true;}
        }
        if(s.status!=='fighting'||!p.question||t-p.questionStartedAt<2000)continue;
        const q=p.question;
        const events=game.answer(id,rnd[id]()<(id===down?.7:.9)?q.answerIndex:(q.answerIndex+1)%4,t);
        downs+=events.filter(e=>e.type==='playerDown'&&e.player===down).length;
      }
    }
    assert.notEqual(s.status,'fighting');
    if(s.outcome==='cleared')clears++;
    if(rescued)rescuedGames++;
  }
  return {games:200,waitSeconds:wait/200000,clears,rescuedGames,returned,repeatDowns:downs};
}
report.coop={base:rescueCase(false),once:rescueCase('once'),rescue:rescueCase(true)};
for(const target of [1,24]){
  const e=coop(1,target);e.start(0);
  const {p1,p2}=e.state.players;
  Object.assign(p1,{phase:'down',question:null,hp:0,energy:1,rage:2,streak:2});
  p2.rage=COOP_RAGE_MAX;
  const events=e.smash('p2',800);
  if(target===1){assert.equal(e.state.outcome,'cleared');assert.equal(p1.hp,0);}
  else{
    assert.deepEqual([p1.hp,p1.phase,p1.energy,p1.rage,p1.streak,p2.rage],[500,'answering',0,0,0,0]);
    assert.ok(events.some(e=>e.type==='question'&&e.player==='p1'));
    assert.ok(e.answer('p1',p1.question.answerIndex,900).length);
  }
}
{
  const e=coop();e.start(0);
  for(const id of PLAYERS){
    const p=e.state.players[id];p.hp=1;
    e.answer(id,(p.question.answerIndex+1)%4,100);
  }
  assert.equal(e.state.outcome,'defeated');
  assert.deepEqual(e.smash('p1',200),[]);
}
const date=i=>new Date(2026,11,28+i,12).getTime();
const patterns=[];
for(let mask=0;mask<128;mask++){
  const week=new WeekTrial();
  let chests=0,days=0;
  for(let i=0;i<7;i++){
    if(mask&(1<<i)){
      days++;
      if(week.record(date(i),i%2===0,i%2===1).chest)chests++;
      assert.equal(week.record(date(i),true,true).chest,false);
    }else week.record(date(i),false,false);
  }
  assert.equal(chests,Number(days>=4));
  patterns.push(chests);
}
report.week={patterns:patterns.length,eligible:patterns.filter(Boolean).length};
report.review=prior.map((_,box)=>({box,
  modes:Array.from({length:6},(_,i)=>reviewMode(box,i,true,true)),
  offline:Array.from({length:6},(_,i)=>reviewMode(box,i,false,false)),
  base:interval(box,4,1,date(0)),hard:interval(box,4,3,date(0)),clean:interval(box,4,0,date(0))}));

// 使用正式首次验证窗口。按呈现方式标注，听音题底层仍是英选中。
import {QuestionDeck} from '../../src/core/questions/questions';
import {defaultMasteryStore,ensureProfile,applyAnswer} from '../../src/core/learning/mastery';
report.l7=[];
for(const arm of ['fixed','rotate','fallback']){
  for(let box=0;box<6;box++)for(let attempt=0;attempt<6;attempt++){
    const mode=arm==='fixed'?'en2zh':reviewMode(box,attempt,arm==='rotate',arm==='rotate');
    const q=new QuestionDeck(words,mode,mulberry32(10+attempt)).forWord(words[attempt],1);
    assert.equal(q.mode,mode==='listen'?'en2zh':mode);
    assert.equal(q.options[q.answerIndex],q.mode==='en2zh'?q.word.zh:q.word.en);
    const profile=ensureProfile(defaultMasteryStore(),'sample',date(0));
    applyAnswer(profile,q,true,date(0));
    const item=profile.items[wordKey(q.word.en)];
    item.b=box;
    const days=5+attempt%5;
    applyAnswer(profile,q,false,date(4));
    assert.equal(item.l7,undefined);
    item.b=box;
    applyAnswer(profile,q,attempt%2===0,date(days));
    applyAnswer(profile,q,attempt%2!==0,date(9));
    assert.equal(item.l7.days,days);
    assert.equal(item.l7.ok,attempt%2===0);
    report.l7.push({arm,box,mode,days,ok:item.l7.ok});
  }
}
