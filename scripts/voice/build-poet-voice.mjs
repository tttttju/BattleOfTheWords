// 诗人系列专属配音构建：production/voice/raw/poet-*-release.wav → src/assets/poet-voice/*.mp3。
// 诗人四槽 32 条：name=「我是＋名字！」、call=报名词 voice、super=招式名 move、end=胜利名句 quote（name/end 见设计稿 §四，call/super 为战斗补齐）。
// 完整版与精简版均内嵌这 32 条（poet-voice.ts 直接 glob 加载，不走 char-voice.lite 的 speechSynthesis 兜底）。
// 转码与响度口径与 scripts/voice/build-voice.mjs 完全一致：-16 LUFS（受峰值 ≤ −1 dBFS 约束），32kbps / 22.05kHz 单声道。
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'src', 'assets', 'poet-voice');

// <输出名> → 相对 production/voice 的发布源 WAV（母带与同源配音验收记录见 manifest.poetLines）。
export const POET_SOURCES = {
  'menghaoran-name': 'raw/poet-menghaoran-name-release.wav',
  'menghaoran-call': 'raw/poet-menghaoran-call-release.wav',
  'menghaoran-super': 'raw/poet-menghaoran-super-release.wav',
  'menghaoran-end': 'raw/poet-menghaoran-end-release.wav',
  'wangwei-name': 'raw/poet-wangwei-name-release.wav',
  'wangwei-call': 'raw/poet-wangwei-call-release.wav',
  'wangwei-super': 'raw/poet-wangwei-super-release.wav',
  'wangwei-end': 'raw/poet-wangwei-end-release.wav',
  'dufu-name': 'raw/poet-dufu-name-release.wav',
  'dufu-call': 'raw/poet-dufu-call-release.wav',
  'dufu-super': 'raw/poet-dufu-super-release.wav',
  'dufu-end': 'raw/poet-dufu-end-release.wav',
  'libai-name': 'raw/poet-libai-name-release.wav',
  'libai-call': 'raw/poet-libai-call-release.wav',
  'libai-super': 'raw/poet-libai-super-release.wav',
  'libai-end': 'raw/poet-libai-end-release.wav',
  'yangwanli-name': 'raw/poet-yangwanli-name-release.wav',
  'yangwanli-call': 'raw/poet-yangwanli-call-release.wav',
  'yangwanli-super': 'raw/poet-yangwanli-super-release.wav',
  'yangwanli-end': 'raw/poet-yangwanli-end-release.wav',
  'liqingzhao-name': 'raw/poet-liqingzhao-name-release.wav',
  'liqingzhao-call': 'raw/poet-liqingzhao-call-release.wav',
  'liqingzhao-super': 'raw/poet-liqingzhao-super-release.wav',
  'liqingzhao-end': 'raw/poet-liqingzhao-end-release.wav',
  'xinqiji-name': 'raw/poet-xinqiji-name-release.wav',
  'xinqiji-call': 'raw/poet-xinqiji-call-release.wav',
  'xinqiji-super': 'raw/poet-xinqiji-super-release.wav',
  'xinqiji-end': 'raw/poet-xinqiji-end-release.wav',
  'sushi-name': 'raw/poet-sushi-name-release.wav',
  'sushi-call': 'raw/poet-sushi-call-release.wav',
  'sushi-super': 'raw/poet-sushi-super-release.wav',
  'sushi-end': 'raw/poet-sushi-end-release.wav',
};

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

async function transcode(src, dest) {
  const { lufs, peak } = await measure(src);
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
    gain = gain + (-1 - after.peak);
  }
  return after;
}

async function main() {
  if (!existsSync(OUT)) mkdirSync(OUT, { recursive: true });
  let total = 0;
  for (const [name, rel] of Object.entries(POET_SOURCES)) {
    const src = join(ROOT, 'production', 'voice', rel);
    if (!existsSync(src)) throw new Error('素材缺失：' + rel);
    const dest = join(OUT, name + '.mp3');
    const after = await transcode(src, dest);
    total += statSync(dest).size;
    console.log(`${name}.mp3\t${Math.round(statSync(dest).size / 102.4) / 10} KB\t${after.lufs} LUFS\t峰值 ${after.peak} dBFS`);
  }
  console.log(`合计 ${Object.keys(POET_SOURCES).length} 条，${(total / 1024).toFixed(1)} KB`);
}

if (process.argv[1] && process.argv[1].endsWith('build-poet-voice.mjs')) {
  main().catch(err => { console.error(err); process.exit(1); });
}
