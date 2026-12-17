#!/usr/bin/env node
// 离线背景音乐后处理管线：按 manifest 裁切 + 40ms 等功率循环交叉淡化 + loudnorm + 48kbps/32kHz MP3。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const WORK_DIR = path.join(REPO_ROOT, 'audio-work');
const OUT_DIR = path.join(REPO_ROOT, 'src', 'assets', 'bgm');

function parseArgs(argv) {
  const opts = { manifest: path.join(WORK_DIR, 'manifest.json'), check: false, only: null, ffmpeg: 'ffmpeg', help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') opts.check = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--manifest' && argv[i + 1]) opts.manifest = path.resolve(argv[++i]);
    else if (arg === '--only' && argv[i + 1]) opts.only = argv[++i];
    else if (arg === '--ffmpeg' && argv[i + 1]) opts.ffmpeg = argv[++i];
  }
  return opts;
}

export function validateManifest(manifest) {
  const errors = [];
  const warnings = [];
  if (!manifest || typeof manifest !== 'object') return { errors: ['manifest 不是 JSON 对象'], warnings };
  if (manifest.version !== 1) errors.push('manifest.version 必须为 1');
  const defaults = manifest.defaults && typeof manifest.defaults === 'object' ? manifest.defaults : {};
  if (!Array.isArray(manifest.tracks) || !manifest.tracks.length) {
    errors.push('manifest.tracks 必须是非空数组');
    return { errors, warnings };
  }
  const seen = new Set();
  const scenes = new Set();
  const stingers = new Set();
  manifest.tracks.forEach((track, index) => {
    const label = 'tracks[' + index + ']' + (track && track.slot ? ' (' + track.slot + ')' : '');
    if (!track || typeof track !== 'object') {
      errors.push(label + ' 不是对象');
      return;
    }
    if (typeof track.slot !== 'string' || !/^[a-z0-9-]+$/.test(track.slot)) errors.push(label + ' slot 格式不正确');
    if (seen.has(track.slot)) errors.push(label + ' slot 重复');
    seen.add(track.slot);
    if (track.kind !== 'scene' && track.kind !== 'stinger') errors.push(label + ' kind 只能是 scene 或 stinger');
    if (track.kind === 'scene') {
      if (track.scene !== 'lobby' && track.scene !== 'battle' && track.scene !== 'boss' && track.scene !== 'study') {
        errors.push(label + ' scene 必须是 lobby/battle/boss/study');
      }
      if (scenes.has(track.scene)) errors.push(label + ' scene 重复');
      scenes.add(track.scene);
    }
    if (track.kind === 'stinger') {
      if (track.name !== 'win' && track.name !== 'lose') errors.push(label + ' name 必须是 win 或 lose');
      if (stingers.has(track.name)) errors.push(label + ' stinger 重复');
      stingers.add(track.name);
    }
    if (typeof track.source !== 'string' || !track.source) errors.push(label + ' 缺少 source');
    if (typeof track.start !== 'number' || !Number.isFinite(track.start) || track.start < 0) errors.push(label + ' start 无效');
    if (typeof track.end !== 'number' || !Number.isFinite(track.end) || track.end <= (track.start || 0)) errors.push(label + ' end 必须大于 start');
    if (typeof track.targetLufs !== 'number' || !Number.isFinite(track.targetLufs)) errors.push(label + ' targetLufs 无效');
    if (track.kind === 'scene') {
      if (typeof track.bpm !== 'number' || track.bpm <= 0) warnings.push(label + ' 未填写 bpm');
      const fade = (defaults.fadeMs != null ? defaults.fadeMs : 40) / 1000;
      if (typeof track.start === 'number' && typeof track.end === 'number' && track.end - track.start <= fade * 3) {
        errors.push(label + ' 片段过短（需大于 3 倍交叉淡化时长），无法做循环交叉淡化');
      }
    }
  });
  return { errors, warnings };
}

export function buildFfmpegArgs(track, rawPath, outPath, defaults) {
  const fadeMs = typeof defaults.fadeMs === 'number' ? defaults.fadeMs : 40;
  const fade = Math.max(0.005, fadeMs / 1000);
  const sr = defaults.sampleRate || 32000;
  const bitrate = defaults.bitrate || '48k';
  const channels = defaults.channels || 1;
  const tp = defaults.truePeak != null ? defaults.truePeak : -1.5;
  const lra = defaults.lra != null ? defaults.lra : 7;
  const start = Number(track.start) || 0;
  const end = Number(track.end);
  const dur = end - start;
  const loopDur = Math.max(fade * 2, dur - fade);
  const crossFade = Math.round(Math.min(fade, Math.max(0.005, dur - loopDur)) * 10000) / 10000;
  let filter;
  if (track.kind === 'scene') {
    filter = [
      `[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,asplit=2[body][tail]`,
      `[tail]atrim=start=${loopDur},asetpts=PTS-STARTPTS[tail2]`,
      `[body]atrim=end=${loopDur},asetpts=PTS-STARTPTS[body2]`,
      `[tail2][body2]acrossfade=d=${crossFade}:c1=tri:c2=tri[cross]`,
      `[cross]loudnorm=I=${track.targetLufs}:TP=${tp}:LRA=${lra},aresample=${sr}[out]`,
    ].join(';');
  } else {
    filter = `[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,loudnorm=I=${track.targetLufs}:TP=${tp}:LRA=${lra},aresample=${sr}[out]`;
  }
  return [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-i', rawPath,
    '-filter_complex', filter,
    '-map', '[out]',
    '-c:a', 'libmp3lame',
    '-b:a', bitrate,
    '-ar', String(sr),
    '-ac', String(channels),
    outPath,
  ];
}

export function run(manifestPath, opts) {
  const text = fs.readFileSync(manifestPath, 'utf8');
  const manifest = JSON.parse(text);
  const { errors, warnings } = validateManifest(manifest);
  if (errors.length) {
    console.error('manifest 校验失败：\n' + errors.map((e) => '  - ' + e).join('\n'));
    return 1;
  }
  if (warnings.length) console.warn(warnings.map((w) => '提示：' + w).join('\n'));
  const defaults = manifest.defaults || {};
  const baseDir = path.dirname(manifestPath);
  const tracks = (manifest.tracks || []).filter((t) => !opts.only || t.slot === opts.only);
  if (opts.only && !tracks.length) {
    console.error('找不到指定槽位：' + opts.only);
    return 1;
  }
  if (opts.check) {
    console.log(`manifest 校验通过：${tracks.length} 个槽位（${path.relative(REPO_ROOT, manifestPath)}）`);
    for (const track of tracks) {
      const rawPath = path.resolve(baseDir, track.source);
      const outPath = path.join(OUT_DIR, track.slot + '.mp3');
      const exists = fs.existsSync(rawPath) ? '存在' : '缺失（生成前需放入原始母带）';
      console.log(`  - ${track.slot}: ${track.kind === 'scene' ? '场景 ' + track.scene : '短乐句 ' + track.name} · ${rawPath} [${exists}] -> ${path.relative(REPO_ROOT, outPath)}`);
    }
    return 0;
  }
  const ffmpegCheck = spawnSync(opts.ffmpeg, ['-version'], { encoding: 'utf8' });
  if (ffmpegCheck.error || ffmpegCheck.status !== 0) {
    console.error('未找到可用的 ffmpeg，请先安装 ffmpeg 或通过 --ffmpeg 指定路径。');
    return 1;
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const report = {
    processedAt: new Date().toISOString(),
    manifest: path.relative(REPO_ROOT, manifestPath),
    tracks: [],
    totalBytes: 0,
  };
  let processed = 0;
  let failed = 0;
  for (const track of tracks) {
    const rawPath = path.resolve(baseDir, track.source);
    const outPath = path.join(OUT_DIR, track.slot + '.mp3');
    if (!fs.existsSync(rawPath)) {
      console.warn(`跳过 ${track.slot}：缺少原始母带 ${path.relative(REPO_ROOT, rawPath)}`);
      continue;
    }
    console.log(`处理 ${track.slot} ...`);
    const args = buildFfmpegArgs(track, rawPath, outPath, defaults);
    const res = spawnSync(opts.ffmpeg, args, { stdio: 'inherit' });
    if (res.error || res.status !== 0) {
      console.error(`失败 ${track.slot}：ffmpeg 退出码 ${res.status}`);
      failed += 1;
      continue;
    }
    const bytes = fs.statSync(outPath).size;
    report.tracks.push({ slot: track.slot, kind: track.kind, scene: track.scene || null, name: track.name || null, bytes });
    report.totalBytes += bytes;
    processed += 1;
    console.log(`  已生成 ${path.relative(REPO_ROOT, outPath)}（${(bytes / 1024).toFixed(1)} KB）`);
  }
  report.processed = processed;
  report.failed = failed;
  const reportPath = path.join(WORK_DIR, 'bgm-size.json');
  fs.mkdirSync(WORK_DIR, { recursive: true });
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`完成：${processed} 个槽位${failed ? '，失败 ' + failed + ' 个' : ''}；体积报表已写入 ${path.relative(REPO_ROOT, reportPath)}`);
  if (!processed && failed === 0) {
    console.warn('没有可处理的原始母带；完整版会自动回退 Web Audio 合成编曲。');
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('用法：node scripts/audio/build-bgm.mjs [--check] [--only <slot>] [--manifest <file>] [--ffmpeg <path>]');
    process.exit(0);
  }
  try {
    process.exit(run(opts.manifest, opts));
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
