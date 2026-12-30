// 在诗人预览副本中把预留的 57～100 插回原位，只用于分页检查。
import {build} from 'vite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const extras=readFileSync('docs/design/heroes/hero-design.md','utf8').split('\n')
 .filter(line=>/^\|\d+\|/.test(line)).map(line=>line.split('|')).filter(r=>+r[1]>56 && +r[1]<=100)
 .map(([,number,,series,name,id])=>({id,series,name,score:+number*100}));
assert.equal(extras.length,44);
const ids=JSON.stringify(extras.map(g=>g.id));
await build({build:{outDir:'dist-capacity'},plugins:[{name:'reserved-slots',enforce:'pre',transform(code,path){
 if(path.endsWith('/core/progression/guardians.ts')){
   assert.ok(code.includes('...POETS,'));
   return code.replace('export const GUARDIANS =',`BOOK_ORDER.splice(28,0,...${JSON.stringify(extras)}.map(x=>({...BOOK_ORDER[24],...x})));export const GUARDIANS =`);
 }
 if(path.endsWith('/src/characters.ts'))return code.replace('...poses(g.id)',`...poses(${ids}.includes(g.id)?'otter':g.id)`);
}}]});
