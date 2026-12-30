// 只在内存中的模拟副本挂接候选规则。锚点缺失或出现多次即中止。
import {build} from 'esbuild';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const simulation = await build({
  entryPoints:['scripts/mechanics/scenarios.mjs'],write:false,bundle:true,platform:'node',format:'esm',loader:{'.webp':'empty'},define:{'import.meta.glob':'Object'},
  plugins:[{name:'simulation-only',setup(b){
    b.onLoad({filter:/core\/battle\/(engine|coop)\.ts$/},({path})=>{
      let contents=readFileSync(path,'utf8');
      function replace(anchor,value){
        assert.equal(contents.split(anchor).length,2,anchor);
        contents=contents.replace(anchor,value);
      }
      if(path.endsWith('/engine.ts')){
        replace('const base = enhanced ? (cfg.redSuperDamage ?? cfg.superDamage) : cfg.superDamage;',
          'const base = (enhanced ? (cfg.redSuperDamage ?? cfg.superDamage) : cfg.superDamage) + trial.extra(p);');
        replace('Math.min(this.state.config.wrongHeal, foe.maxHp - foe.hp)',
          'Math.min(trial.heal(this.state.config.wrongHeal, foe, this.state.players[player]), foe.maxHp - foe.hp)');
      } else {
        replace('    return events;\n  }\n\n  fusionReady()',`    const mate = this.state.players[other(player)];
    if (trial.rescue && (trial.rescue !== 'once' || !this.simulatedRescue) && !this.isSolo() && !this.state.config.sparkRun && this.state.config.forest === undefined
        && this.state.status === 'fighting' && mate.phase === 'down') {
      this.simulatedRescue = true;
      mate.hp = Math.min(500, mate.maxHp);
      mate.streak = mate.energy = mate.rage = mate.feedbackUntil = 0;
      events.push({ type:'heal', player:mate.id, amount:mate.hp, hpAfter:mate.hp });
      events.push(this.dealQuestion(mate.id, now, questionKey(p.question)));
    }
    return events;
  }

  fusionReady()`);
      }
      return {contents:"import {trial} from '../../../scripts/mechanics/policies.ts';\n"+contents,loader:'ts'};
    });
  }}],
});
const code=simulation.outputFiles[0].text;
mkdirSync('dist-mechanics',{recursive:true});
writeFileSync('dist-mechanics/run.mjs',code);
const {report}=await import('../../dist-mechanics/run.mjs');
writeFileSync('dist-mechanics/results.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
import {render} from './report.mjs';
writeFileSync('dist-mechanics/index.html',render(report));
