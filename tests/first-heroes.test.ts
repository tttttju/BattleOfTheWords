import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CHARACTER_IDS } from '../src/characters';
import { BOOK_ORDER } from '../src/core/progression/guardians';
import type {} from '../production/prototypes/first-heroes/viewer';

const samples = ['libai','hornram','snipbug'];
const dir = 'production/prototypes/first-heroes/art/';

it('三位样板均有独立的六张透明 WebP，待机采用方形取景', () => {
  const images = new Set<string>();
  for (const id of samples) {
    const files = readdirSync(dir).filter(f=>f.startsWith(id+'-'));
    expect(files).toHaveLength(6);
    for (const pose of ['idle','attack','hit','win','portrait','awaken']) {
      const file=readFileSync(dir+id+'-'+pose+'.webp');
      expect(file.toString('ascii',8,16)).toBe('WEBPVP8X');
      expect(file.readUInt32LE(20) & 16).toBe(16);
      const width=1+(file.readUInt32LE(24)&0xffffff);
      const height=1+(file.readUInt32LE(27)&0xffffff);
      expect(Math.max(width,height)).toBeGreaterThanOrEqual(400);
      if(pose==='idle')expect(width).toBe(height);
      images.add(file.toString('base64'));
    }
  }
  expect(images.size).toBe(18);
});

it('未核准的美术样板不改变正式角色池与荣耀顺序',()=>{
  expect(CHARACTER_IDS).toContain('libai');
  for(const id of samples.slice(1)){
    expect(CHARACTER_IDS).not.toContain(id);
    expect(BOOK_ORDER.map(g=>g.id)).not.toContain(id);
  }
});
