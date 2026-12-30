import { series, seriesPage } from '../src/ui/common/hero-series';
import manifest from '../production/voice/manifest.json';
import { expect, it } from 'vitest';
import design from '../docs/design/heroes/hero-design.md?raw';
import { CHARACTERS, FREE_IDS } from '../src/characters';
import { BOOK_ORDER } from '../src/core/progression/guardians';
import { FRAMES, portraitStyle } from '../src/ui/common/portrait';
import { awakened } from '../src/ui/common/legend';

const rows = design.split('\n').filter(s => s.startsWith('|')).map(s => s.split('|').slice(1,-1));
const existing = rows.filter(r => /^\d+–\d+$/.test(r[2]));
const future = rows.filter(r => /^\d+$/.test(r[0]));
const ids = [...FREE_IDS,...BOOK_ORDER.map(g => g.id)];

it('百人名册按编号连续，八地各有归属，预留名字和 ID 不重复', () => {
  const names: string[] = [];
  const numbers: number[] = [];
  const worlds: string[] = [];
  for (const [world,,range,members] of existing) {
    const [start,end] = range.split('–').map(Number);
    const team = members.split('、');
    expect(end-start+1).toBe(team.length);
    names.push(...team);
    numbers.push(...team.map((_,i)=>start+i));
    worlds.push(...team.map(()=>world));
  }
  expect(names).toEqual(ids.slice(0,56).map(id => CHARACTERS[id].nameZh));
  expect([...numbers,...future.map(r => Number(r[0]))]).toEqual(Array.from({length:100},(_,i)=>i+1));
  expect(new Set([...names,...future.map(r=>r[3])]).size).toBe(100);
  const keys = [...ids.slice(0,56),...future.map(r=>r[4])];
  expect(new Set(keys).size).toBe(100);
  expect(ids).toEqual([...keys.slice(0,56),...POETS.map(p=>p.id)]);
  worlds.push(...future.map(r=>r[1]));
  expect(new Set(worlds).size).toBe(8);
  expect([...new Set(worlds)].map(w=>worlds.filter(v=>v===w).length)).toEqual([20,16,20,8,12,8,8,8]);
});

it('新增十一组各四人，四种定位齐备，设计要素完整', () => {
  expect(new Set(future.map(r=>r[2])).size).toBe(11);
  for (let i=0;i<future.length;i+=4) {
    const team = future.slice(i,i+4);
    expect(new Set(team.map(r=>r[1]+r[2])).size).toBe(1);
    expect(new Set(team.map(r=>r[7]))).toEqual(new Set(['突击','守护','蓄力','应变']));
    for (const r of team) {
      expect(r).toHaveLength(9);
      expect(r.every(s=>s.trim())).toBe(true);
    }
  }
});

it('全部已发布英雄有五张基础图且 64/64 均有独立觉醒', () => {
  for (const id of ids) {
    const c = CHARACTERS[id];
    expect([c.portrait,c.idle,c.attack,c.hit,c.win].every(Boolean),id).toBe(true);
    expect(awakened(id),id).toBeTruthy();
  }
});

it('头像取景不越界，换回原构图和自定义角色时清除取景', () => {
  for (const [id,[x,y,size]] of Object.entries(FRAMES)) {
    expect(ids).toContain(id);
    expect(Math.min(x,y)).toBeGreaterThanOrEqual(0);
    expect(size).toBeGreaterThan(0);
    expect(Math.max(x,y)+size,id).toBeLessThanOrEqual(100);
  }
  expect(portraitStyle('tuantuan').objectViewBox).toContain('inset(');
  for (const id of ['blaze','dijiang','pet-p1','pet-p2'] as const) {
    expect(portraitStyle(id).objectViewBox).toBe('none');
  }
});

it('角色卡与正式名字、伙伴和胜利录音逐一对应', () => {
  const cards = rows.filter(r => /^#\d+$/.test(r[0]));
  expect(cards).toHaveLength(56);
  cards.forEach(([number,id,name,trait,story,direction,end], i) => {
    expect([Number(number.slice(1)),id,name]).toEqual([i+1,ids[i],CHARACTERS[ids[i]].nameZh]);
    expect(trait && direction).toBeTruthy();
    expect(cards.some(other => other[1] !== id && story.includes(other[2])), name).toBe(true);
    const voice = manifest.samples.find(s => s.id === id && s.kind === 'end');
    expect(end).toBe(voice?.text?.split('（')[0]);
    expect(end.replace(/[，。！]/g,'').length).toBeLessThanOrEqual(9);
  });
});

it('每组四人，与图鉴同序，常态和觉醒分别指向本人素材', () => {
  expect(series.map(team => team.map(g => g.id)).reduce((a,b) => a.concat(b),[]))
    .toEqual(BOOK_ORDER.map(g => g.id));
  for (const team of series) {
    expect(team).toHaveLength(4);
    expect(new Set(team.map(g => g.series)).size).toBe(1);
  }
  for (const id of ids) {
    expect(CHARACTERS[id].idle).toContain('/' + id + '-idle.webp');
    expect(awakened(id)).toContain(POETS.some(p=>p.id===id)?'/'+id+'-awaken.webp':'/legend/'+id+'.webp');
  }
});

it('七组以内保留全部入口，扩容后任意系列可定位并循环翻页', () => {
  for (const count of [1,7,8,10,11,18]) {
    for (let selected = 0; selected < count; selected++) {
      const current = seriesPage(count,selected);
      expect(current.start).toBeLessThanOrEqual(selected);
      expect(current.end).toBeGreaterThan(selected);
      expect(current.end).toBeLessThanOrEqual(count);
      expect(current.end-current.start).toBeLessThanOrEqual(count <= 7 ? 7 : 5);
      expect(seriesPage(count,current.next).previous).toBe(current.start);
      expect(seriesPage(count,current.previous).next).toBe(current.start);
    }
  }
  expect(seriesPage(18,-1).start).toBe(0);
  expect(seriesPage(18,17)).toMatchObject({ start:15,end:18,next:0,previous:10 });
});

import { POETS } from '../src/poets/catalog';
it('诗韵千年占用 101～108，不挤占前百位 ID 和系列',()=>{
  const reserved = new Set<string>([...ids.slice(0,56),...future.map(row=>row[4])]);
  expect(reserved.size).toBe(100);
  for(const p of POETS){
    expect(p.number).toBe(reserved.size+1);
    expect(reserved.has(p.id)).toBe(false);
    reserved.add(p.id);
  }
  expect(reserved.size).toBe(108);
  for(const start of [0,4]){
    const quartet=POETS.slice(start,start+4);
    expect(new Set(quartet.map(p=>p.series)).size).toBe(1);
    expect(new Set(quartet.map(p=>p.talent)).size).toBe(4);
  }
  expect(seriesPage(20,19)).toMatchObject({start:15,end:20,next:0});
});
