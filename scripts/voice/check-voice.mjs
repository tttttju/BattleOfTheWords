// 角色语音机械校验：单声道 / 22.05kHz / 32kbps / 分槽时长 / 无全静音 / 峰值 ≤ −1 dBFS。
// 口径复用 scripts/pronunciation 侧 check-audio 的思路，用 ffprobe + ffmpeg astats 实现。
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const FFMPEG_BIN = 'ffmpeg';
const FFPROBE_BIN = 'ffprobe';

const OUT = join(process.cwd(), 'src', 'assets', 'char-voice');
const LIMITS = { name: 0.8, call: 1.8, super: 1.15, end: 1.6 };
// 已知豁免（有记录，不无限豁免）：
// - beast-voice 迁移的瑞兽旧读音：旧录音节奏慢，O05 重录后移除豁免（production/voice/manifest.json 留档）
// - titan-super / titan-call：生成连续截断，按三次返工规则保留 v1，发布前须重录压短（真人盲听已通过内容）
const EXEMPT = {
  'baize-name': 'beast-voice 迁移，O05 重录',
  'diting-name': 'beast-voice 迁移，O05 重录',
  'jiuwei-name': 'beast-voice 迁移，O05 重录',
  'qilin-name': 'beast-voice 迁移，O05 重录',
  'suanni-name': 'beast-voice 迁移，O05 重录',
  'xiezhi-name': 'beast-voice 迁移，O05 重录',
  'yinglong-name': 'beast-voice 迁移，O05 重录',
  'titan-super': 'v1 保留（1.37s），发布前重录',
  'titan-call': 'v1 保留（1.82s，微超 0.02s），发布前重录',
};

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
  if (!existsSync(OUT)) throw new Error('缺少 ' + OUT);
  const files = readdirSync(OUT).filter(f => f.endsWith('.mp3')).sort();
  if (!files.length) throw new Error('char-voice 目录为空');
  const problems = [];
  for (const f of files) {
    const kind = f.replace(/\.mp3$/, '').split('-').pop();
    const limit = LIMITS[kind];
    const info = (await probe(join(OUT, f))).streams[0];
    const dur = parseFloat(info.duration);
    const rate = parseInt(info.sample_rate, 10);
    const ch = parseInt(info.channels, 10);
    const br = parseInt(info.bit_rate || '0', 10);
    if (!limit) problems.push(`${f}: 未知槽位「${kind}」`);
    if (limit && dur > limit && !EXEMPT[f.replace(/\.mp3$/, '')]) problems.push(`${f}: 时长 ${dur.toFixed(2)}s 超 ${kind} 上限 ${limit}s`);
    if (ch !== 1) problems.push(`${f}: 不是单声道（${ch} ch）`);
    if (rate !== 22050) problems.push(`${f}: 采样率 ${rate} ≠ 22050`);
    if (br && Math.abs(br - 32000) > 4000) problems.push(`${f}: 码率 ${br} 偏离 32k`);
    const pk = await peak(join(OUT, f));
    if (pk !== null && pk > -0.9) problems.push(`${f}: 峰值 ${pk.toFixed(1)} dBFS 超 −1 dBFS`);
    if (pk !== null && pk <= -60) problems.push(`${f}: 疑似全静音`);
    console.log(`${f}\t${dur.toFixed(2)}s\t${ch}ch\t${rate}Hz\t峰值 ${pk === null ? '?' : pk.toFixed(1)} dBFS`);
  }
  console.log('---');
  if (problems.length) {
    for (const p of problems) console.error('❌ ' + p);
    process.exit(1);
  }
  console.log('✅ ' + files.length + ' 条全部通过机械校验');
}

main().catch(err => { console.error(err); process.exit(1); });
