// 角色语音机械校验：单声道 / 22.05kHz / 32kbps / 分槽时长 / 无全静音 / 峰值 ≤ −1 dBFS。
// 口径复用 scripts/pronunciation 侧 check-audio 的思路，用 ffprobe + ffmpeg astats 实现。
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { verifyVoiceReleaseGate } from './voice-gate.mjs';

const FFMPEG_BIN = 'ffmpeg';
const FFPROBE_BIN = 'ffprobe';

const OUT = join(process.cwd(), 'src', 'assets', 'char-voice');
const POET_OUT = join(process.cwd(), 'src', 'assets', 'poet-voice');
const LIMITS = { name: 0.8, call: 1.8, super: 1.15, end: 1.6 };
// 诗人 name 为「我是＋名字！」整句（4～5 字）上限 1.5s；call/super/end 与全库一致。
const POET_LIMITS = { name: 1.5, call: 1.8, super: 1.15, end: 1.6 };

function probe(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFPROBE_BIN, [
      '-v', 'error', '-select_streams', 'a:0',
      '-show_entries', 'stream=channels,sample_rate,bit_rate,duration',
      '-of', 'json', file,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    p.stdout.on('data', d => { out += d; });
    p.on('close', code => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error('ffprobe 失败'))));
  });
}

function peak(file) {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG_BIN, ['-v', 'info', '-i', file, '-af', 'astats=measure_overall=Peak_level:measure_perchannel=none', '-f', 'null', '-'], { stdio: ['ignore', 'ignore', 'pipe'] });
    if (!p || !p.stderr) { resolve(null); return; }
    let err = '';
    p.stderr.on('data', d => { err += d; });
    p.on('close', () => {
      const m = err.match(/Peak level dB:\s*(-?[\d.]+)/);
      resolve(m ? parseFloat(m[1]) : null);
    });
    p.on('error', reject);
  });
}

async function main() {
  // 文本哈希与清单完整性门禁（先跑纯文件/哈希校验，任一不符立即失败，不进入耗时的逐条转码探测）。
  const gate = verifyVoiceReleaseGate(process.cwd());
  if (gate.problems.length) {
    console.error('❌ 文本哈希与清单完整性门禁未通过：');
    for (const p of gate.problems) console.error('  - ' + p);
    process.exit(1);
  }
  console.log(`✅ 文本哈希与清单门禁通过（${gate.roleCount} 位非诗人角色四槽 = ${gate.slotCount} 槽 + 8 位诗人四槽 = ${gate.poetSlotCount} 槽，音文哈希与成品哈希一致、无孤儿、无 beast-voice 残档）`);

  const problems = [];
  async function checkDir(dir, limits, label) {
    if (!existsSync(dir)) throw new Error('缺少 ' + dir);
    const files = readdirSync(dir).filter(f => f.endsWith('.mp3')).sort();
    if (!files.length) throw new Error(label + ' 目录为空');
    for (const f of files) {
      const kind = f.replace(/\.mp3$/, '').split('-').pop();
      const limit = limits[kind];
      const info = (await probe(join(dir, f))).streams[0];
      const dur = parseFloat(info.duration);
      const rate = parseInt(info.sample_rate, 10);
      const ch = parseInt(info.channels, 10);
      const br = parseInt(info.bit_rate || '0', 10);
      if (!limit) problems.push(`${f}: 未知槽位「${kind}」`);
      if (limit && dur > limit) problems.push(`${f}: 时长 ${dur.toFixed(2)}s 超 ${kind} 上限 ${limit}s`);
      if (ch !== 1) problems.push(`${f}: 不是单声道（${ch} ch）`);
      if (rate !== 22050) problems.push(`${f}: 采样率 ${rate} ≠ 22050`);
      if (br && Math.abs(br - 32000) > 4000) problems.push(`${f}: 码率 ${br} 偏离 32k`);
      const pk = await peak(join(dir, f));
      if (pk !== null && pk > -0.9) problems.push(`${f}: 峰值 ${pk.toFixed(1)} dBFS 超 −1 dBFS`);
      if (pk !== null && pk <= -60) problems.push(`${f}: 疑似全静音`);
      console.log(`${label}/${f}\t${dur.toFixed(2)}s\t${ch}ch\t${rate}Hz\t峰值 ${pk === null ? '?' : pk.toFixed(1)} dBFS`);
    }
    return files.length;
  }
  const n1 = await checkDir(OUT, LIMITS, 'char-voice');
  const n2 = await checkDir(POET_OUT, POET_LIMITS, 'poet-voice');
  console.log('---');
  if (problems.length) {
    for (const p of problems) console.error('❌ ' + p);
    process.exit(1);
  }
  console.log(`✅ ${n1 + n2} 条（${n1} 非诗人四槽 + ${n2} 诗人四槽）全部通过机械校验，零豁免`);
}

main().catch(err => { console.error(err); process.exit(1); });
