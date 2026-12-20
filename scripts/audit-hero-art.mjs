// 角色美术规格巡检：检查 56 位正式角色的基础 5 姿态、觉醒立绘覆盖率、像素分辨率与画风对齐清单。
// 用法：node scripts/audit-hero-art.mjs [--json _reports/hero-art-audit.json]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(dirname(__filename), '..');

const POSES = ['idle', 'attack', 'hit', 'win', 'portrait'];
const HD_MIN_PX = 400;
const CEL_OUTLINE_BACKLOG = [
  'pixiu', 'qilin', 'baize', 'jiuwei', 'suanni', 'xiezhi', 'diting', 'yinglong',
  'otter', 'pearl', 'penguin', 'crab',
];

function webpMeta(filePath) {
  if (!existsSync(filePath)) return null;
  const buf = readFileSync(filePath);
  if (buf.length < 30 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
    return { width: 0, height: 0, alpha: false, bytes: buf.length };
  }
  const chunk = buf.toString('ascii', 12, 16);
  let width = 0;
  let height = 0;
  let alpha = false;
  if (chunk === 'VP8X') {
    const flags = buf[20];
    alpha = Boolean(flags & 0x10);
    width = buf.readUIntLE(24, 3) + 1;
    height = buf.readUIntLE(27, 3) + 1;
  } else if (chunk === 'VP8 ') {
    width = buf.readUInt16LE(26) & 0x3fff;
    height = buf.readUInt16LE(28) & 0x3fff;
  } else if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    width = (bits & 0x3fff) + 1;
    height = ((bits >> 14) & 0x3fff) + 1;
    alpha = Boolean((bits >> 28) & 1);
  }
  return { width, height, alpha, bytes: buf.length };
}

function readHeroIds(root) {
  const charsSrc = readFileSync(resolve(root, 'src/characters.ts'), 'utf8');
  const freeMatch = charsSrc.match(/export const FREE_IDS:[^=]*=\s*\[([\s\S]*?)\];/);
  const free = freeMatch ? Array.from(freeMatch[1].matchAll(/'([a-z0-9-]+)'/g), m => m[1]) : [];
  const guardSrc = readFileSync(resolve(root, 'src/core/guardians.ts'), 'utf8');
  const guard = Array.from(guardSrc.matchAll(/\{\s*id:\s*'([a-z0-9-]+)'/g), m => m[1]);
  return [...free, ...guard];
}

function findPoseFile(root, id, pose) {
  const main = resolve(root, 'src/assets/chars', `${id}-${pose}.webp`);
  if (existsSync(main)) return main;
  const preset = resolve(root, 'src/assets/chars/presets', `${id}-${pose}.webp`);
  if (existsSync(preset)) return preset;
  return null;
}

export function auditHeroArt(root = REPO_ROOT) {
  const ids = readHeroIds(root);
  const missingPoses = [];
  const invalidWebp = [];
  const missingLegend = [];
  const lowResIdle = [];
  const celBacklog = [];
  const celSet = new Set(CEL_OUTLINE_BACKLOG);

  for (const id of ids) {
    for (const pose of POSES) {
      const fp = findPoseFile(root, id, pose);
      if (!fp) {
        missingPoses.push(`${id}-${pose}`);
        continue;
      }
      const meta = webpMeta(fp);
      if (!meta || meta.width <= 0 || meta.height <= 0) {
        invalidWebp.push(`${id}-${pose}`);
      } else if (pose === 'idle' && Math.max(meta.width, meta.height) < HD_MIN_PX) {
        lowResIdle.push({ id, width: meta.width, height: meta.height });
      }
    }
    const legendPath = resolve(root, 'src/assets/legend', `${id}.webp`);
    if (!existsSync(legendPath)) {
      missingLegend.push(id);
    } else {
      const lm = webpMeta(legendPath);
      if (!lm || lm.width <= 0 || lm.height <= 0) invalidWebp.push(`legend/${id}`);
    }
    if (celSet.has(id)) celBacklog.push(id);
  }

  return {
    totalHeroes: ids.length,
    legendCount: ids.length - missingLegend.length,
    missingPoses,
    invalidWebp,
    missingLegend,
    lowResIdle,
    celBacklog,
    passedHardGate: missingPoses.length === 0 && invalidWebp.length === 0,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  const report = auditHeroArt();
  const outIdx = process.argv.indexOf('--json');
  if (outIdx >= 0 && process.argv[outIdx + 1]) {
    const outPath = resolve(REPO_ROOT, process.argv[outIdx + 1]);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  }
  console.log(`角色美术巡检：共 ${report.totalHeroes} 位英雄`);
  console.log(`  基础 5 姿态完整：${report.missingPoses.length === 0 ? '通过' : '缺失 ' + report.missingPoses.join(', ')}`);
  console.log(`  觉醒立绘覆盖：${report.legendCount}/${report.totalHeroes}${report.missingLegend.length ? '（待补：' + report.missingLegend.join('、') + '）' : '（全覆盖）'}`);
  console.log(`  低清待升（idle < ${HD_MIN_PX}px）：${report.lowResIdle.length} 位`);
  console.log(`  2D 描边待重绘定格木偶：${report.celBacklog.length} 位（${report.celBacklog.join('、')}）`);
  if (!report.passedHardGate) process.exit(1);
}
