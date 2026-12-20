import { expect, it } from 'vitest';
import design from '../docs/hero-design.md?raw';
import { CHARACTERS, FREE_IDS } from '../src/characters';
import { BOOK_ORDER } from '../src/core/guardians';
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
  expect(ids).toEqual(keys.slice(0,ids.length));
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

it('全部已发布英雄有五张基础图，除西游和山海外都有独立觉醒', () => {
  for (const id of ids) {
    const c = CHARACTERS[id];
    expect([c.portrait,c.idle,c.attack,c.hit,c.win].every(Boolean),id).toBe(true);
    if (!FREE_IDS.slice(12,28).includes(id)) expect(awakened(id),id).toBeTruthy();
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
