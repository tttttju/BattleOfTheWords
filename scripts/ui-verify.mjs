// 统一浏览器验收入口：依次运行 V01～V10 与 K 系列（认识钟表）验收脚本。
// 用法：npm run test:ui [-- 仅跑部分，如: npm run test:ui v02 v09 或 npm run test:ui k-clock]
// 需要 CHROMIUM_PATH（或让脚本自动发现）与 playwright-core 所在 NODE_PATH，见各脚本头部说明。
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const only = process.argv.slice(2);
const scripts = readdirSync(here)
  .filter(f => /^(v\d+|k-[a-z]+)\.cjs$/.test(f))
  .sort()
  .filter(f => (only.length ? only.some(o => f.startsWith(o)) : true));

if (!scripts.length) {
  console.error('没有匹配的验收脚本');
  process.exit(1);
}

const results = [];
let failed = 0;
for (const script of scripts) {
  const res = spawnSync(process.execPath, [join(here, script)], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: process.env,
  });
  const ok = res.status === 0;
  results.push({ script, ok });
  if (!ok) failed++;
  console.log(ok ? `\n[pass] ${script}` : `\n[FAIL] ${script}`);
}

console.log('\n===== 浏览器验收汇总 =====');
for (const r of results) console.log(`${r.ok ? '✅' : '❌'} ${r.script}`);
console.log(`${results.length - failed}/${results.length} 通过`);
process.exit(failed ? 1 : 0);
