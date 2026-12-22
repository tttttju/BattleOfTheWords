// 角色语音构建：production/voice 原始素材 → 响度归一 → 32kbps/22.05kHz 单声道 mp3 入 src/assets/char-voice/。
// 口径与 scripts/pronunciation/reencode.mjs 一致：-ac 1 -ar 22050 -b:a 32k -map_metadata -1。
// 响度按方案「整体 −16 LUFS，峰值 ≤ −1 dBFS」：ebur128 测积分响度，线性增益一次到位，
// 增益上限由峰值顶格 −1 dBFS 决定（确定性一次编码，不过限幅器）。
// 起音静音修剪（起音 ≤150ms）+ 20ms 淡入 + 60ms 淡出（docs/design/heroes/character-voice.md 音频规格）。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'src', 'assets', 'char-voice');
const BEAST = join(ROOT, 'src', 'assets', 'beast-voice');

// 发布条目：<输出名> → 素材（raw wav 优先，缺省回退 samples m4a）。选择采纳版本见 production/voice/manifest.json。
const SOURCES = {
  'blaze-name': 'samples/blaze-nameonly-32k.m4a',
  'blaze-call': 'raw/blaze-call.wav',
  'blaze-super': 'samples/blaze-super-32k.m4a',
  'blaze-end': 'samples/blaze-end-32k.m4a',
  'frost-name': 'raw/frost-name.wav',
  'frost-call': 'raw/frost-call.wav',
  'frost-super': 'samples/frost-super-32k.m4a',
  'frost-end': 'raw/frost-end.wav',
  'sprout-name': 'raw/sprout-name.wav',
  'sprout-call': 'raw/sprout-call.wav',
  'sprout-super': 'raw/sprout-super.wav',
  'sprout-end': 'raw/sprout-end.wav',
  'titan-name': 'raw/titan-name.wav',
  'titan-call': 'raw/titan-call.wav',
  'titan-super': 'raw/titan-super.wav',
  'titan-end': 'raw/titan-end.wav',
  'ink-name': 'raw/ink-name.wav',
  'ink-call': 'raw/ink-call-v3.wav',
  'ink-super': 'raw/ink-super-v5.wav',
  'ink-end': 'raw/ink-end.wav',
  'pixiu-name': 'samples/pixiu-nameonly-32k.m4a',
  'pixiu-call': 'samples/pixiu-name-32k.m4a',
  'pixiu-super': 'raw/pixiu-super.wav',
  'pixiu-end': 'raw/pixiu-end.wav',
  'nova-name': 'raw/nova-name.wav',
  'nova-call': 'raw/nova-call.wav',
  'nova-super': 'raw/nova-super.wav',
  'nova-end': 'raw/nova-end.wav',
  'zero-name': 'raw/zero-name.wav',
  'zero-call': 'raw/zero-call.wav',
  'zero-super': 'raw/zero-super.wav',
  'zero-end': 'raw/zero-end.wav',
};

// beast-voice 迁移：瑞兽旧读音转作 name 槽（pixiu 已由新管线覆盖，不再迁移）。O05 重录后移除。
const BEAST_MIGRATE = ['baize', 'diting', 'jiuwei', 'qilin', 'suanni', 'xiezhi', 'yinglong'];

function runOut(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', d => { err += d; });
    p.on('close', code => (code === 0 ? resolve(err) : reject(new Error(err.slice(-600)))));
  });
}

async function measure(src) {
  const err = await runOut(['-y', '-v', 'info', '-i', src, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
  const lufs = err.match(/I:\s*(-?[\d.]+)\s*LUFS/);
  const peak = err.match(/Peak:\s*(-?[\d.]+)\s*dBFS/);
  if (!lufs || !peak) throw new Error('响度测量失败：' + src);
  return { lufs: parseFloat(lufs[1]), peak: parseFloat(peak[1]) };
}

const FADES = ['afade=t=in:st=0:d=0.02', 'areverse,afade=t=in:st=0:d=0.06,areverse'].join(',');

// mp3 编码过冲（短句瞬态可过冲 1～3dB），编后复测迭代修正增益，直到峰值 ≤ −1 dBFS。
async function transcode(src, dest) {
  const { lufs, peak } = await measure(src);
  // 短条（<0.45s）ebur128 积分响度不可靠（低于 -60），此时只按峰值顶格
  const lufsGain = lufs > -60 ? Math.min(12, Math.max(-24, -16 - lufs)) : 12;
  let gain = Math.min(lufsGain, -1 - peak);
  let after = null;
  for (let i = 0; i < 3; i++) {
    const chain = [
      'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.03',
      `volume=${gain.toFixed(2)}dB`,
      FADES,
    ].join(',');
    await runOut([
      '-y', '-v', 'error', '-i', src,
      '-af', chain,
      '-ac', '1', '-ar', '22050', '-b:a', '32k', '-map_metadata', '-1',
      dest,
    ]);
    after = await measure(dest);
    if (after.peak <= -0.95) return after;
    gain = gain + (-1 - after.peak); // 过冲部分等量回调
  }
  return after;
}

async function main() {
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  let total = 0;
  const over = [];
  for (const [name, rel] of Object.entries(SOURCES)) {
    const src = join(ROOT, 'production', 'voice', rel);
    if (!existsSync(src)) throw new Error('素材缺失：' + rel);
    const dest = join(OUT, name + '.mp3');
    const after = await transcode(src, dest);
    total += statSync(dest).size;
    if (after.peak > -0.9 || Math.abs(after.lufs + 16) > 1.5) over.push(`${name}(峰值${after.peak}dBFS/${after.lufs}LUFS)`);
    console.log(`${name}.mp3\t${Math.round(statSync(dest).size / 102.4) / 10} KB\t${after.lufs} LUFS\t峰值 ${after.peak} dBFS`);
  }
  for (const id of BEAST_MIGRATE) {
    const src = join(BEAST, id + '.mp3');
    if (!existsSync(src)) throw new Error('beast-voice 缺失：' + id);
    const dest = join(OUT, id + '-name.mp3');
    const after = await transcode(src, dest);
    total += statSync(dest).size;
    if (after.peak > -0.9 || Math.abs(after.lufs + 16) > 1.5) over.push(`${id}-name(峰值${after.peak}dBFS/${after.lufs}LUFS)`);
    console.log(`${id}-name.mp3\t${Math.round(statSync(dest).size / 102.4) / 10} KB（beast-voice 迁移）`);
  }
  console.log('---');
  if (over.length) console.warn('需人工复核：' + over.join(', '));
  console.log('共 ' + (Object.keys(SOURCES).length + BEAST_MIGRATE.length) + ' 条，合计 ' + Math.round(total / 102.4) / 10 + ' KB');
}

main().catch(err => { console.error(err); process.exit(1); });
