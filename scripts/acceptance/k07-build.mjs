// 只给隔离的离线测试包注入预留名册。复用贝贝素材，不改正式游戏或存档。
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { build } from 'vite';

const rows = readFileSync('docs/design/heroes/hero-design.md', 'utf8').split('\n')
  .filter(line => /^\|\d+\|/.test(line)).map(line => line.split('|'));
const extra = rows.filter(row => Number(row[1]) > 56);
assert.equal(extra.length, 44);
const ids = JSON.stringify(extra.map(row => row[5]));
const entries = extra.map(([,number,,series,name,id]) => ({ id, name, series, score: Number(number) * 100 }));
await build({
  build: { outDir: 'dist-k07' },
  plugins: [{
    name: 'hundred-heroes-test-only', enforce: 'pre',
    transform(code, path) {
      if (path.endsWith('/core/progression/guardians.ts')) {
        return code.replace('  ...POETS,','').replace('export const GUARDIANS =', `
          for (const row of ${JSON.stringify(entries)}) BOOK_ORDER.push({ ...BOOK_ORDER[24], ...row });
          export const GUARDIANS =`).replace('open: false', 'get open() { return sessionStorage.getItem("k07-open") === "yes" }');
      }
      if (path.endsWith('/src/characters.ts')) {
        return code.replace('...poses(g.id)', `...poses(${ids}.includes(g.id) ? "otter" : g.id)`);
      }
      if (path.endsWith('/ui/common/legend.ts')) return code.replace('return asset(id) || poetArt(id,\'awaken\') || undefined;', `return asset(${ids}.includes(id) ? 'otter' : id);`);
    },
  }],
});
