#!/usr/bin/env node
// 音频机械校验（设计稿 §3.3/§3.4/§4 资源校验）。读音本身仍需人工逐词校听。
// 用 ffprobe/ffmpeg 检查：可解码、单声道、44.1 kHz、码率、时长、
// 起音/收尾空白（保留约 100 ms / 150 ms 余量）、全静音、削波（样本峰值 ≤ −1 dBFS，
// 比设计建议的真峰值 −1 dBTP 更严格）。
//
// 用法：node scripts/pronunciation/check-audio.mjs <目录或文件...> [选项]
//   --min-bitrate 96000   最低码率（bps）
//   --max-head 0.35       起音空白上限（秒）
//   --max-tail 0.45       收尾空白上限（秒）
//   --peak-db -1.0        峰值上限（dBFS）
// 候选目录须放在 src/assets 之外，避免构建误收录（§1）。

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

function option(name, fallback) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

const FLAGS = ['--min-bitrate', '--max-head', '--max-tail', '--peak-db'];
const argv = process.argv.slice(2);
const targets = [];
for (let i = 0; i < argv.length; i++) {
  if (FLAGS.indexOf(argv[i]) >= 0) {
    i++; // 跳过选项值
    continue;
  }
  targets.push(argv[i]);
}

const minBitrate = Number(option('--min-bitrate', '96000'));
const maxHead = Number(option('--max-head', '0.35'));
const maxTail = Number(option('--max-tail', '0.45'));
const peakDb = Number(option('--peak-db', '-1.0'));

if (targets.length === 0) {
  console.error('用法：node scripts/pronunciation/check-audio.mjs <目录或文件...>');
  process.exit(2);
}

function collectFiles(target, out) {
  const full = path.resolve(target);
  const stat = fs.statSync(full);
  if (stat.isDirectory()) {
    for (const name of fs.readdirSync(full).sort()) {
      const child = path.join(full, name);
      if (fs.statSync(child).isDirectory()) collectFiles(child, out);
      else if (name.endsWith('.mp3')) out.push(child);
    }
  } else {
    out.push(full);
  }
  return out;
}

function probe(file) {
  const res = spawnSync(
    'ffprobe',
    [
      '-v', 'error',
      '-select_streams', 'a:0',
      '-show_entries', 'stream=codec_name,channels,sample_rate:format=duration,bit_rate',
      '-of', 'json',
      file,
    ],
    { encoding: 'utf8' },
  );
  if (res.status !== 0 || !res.stdout) throw new Error(res.stderr || 'ffprobe 失败');
  const parsed = JSON.parse(res.stdout);
  const stream = (parsed.streams || [])[0] || {};
  const format = parsed.format || {};
  return {
    codec: stream.codec_name || '',
    channels: Number(stream.channels || 0),
    sampleRate: Number(stream.sample_rate || 0),
    bitrate: Number(format.bit_rate || stream.bit_rate || 0),
    duration: Number(format.duration || 0),
  };
}

function decode(file) {
  const res = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
  return res.status === 0 ? res.stderr || '' : res.stderr || '解码失败';
}

function audioFilter(file, filter) {
  const res = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-v', 'info', '-i', file, '-af', filter, '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  return res.stderr || '';
}

function parseVolume(stderr) {
  const max = stderr.match(/max_volume:\s*(-?[\d.]+)\s*dB/);
  const mean = stderr.match(/mean_volume:\s*(-?[\d.]+)\s*dB/);
  return { max: max ? Number(max[1]) : NaN, mean: mean ? Number(mean[1]) : NaN };
}

function parseSilence(stderr) {
  const regions = [];
  let start = null;
  for (const line of stderr.split('\n')) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (s) start = Number(s[1]);
    const e = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (e && start !== null) {
      regions.push({ start, end: Number(e[1]) });
      start = null;
    }
  }
  return regions;
}

const files = [];
for (const target of targets) {
  if (!fs.existsSync(target)) {
    console.error('路径不存在：' + target);
    process.exit(2);
  }
  files.push(...collectFiles(target, []));
}

let failed = 0;
for (const file of files) {
  const rel = path.relative(repoRoot, file) || file;
  const problems = [];
  let info = {};
  try {
    info = probe(file);
  } catch (err) {
    console.log('FAIL ' + rel + ' — 无法读取元数据');
    failed++;
    continue;
  }

  let decodeErr = '';
  try {
    decodeErr = decode(file);
  } catch (err) {
    decodeErr = String(err.stderr || err.message || '解码失败');
  }
  if (decodeErr.trim()) problems.push('解码不完整：' + decodeErr.trim().split('\n')[0]);

  if (info.codec !== 'mp3') problems.push('编码不是 mp3：' + info.codec);
  if (info.channels !== 1) problems.push('不是单声道：' + info.channels + ' 声道');
  if (info.sampleRate !== 44100) problems.push('采样率不是 44.1 kHz：' + info.sampleRate);
  if (info.bitrate && info.bitrate < minBitrate) problems.push('码率 ' + (info.bitrate / 1000).toFixed(0) + ' kbps 低于下限');
  if (info.duration < 0.15) problems.push('时长过短：' + info.duration.toFixed(3) + ' s');
  if (info.duration > 8) problems.push('时长过长：' + info.duration.toFixed(2) + ' s');

  try {
    const vol = parseVolume(audioFilter(file, 'volumedetect'));
    if (isNaN(vol.max)) problems.push('读不到峰值');
    else {
      if (vol.max > peakDb) problems.push('峰值 ' + vol.max + ' dB 超过 ' + peakDb + ' dB（削波风险）');
      if (vol.mean < -60) problems.push('平均音量 ' + vol.mean + ' dB，疑似全静音');
    }
    const regions = parseSilence(audioFilter(file, 'silencedetect=noise=-40dB:d=0.03'));
    const head = regions.length && regions[0].start <= 0.01 ? regions[0].end - regions[0].start : 0;
    const tailRegion = regions.find((r) => info.duration - r.end <= 0.01);
    const tail = tailRegion ? info.duration - tailRegion.start : 0;
    if (head > maxHead) problems.push('起音空白 ' + (head * 1000).toFixed(0) + ' ms 超过 ' + (maxHead * 1000) + ' ms');
    if (tail > maxTail) problems.push('收尾空白 ' + (tail * 1000).toFixed(0) + ' ms 超过 ' + (maxTail * 1000) + ' ms');
  } catch {
    problems.push('音频分析失败');
  }

  if (problems.length > 0) {
    failed++;
    console.log('FAIL ' + rel);
    for (const problem of problems) console.log('     - ' + problem);
  } else {
    console.log(
      'PASS ' + rel + ' — ' + info.duration.toFixed(2) + ' s / ' +
        (info.bitrate / 1000).toFixed(0) + ' kbps / ' + info.sampleRate + ' Hz / ' + info.channels + ' ch',
    );
  }
}

console.log('共 ' + files.length + ' 个文件，未通过 ' + failed + ' 个。');
process.exit(failed > 0 ? 1 : 0);
