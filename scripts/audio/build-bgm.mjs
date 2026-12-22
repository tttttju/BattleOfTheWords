#!/usr/bin/env node
// 离线背景音乐后处理管线：按 manifest 裁切 + 余韵回卷（tail-wrap）或交叉淡化无缝循环 + loudnorm + 44.1kHz/128kbps 立体声 AAC(M4A) / MP3。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const WORK_DIR = path.join(REPO_ROOT, 'production/audio');
const OUT_DIR = path.join(REPO_ROOT, 'src', 'assets', 'bgm');

const VALID_SCENES = new Set(['lobby', 'battle', 'boss', 'study', 'explore']);
const VALID_VARIANTS = new Set(['intense']);
const VALID_FORMATS = new Set(['m4a', 'mp3']);
const VALID_LOOP_MODES = new Set(['tail-wrap', 'crossfade']);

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

export function resolveOutputFormat(track, defaults) {
  const raw = (track && track.format) || (defaults && defaults.format) || 'm4a';
  return raw === 'mp3' ? 'mp3' : 'm4a';
}

export function validateManifest(manifest) {
  const errors = [];
  const warnings = [];
  if (!manifest || typeof manifest !== 'object') return { errors: ['manifest 不是 JSON 对象'], warnings };
  if (manifest.version !== 1) errors.push('manifest.version 必须为 1');
  const defaults = manifest.defaults && typeof manifest.defaults === 'object' ? manifest.defaults : {};
  if (defaults.format != null && !VALID_FORMATS.has(defaults.format)) {
    errors.push('defaults.format 只能是 m4a 或 mp3');
  }
  if (defaults.loopMode != null && !VALID_LOOP_MODES.has(defaults.loopMode)) {
    errors.push('defaults.loopMode 只能是 tail-wrap 或 crossfade');
  }
  if (!Array.isArray(manifest.tracks) || !manifest.tracks.length) {
    errors.push('manifest.tracks 必须是非空数组');
    return { errors, warnings };
  }
  const seen = new Set();
  const scenes = new Set();
  const variants = new Set();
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
    if (track.kind !== 'scene' && track.kind !== 'variant' && track.kind !== 'stinger') {
      errors.push(label + ' kind 只能是 scene、variant 或 stinger');
    }
    if (track.format != null && !VALID_FORMATS.has(track.format)) {
      errors.push(label + ' format 只能是 m4a 或 mp3');
    }
    if (track.loopMode != null && !VALID_LOOP_MODES.has(track.loopMode)) {
      errors.push(label + ' loopMode 只能是 tail-wrap 或 crossfade');
    }
    if (track.kind === 'scene') {
      if (!VALID_SCENES.has(track.scene)) {
        errors.push(label + ' scene 必须是 lobby/battle/boss/study/explore');
      }
      if (scenes.has(track.scene)) errors.push(label + ' scene 重复');
      scenes.add(track.scene);
    }
    if (track.kind === 'variant') {
      if (!VALID_SCENES.has(track.scene)) errors.push(label + ' variant.scene 无效');
      if (!VALID_VARIANTS.has(track.variant)) errors.push(label + ' variant 必须是 intense');
      const vKey = `${track.scene}:${track.variant}`;
      if (variants.has(vKey)) errors.push(label + ' variant 重复');
      variants.add(vKey);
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
    if (track.kind === 'scene' || track.kind === 'variant') {
      if (typeof track.bpm !== 'number' || track.bpm <= 0) warnings.push(label + ' 未填写 bpm');
      const loopMode = track.loopMode || defaults.loopMode || 'tail-wrap';
      const fade = (track.fadeMs != null ? track.fadeMs : (defaults.fadeMs != null ? defaults.fadeMs : 40)) / 1000;
      const tail = (track.tailMs != null ? track.tailMs : (defaults.tailMs != null ? defaults.tailMs : 1500)) / 1000;
      const dur = (typeof track.start === 'number' && typeof track.end === 'number') ? track.end - track.start : 0;
      if (loopMode === 'crossfade') {
        if (dur <= fade * 3) {
          errors.push(label + ' 片段过短（需大于 3 倍交叉淡化时长），无法做循环交叉淡化');
        }
      } else {
        if (dur <= Math.max(fade * 3, tail)) {
          errors.push(label + ' 片段过短（需大于余韵回卷时长），无法做余韵回卷循环');
        }
      }
    }
  });
  return { errors, warnings };
}

export function buildFfmpegArgs(track, rawPath, outPath, defaults = {}) {
  const format = resolveOutputFormat(track, defaults);
  const loopMode = track.loopMode || defaults.loopMode || 'tail-wrap';
  const fadeMs = typeof track.fadeMs === 'number' ? track.fadeMs : (typeof defaults.fadeMs === 'number' ? defaults.fadeMs : 40);
  const tailMs = typeof track.tailMs === 'number' ? track.tailMs : (typeof defaults.tailMs === 'number' ? defaults.tailMs : 1500);
  const fade = Math.max(0.005, fadeMs / 1000);
  const tail = Math.max(0.05, tailMs / 1000);
  const sr = defaults.sampleRate || 44100;
  const bitrate = defaults.bitrate || '128k';
  const channels = defaults.channels || 2;
  const tp = defaults.truePeak != null ? defaults.truePeak : -1.5;
  const lra = defaults.lra != null ? defaults.lra : 7;
  const start = Number(track.start) || 0;
  const end = Number(track.end);
  const dur = end - start;

  let filter;
  if (track.kind === 'scene' || track.kind === 'variant') {
    if (loopMode === 'tail-wrap') {
      // 余韵回卷：裁取 [start, end + tail]，将超出 end 的自然混响余韵渐弱后叠回乐段开头，消除循环点凹陷与截断。
      const wrapEnd = Math.round((end + tail) * 10000) / 10000;
      const tailFade = Math.round(tail * 10000) / 10000;
      const bodyDur = Math.round(dur * 10000) / 10000;
      const edgeFade = Math.round(Math.min(0.012, fade) * 10000) / 10000;
      const bodyFadeOutStart = Math.round(Math.max(0, bodyDur - edgeFade) * 10000) / 10000;
      filter = [
        `[0:a]atrim=start=${start}:end=${wrapEnd},asetpts=PTS-STARTPTS,asplit=2[mainSrc][tailSrc]`,
        `[mainSrc]atrim=end=${bodyDur},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=${edgeFade},afade=t=out:st=${bodyFadeOutStart}:d=${edgeFade}[body]`,
        `[tailSrc]atrim=start=${bodyDur},asetpts=PTS-STARTPTS,afade=t=out:st=0:d=${tailFade}[tail]`,
        `[body][tail]amix=inputs=2:duration=first:dropout_transition=0:normalize=0[looped]`,
        `[looped]loudnorm=I=${track.targetLufs}:TP=${tp}:LRA=${lra},aresample=${sr}[out]`,
      ].join(';');
    } else {
      const loopDur = Math.max(fade * 2, dur - fade);
      const crossFade = Math.round(Math.min(fade, Math.max(0.005, dur - loopDur)) * 10000) / 10000;
      filter = [
        `[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,asplit=2[body][tail]`,
        `[tail]atrim=start=${loopDur},asetpts=PTS-STARTPTS[tail2]`,
        `[body]atrim=end=${loopDur},asetpts=PTS-STARTPTS[body2]`,
        `[tail2][body2]acrossfade=d=${crossFade}:c1=tri:c2=tri[cross]`,
        `[cross]loudnorm=I=${track.targetLufs}:TP=${tp}:LRA=${lra},aresample=${sr}[out]`,
      ].join(';');
    }
  } else {
    filter = `[0:a]atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,loudnorm=I=${track.targetLufs}:TP=${tp}:LRA=${lra},aresample=${sr}[out]`;
  }

  const codecArgs = format === 'mp3'
    ? ['-c:a', 'libmp3lame', '-b:a', bitrate]
    : ['-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart'];

  return [
    '-y',
    '-hide_banner',
    '-loglevel', 'error',
    '-i', rawPath,
    '-filter_complex', filter,
    '-map', '[out]',
    ...codecArgs,
    '-ar', String(sr),
    '-ac', String(channels),
    outPath,
  ];
}

function resolveRawSource(baseDir, track) {
  const exact = path.resolve(baseDir, track.source);
  if (fs.existsSync(exact)) return exact;
  const parsed = path.parse(exact);
  for (const ext of ['.wav', '.mp3', '.m4a', '.flac', '.ogg']) {
    const candidate = path.join(parsed.dir, parsed.name + ext);
    if (fs.existsSync(candidate)) return candidate;
  }
  return exact;
}

function parseBitrateBps(bitrate) {
  const s = String(bitrate || '128k').trim().toLowerCase();
  if (s.endsWith('k')) return Math.round(parseFloat(s) * 1000);
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 128000;
}

function readWavPcm16(wavPath) {
  const buf = fs.readFileSync(wavPath);
  let off = 12;
  let channels = 2;
  let sampleRate = 44100;
  let dataOff = 0;
  let dataSize = 0;
  while (off <= buf.length - 8) {
    const id = buf.toString('ascii', off, off + 4);
    const sz = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(off + 10);
      sampleRate = buf.readUInt32LE(off + 12);
    } else if (id === 'data') {
      dataOff = off + 8;
      dataSize = sz;
      break;
    }
    off += 8 + sz + (sz % 2);
  }
  const totalSamples = Math.floor(dataSize / 2);
  const frames = Math.floor(totalSamples / channels);
  const samples = new Float32Array(frames * channels);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = buf.readInt16LE(dataOff + i * 2) / 32768;
  }
  return { samples, channels, sampleRate, frames };
}

function writeWavPcm16(wavPath, samples, channels, sampleRate) {
  const dataSize = samples.length * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0, 'ascii');
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8, 'ascii');
  buf.write('fmt ', 12, 'ascii');
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(channels, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * channels * 2, 28);
  buf.writeUInt16LE(channels * 2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36, 'ascii');
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(s < 0 ? Math.round(s * 32768) : Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(wavPath, buf);
}

function processWithAfconvert(track, rawPath, outPath, defaults) {
  const format = resolveOutputFormat(track, defaults);
  if (format !== 'm4a') {
    console.error(`失败 ${track.slot}：macOS 原生 afconvert 仅支持输出 m4a，mp3 请安装 ffmpeg。`);
    return false;
  }
  const sr = defaults.sampleRate || 44100;
  const channels = defaults.channels || 2;
  const bitrateBps = parseBitrateBps(defaults.bitrate || '128k');
  const loopMode = track.loopMode || defaults.loopMode || 'tail-wrap';
  const fadeMs = typeof track.fadeMs === 'number' ? track.fadeMs : (typeof defaults.fadeMs === 'number' ? defaults.fadeMs : 40);
  const tailMs = typeof track.tailMs === 'number' ? track.tailMs : (typeof defaults.tailMs === 'number' ? defaults.tailMs : 1500);
  const tp = defaults.truePeak != null ? defaults.truePeak : -1.5;
  const tmpIn = path.join(os.tmpdir(), `wa-bgm-in-${track.slot}-${process.pid}.wav`);
  const tmpOut = path.join(os.tmpdir(), `wa-bgm-out-${track.slot}-${process.pid}.wav`);
  try {
    const dec = spawnSync('afconvert', ['-f', 'WAVE', '-d', `LEI16@${sr}`, '-c', String(channels), rawPath, tmpIn], { stdio: 'inherit' });
    if (dec.error || dec.status !== 0) return false;
    const pcm = readWavPcm16(tmpIn);
    const startFrame = Math.min(pcm.frames, Math.max(0, Math.round((Number(track.start) || 0) * sr)));
    const endFrame = Math.min(pcm.frames, Math.max(startFrame + 1, Math.round(Number(track.end) * sr)));
    const bodyFrames = endFrame - startFrame;

    let outFrames = bodyFrames;
    let out = new Float32Array(bodyFrames * channels);

    if (track.kind === 'scene' || track.kind === 'variant') {
      if (loopMode === 'tail-wrap') {
        const edgeFrames = Math.min(Math.round(0.012 * sr), Math.floor(bodyFrames / 4));
        for (let f = 0; f < bodyFrames; f++) {
          let gain = 1;
          if (f < edgeFrames) gain = f / Math.max(1, edgeFrames);
          else if (f >= bodyFrames - edgeFrames) gain = (bodyFrames - 1 - f) / Math.max(1, edgeFrames);
          for (let c = 0; c < channels; c++) {
            out[f * channels + c] = pcm.samples[(startFrame + f) * channels + c] * gain;
          }
        }
        const availTail = Math.max(0, pcm.frames - endFrame);
        const tailFrames = Math.min(availTail, Math.round((tailMs / 1000) * sr), bodyFrames);
        for (let f = 0; f < tailFrames; f++) {
          const fadeOut = 1 - f / Math.max(1, tailFrames);
          for (let c = 0; c < channels; c++) {
            out[f * channels + c] += pcm.samples[(endFrame + f) * channels + c] * fadeOut;
          }
        }
      } else {
        const fadeFrames = Math.min(Math.round((fadeMs / 1000) * sr), Math.floor(bodyFrames / 4));
        outFrames = bodyFrames - fadeFrames;
        out = new Float32Array(outFrames * channels);
        for (let f = 0; f < outFrames; f++) {
          for (let c = 0; c < channels; c++) {
            out[f * channels + c] = pcm.samples[(startFrame + f) * channels + c];
          }
        }
        for (let f = 0; f < fadeFrames; f++) {
          const alpha = f / Math.max(1, fadeFrames);
          const gIn = Math.sin(alpha * Math.PI * 0.5);
          const gOut = Math.cos(alpha * Math.PI * 0.5);
          for (let c = 0; c < channels; c++) {
            const headS = pcm.samples[(startFrame + f) * channels + c];
            const tailS = pcm.samples[(startFrame + outFrames + f) * channels + c];
            out[f * channels + c] = headS * gIn + tailS * gOut;
          }
        }
      }
    } else {
      for (let f = 0; f < bodyFrames; f++) {
        for (let c = 0; c < channels; c++) {
          out[f * channels + c] = pcm.samples[(startFrame + f) * channels + c];
        }
      }
    }

    // 响度归一化至 targetLufs（RMS 近似 + 真峰值保护）
    let sumSq = 0;
    for (let i = 0; i < out.length; i++) sumSq += out[i] * out[i];
    const rms = Math.sqrt(sumSq / Math.max(1, out.length));
    const targetRms = Math.pow(10, track.targetLufs / 20);
    let gain = rms > 1e-6 ? targetRms / rms : 1;
    let peak = 0;
    for (let i = 0; i < out.length; i++) {
      const a = Math.abs(out[i] * gain);
      if (a > peak) peak = a;
    }
    const maxPeak = Math.pow(10, tp / 20);
    if (peak > maxPeak) gain *= maxPeak / peak;
    for (let i = 0; i < out.length; i++) out[i] *= gain;

    writeWavPcm16(tmpOut, out, channels, sr);
    const enc = spawnSync('afconvert', ['-f', 'm4af', '-d', 'aac', '-b', String(bitrateBps), '-s', '2', tmpOut, outPath], { stdio: 'inherit' });
    return !enc.error && enc.status === 0;
  } finally {
    try { if (fs.existsSync(tmpIn)) fs.unlinkSync(tmpIn); } catch (_e) {}
    try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut); } catch (_e) {}
  }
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
      const ext = resolveOutputFormat(track, defaults);
      const rawPath = resolveRawSource(baseDir, track);
      const outPath = path.join(OUT_DIR, track.slot + '.' + ext);
      const exists = fs.existsSync(rawPath) ? '存在' : '缺失（生成前需放入原始母带）';
      const label = track.kind === 'scene'
        ? '场景 ' + track.scene
        : track.kind === 'variant'
          ? `变奏 ${track.scene}:${track.variant}`
          : '短乐句 ' + track.name;
      console.log(`  - ${track.slot}: ${label} · ${rawPath} [${exists}] -> ${path.relative(REPO_ROOT, outPath)}`);
    }
    return 0;
  }
  const ffmpegCheck = spawnSync(opts.ffmpeg, ['-version'], { encoding: 'utf8' });
  const hasFfmpeg = !ffmpegCheck.error && ffmpegCheck.status === 0;
  const afCheck = !hasFfmpeg ? spawnSync('afconvert', ['-h'], { encoding: 'utf8' }) : null;
  const hasAfconvert = Boolean(afCheck && !afCheck.error);
  if (!hasFfmpeg && !hasAfconvert) {
    console.error('未找到可用的 ffmpeg 或 macOS afconvert，请先安装 ffmpeg 或通过 --ffmpeg 指定路径。');
    return 1;
  }
  if (!hasFfmpeg && hasAfconvert) {
    console.log('未检测到 ffmpeg，自动使用 macOS 原生 CoreAudio（afconvert + 内置无缝循环/响度引擎）处理音频。');
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const report = {
    processedAt: new Date().toISOString(),
    manifest: path.relative(REPO_ROOT, manifestPath),
    encoder: hasFfmpeg ? 'ffmpeg' : 'afconvert',
    format: defaults.format || 'm4a',
    loopMode: defaults.loopMode || 'tail-wrap',
    tracks: [],
    totalBytes: 0,
  };
  let processed = 0;
  let failed = 0;
  for (const track of tracks) {
    const ext = resolveOutputFormat(track, defaults);
    const rawPath = resolveRawSource(baseDir, track);
    const outPath = path.join(OUT_DIR, track.slot + '.' + ext);
    if (!fs.existsSync(rawPath)) {
      console.warn(`跳过 ${track.slot}：缺少原始母带 ${path.relative(REPO_ROOT, rawPath)}`);
      continue;
    }
    console.log(`处理 ${track.slot} ...`);
    let ok = false;
    if (hasFfmpeg) {
      const args = buildFfmpegArgs(track, rawPath, outPath, defaults);
      const res = spawnSync(opts.ffmpeg, args, { stdio: 'inherit' });
      ok = !res.error && res.status === 0;
      if (!ok) console.error(`失败 ${track.slot}：ffmpeg 退出码 ${res.status}`);
    } else {
      ok = processWithAfconvert(track, rawPath, outPath, defaults);
    }
    if (!ok) {
      failed += 1;
      continue;
    }
    const bytes = fs.statSync(outPath).size;
    report.tracks.push({
      slot: track.slot,
      kind: track.kind,
      scene: track.scene || null,
      variant: track.variant || null,
      name: track.name || null,
      format: ext,
      bytes,
    });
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
