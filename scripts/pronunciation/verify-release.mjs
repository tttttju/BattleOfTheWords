#!/usr/bin/env node
// 发布前校验（设计稿 §4 资源校验 / 项目检查 / 发布与回退）。
//
//   node scripts/pronunciation/verify-release.mjs paths        记录升级前资源清单（extract-words 也会生成）
//   node scripts/pronunciation/verify-release.mjs assets       对照清单校验：文件齐全、词键唯一、全部可解码
//   node scripts/pronunciation/verify-release.mjs html record  记录构建产物 HTML 字节数
//   node scripts/pronunciation/verify-release.mjs html diff    与上次记录对比字节差值
//
// assets 会核对资源相对路径与 baseline 完全一致，防止升级时漏文件或混入多余文件；
// 构建前跑一次 html record、构建后再跑一次 html diff，即设计稿要求的“构建前后记录 HTML 字节数与差值”。

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const workDir = path.resolve(repoRoot, 'pronunciation-work');
const baselineFile = path.join(workDir, 'paths-baseline.json');
const htmlRecord = path.join(workDir, 'html-size.json');

const AUDIO_DIRS = [
  { id: 'primary', rel: 'src/assets/voice/primary' },
  { id: 'inquiry', rel: 'src/assets/voice/inquiry' },
  { id: 'builtin', rel: 'src/assets/voice/builtin' },
];

// 单文件游戏的产物（copy-single.mjs 生成的两份拷贝都记录，docs/index.html 供 Pages）。
const HTML_FILES = ['dist/index.html', 'dist/单词擂台.html', 'docs/index.html'];

function argValue(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

function currentPaths() {
  const paths = [];
  for (const dir of AUDIO_DIRS) {
    const full = path.join(repoRoot, dir.rel);
    if (!fs.existsSync(full)) {
      console.error('资源目录缺失：' + dir.rel);
      process.exit(2);
    }
    for (const name of fs.readdirSync(full).sort()) {
      if (name.endsWith('.mp3')) paths.push(dir.rel + '/' + name);
    }
  }
  return paths.sort();
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

const [command, sub] = process.argv.slice(2);

if (command === 'paths') {
  fs.mkdirSync(workDir, { recursive: true });
  const paths = currentPaths();
  fs.writeFileSync(
    baselineFile,
    JSON.stringify({ generatedAt: new Date().toISOString(), paths }, null, 2) + '\n',
    'utf8',
  );
  console.log('已记录 ' + paths.length + ' 个相对路径到 ' + path.relative(repoRoot, baselineFile));
  process.exit(0);
}

if (command === 'assets') {
  if (!fs.existsSync(baselineFile)) fail('缺少 baseline，请先运行 paths 子命令或 extract-words.mjs。');
  const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8')).paths;
  const current = currentPaths();
  const errors = [];

  const baselineSet = new Set(baseline);
  const currentSet = new Set(current);
  for (const p of baseline) if (!currentSet.has(p)) errors.push('清单里有但资源目录缺失：' + p);
  for (const p of current) if (!baselineSet.has(p)) errors.push('资源目录里多出（不在升级前清单）：' + p);
  if (baseline.length !== baselineSet.size) errors.push('baseline 自身有重复路径');

  // 全局词键唯一（word-clips.ts 按文件名建索引，每键只能映射一个音频）。
  const keys = new Map();
  for (const p of current) {
    const stem = path.basename(p, '.mp3');
    if (keys.has(stem)) errors.push('词键重复：' + stem + '（' + keys.get(stem) + ' 与 ' + p + '）');
    else keys.set(stem, p);
  }

  for (const p of current) {
    const full = path.join(repoRoot, p);
    try {
      execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name', '-of', 'csv=p=0', full], { encoding: 'utf8' });
      execFileSync('ffmpeg', ['-v', 'error', '-i', full, '-f', 'null', '-'], { encoding: 'utf8' });
    } catch (err) {
      errors.push('不可解码：' + p + '（' + String(err.stderr || err.message).split('\n')[0] + '）');
    }
  }

  if (errors.length > 0) {
    console.error('资源校验未通过（' + errors.length + ' 项）：');
    for (const e of errors) console.error('  - ' + e);
    process.exit(1);
  }
  console.log('资源校验通过：' + current.length + ' 个文件与升级前清单一致，词键唯一，全部可解码。');
  process.exit(0);
}

if (command === 'html') {
  const only = argValue('--file', null);
  const files = only ? [only] : HTML_FILES;
  if (sub === 'record') {
    fs.mkdirSync(workDir, { recursive: true });
    const record = { recordedAt: new Date().toISOString(), files: {} };
    for (const f of files) {
      const full = path.join(repoRoot, f);
      if (!fs.existsSync(full)) fail('文件不存在，先运行构建：' + f);
      record.files[f] = fs.statSync(full).size;
    }
    fs.writeFileSync(htmlRecord, JSON.stringify(record, null, 2) + '\n', 'utf8');
    for (const f of Object.keys(record.files)) console.log(record.files[f] + ' B  ' + f);
    console.log('已记录 HTML 字节数到 ' + path.relative(repoRoot, htmlRecord));
    process.exit(0);
  }
  if (sub === 'diff') {
    if (!fs.existsSync(htmlRecord)) fail('缺少记录，请先运行 html record。');
    const record = JSON.parse(fs.readFileSync(htmlRecord, 'utf8'));
    let changed = false;
    for (const f of files) {
      const full = path.join(repoRoot, f);
      if (!fs.existsSync(full)) fail('文件不存在：' + f);
      const before = record.files[f];
      if (before === undefined) fail('记录里没有这个文件，请重新 html record：' + f);
      const now = fs.statSync(full).size;
      const delta = now - before;
      changed = changed || delta !== 0;
      console.log((delta >= 0 ? '+' : '') + delta + ' B  ' + f + '（' + before + ' → ' + now + '）');
    }
    if (!changed) console.log('HTML 字节数无变化。');
    process.exit(0);
  }
}

console.error('用法：paths | assets | html record | html diff');
process.exit(2);
