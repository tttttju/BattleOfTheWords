#!/usr/bin/env node
// 盲听准备（设计稿 §2）：把样音目录里的音频打乱顺序、重命名为 t01.mp3… 隐藏来源，
// 生成试听清单 blind-sheet.csv 与答案表 answer-key.csv（评审听完后对照）。
//
// 文件名约定：<词>--<来源>.mp3，例如 apple--old.mp3 / apple--voiceA.mp3 / apple--voiceB.mp3。
// 用法：node scripts/pronunciation/blind-listen.mjs <样音目录> [--seed 20261208] [--out <输出目录>]
// 输出目录默认为 <样音目录>/blind，脚本会把重命名后的音频复制过去，评审只接触这个目录。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildBlindSheet, toCsv } from './lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

function argValue(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const sourceDir = path.resolve(repoRoot, process.argv[2] || '');
if (!process.argv[2] || !fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
  console.error('用法：node scripts/pronunciation/blind-listen.mjs <样音目录> [--seed 20261208] [--out <输出目录>]');
  process.exit(2);
}
const seed = Number(argValue('--seed', '20261208'));
const outDir = path.resolve(sourceDir, argValue('--out', 'blind'));

const samples = [];
for (const name of fs.readdirSync(sourceDir).sort()) {
  const match = name.match(/^(.+)--(.+)\.mp3$/);
  if (!match) {
    if (name.endsWith('.mp3')) console.error('跳过（命名不符合 <词>--<来源>.mp3）：' + name);
    continue;
  }
  samples.push({ word: match[1], source: match[2], file: name });
}
if (samples.length === 0) {
  console.error('目录里没有符合 <词>--<来源>.mp3 命名的样音。');
  process.exit(2);
}

const sheet = buildBlindSheet(samples, seed);
fs.mkdirSync(outDir, { recursive: true });
for (let i = 0; i < samples.length; i++) {
  fs.copyFileSync(path.join(sourceDir, samples[i].file), path.join(outDir, sheet.rows[i].file));
}
fs.writeFileSync(
  path.join(outDir, 'blind-sheet.csv'),
  toCsv([['顺序', '试听文件', '教学首选（评审填写）', '具体问题（评审填写）'], ...sheet.rows.map((row) => [row.order, row.file, '', ''])]),
  'utf8',
);
fs.writeFileSync(
  path.join(outDir, 'answer-key.csv'),
  toCsv([['试听文件', '样词', '来源'], ...sheet.key.map((row) => [row.file, row.word, row.source])]),
  'utf8',
);

console.log(
  '盲听样本 ' + samples.length + ' 条，输出到 ' + path.relative(repoRoot, outDir) +
    '（seed=' + seed + '）。answer-key.csv 先收好，试听结束后再对答案。',
);
