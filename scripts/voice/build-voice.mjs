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
  'titan-call': 'raw/titan-call-release.wav',
  'titan-super': 'raw/titan-super-release.wav',
  'titan-end': 'raw/titan-end.wav',
  'ink-name': 'raw/ink-name.wav',
  'ink-call': 'raw/ink-call-v3.wav',
  'ink-super': 'raw/ink-super-v5.wav',
  'ink-end': 'raw/ink-end.wav',
  'pixiu-name': 'raw/pixiu-name-release.wav',
  'pixiu-call': 'raw/pixiu-call-release.wav',
  'pixiu-super': 'raw/pixiu-super-release.wav',
  'pixiu-end': 'raw/pixiu-end-release.wav',
  'nova-name': 'raw/nova-name.wav',
  'nova-call': 'raw/nova-call.wav',
  'nova-super': 'raw/nova-super.wav',
  'nova-end': 'raw/nova-end.wav',
  'zero-name': 'raw/zero-name.wav',
  'zero-call': 'raw/zero-call.wav',
  'zero-super': 'raw/zero-super.wav',
  'zero-end': 'raw/zero-end.wav',
  // O05 第 1 位 雷（volt）——四槽同一母带续写；super/end 经 ASR 复核非目标语音后采用 fix1 重录版
  'volt-name': 'raw/volt-name.wav',
  'volt-call': 'raw/volt-call-v2.wav',
  'volt-super': 'raw/volt-super-fix1-at.wav',
  'volt-end': 'raw/volt-end-fix1.wav',
  // O05 第 2～6 位（按批交付、逐位验收）：潮/风/砂/音/月
  // 报名词取完整念清的 call-v2，将感叹号处 0.45～0.67s 长静音压为 90ms（tide/dune 再经 atempo 微调到 1.65s 内）
  // 用户听音反馈 + ASR 交叉核验后，10 条非语音异常槽位全部用 fix1 重录（ASR 核对目标字通过）
  'tide-name': 'raw/tide-name-fix1.wav',
  'tide-call': 'raw/tide-call-tight.wav',
  'tide-super': 'raw/tide-super-fix1-at.wav',
  'tide-end': 'raw/tide-end-fix1.wav',
  'breeze-name': 'raw/breeze-name.wav',
  'breeze-call': 'raw/breeze-call-tight.wav',
  'breeze-super': 'raw/breeze-super-fix1-at.wav',
  'breeze-end': 'raw/breeze-end.wav',
  'dune-name': 'raw/dune-name-fix1.wav',
  'dune-call': 'raw/dune-call-tight.wav',
  'dune-super': 'raw/dune-super-fix1-at.wav',
  'dune-end': 'raw/dune-end-fix1.wav',
  'chime-name': 'raw/chime-name.wav',
  'chime-call': 'raw/chime-call-tight.wav',
  'chime-super': 'raw/chime-super-fix4a-trim.wav',
  'chime-end': 'raw/chime-end-fix1.wav',
  'luna-name': 'raw/luna-name.wav',
  'luna-call': 'raw/luna-call.wav',
  'luna-super': 'raw/luna-super-fix1-at.wav',
  'luna-end': 'raw/luna-end-v2.wav',
  'qilin-name': 'raw/qilin-name-release.wav',
  'qilin-call': 'raw/qilin-call-release.wav',
  'qilin-super': 'raw/qilin-super-release.wav',
  'qilin-end': 'raw/qilin-end-release.wav',
  'baize-name': 'raw/baize-name-release.wav',
  'baize-call': 'raw/baize-call-release.wav',
  'baize-super': 'raw/baize-super-release.wav',
  'baize-end': 'raw/baize-end-release.wav',
  'jiuwei-name': 'raw/jiuwei-name-release.wav',
  'jiuwei-call': 'raw/jiuwei-call-release.wav',
  'jiuwei-super': 'raw/jiuwei-super-release.wav',
  'jiuwei-end': 'raw/jiuwei-end-release.wav',
  'suanni-name': 'raw/suanni-name-release.wav',
  'suanni-call': 'raw/suanni-call-release.wav',
  'suanni-super': 'raw/suanni-super-release.wav',
  'suanni-end': 'raw/suanni-end-release.wav',
  'xiezhi-name': 'raw/xiezhi-name-release.wav',
  'xiezhi-call': 'raw/xiezhi-call-release.wav',
  'xiezhi-super': 'raw/xiezhi-super-release.wav',
  'xiezhi-end': 'raw/xiezhi-end-release.wav',
  'diting-name': 'raw/diting-name-release.wav',
  'diting-call': 'raw/diting-call-release.wav',
  'diting-super': 'raw/diting-super-release.wav',
  'diting-end': 'raw/diting-end-release.wav',
  'yinglong-name': 'raw/yinglong-name-release.wav',
  'yinglong-call': 'raw/yinglong-call-release.wav',
  'yinglong-super': 'raw/yinglong-super-release.wav',
  'yinglong-end': 'raw/yinglong-end-release.wav',
  // 西游记扩展 8 位（O05 批次 2026-12-23）
  'wukong-name': 'raw/wukong-name-release.wav',
  'wukong-call': 'raw/wukong-call-release.wav',
  'wukong-super': 'raw/wukong-super-release.wav',
  'wukong-end': 'raw/wukong-end-release.wav',
  'bajie-name': 'raw/bajie-name-release.wav',
  'bajie-call': 'raw/bajie-call-release.wav',
  'bajie-super': 'raw/bajie-super-release.wav',
  'bajie-end': 'raw/bajie-end-release.wav',
  'wujing-name': 'raw/wujing-name-release.wav',
  'wujing-call': 'raw/wujing-call-release.wav',
  'wujing-super': 'raw/wujing-super-release.wav',
  'wujing-end': 'raw/wujing-end-release.wav',
  'bailong-name': 'raw/bailong-name-release.wav',
  'bailong-call': 'raw/bailong-call-release.wav',
  'bailong-super': 'raw/bailong-super-release.wav',
  'bailong-end': 'raw/bailong-end-release.wav',
  'tieshan-name': 'raw/tieshan-name-release.wav',
  'tieshan-call': 'raw/tieshan-call-release.wav',
  'tieshan-super': 'raw/tieshan-super-release.wav',
  'tieshan-end': 'raw/tieshan-end-release.wav',
  'bullking-name': 'raw/bullking-name-release.wav',
  'bullking-call': 'raw/bullking-call-release.wav',
  'bullking-super': 'raw/bullking-super-release.wav',
  'bullking-end': 'raw/bullking-end-release.wav',
  'erlang-name': 'raw/erlang-name-release.wav',
  'erlang-call': 'raw/erlang-call-release.wav',
  'erlang-super': 'raw/erlang-super-release.wav',
  'erlang-end': 'raw/erlang-end-release.wav',
  'nezha-name': 'raw/nezha-name-release.wav',
  'nezha-call': 'raw/nezha-call-release.wav',
  'nezha-super': 'raw/nezha-super-release.wav',
  'nezha-end': 'raw/nezha-end-release.wav',
  // 山海经/异兽扩展 8 位（O05 批次 2026-12-23）
  'jingwei-name': 'raw/jingwei-name-release.wav',
  'jingwei-call': 'raw/jingwei-call-release.wav',
  'jingwei-super': 'raw/jingwei-super-release.wav',
  'jingwei-end': 'raw/jingwei-end-release.wav',
  'kui-name': 'raw/kui-name-release.wav',
  'kui-call': 'raw/kui-call-release.wav',
  'kui-super': 'raw/kui-super-release.wav',
  'kui-end': 'raw/kui-end-release.wav',
  'luwu-name': 'raw/luwu-name-release.wav',
  'luwu-call': 'raw/luwu-call-release.wav',
  'luwu-super': 'raw/luwu-super-release.wav',
  'luwu-end': 'raw/luwu-end-release.wav',
  'bifang-name': 'raw/bifang-name-release.wav',
  'bifang-call': 'raw/bifang-call-release.wav',
  'bifang-super': 'raw/bifang-super-release.wav',
  'bifang-end': 'raw/bifang-end-release.wav',
  'dijiang-name': 'raw/dijiang-name-release.wav',
  'dijiang-call': 'raw/dijiang-call-release.wav',
  'dijiang-super': 'raw/dijiang-super-release.wav',
  'dijiang-end': 'raw/dijiang-end-release.wav',
  'bo-name': 'raw/bo-name-release.wav',
  'bo-call': 'raw/bo-call-release.wav',
  'bo-super': 'raw/bo-super-release.wav',
  'bo-end': 'raw/bo-end-release.wav',
  'huan-name': 'raw/huan-name-release.wav',
  'huan-call': 'raw/huan-call-release.wav',
  'huan-super': 'raw/huan-super-release.wav',
  'huan-end': 'raw/huan-end-release.wav',
  'luoyu-name': 'raw/luoyu-name-release.wav',
  'luoyu-call': 'raw/luoyu-call-release.wav',
  'luoyu-super': 'raw/luoyu-super-release.wav',
  'luoyu-end': 'raw/luoyu-end-release.wav',
  // 萌趣伙伴 4 位 + 超能战队 3 位（O05 批次 2026-12-23）
  'tuantuan-name': 'raw/tuantuan-name-release.wav',
  'tuantuan-call': 'raw/tuantuan-call-release.wav',
  'tuantuan-super': 'raw/tuantuan-super-release.wav',
  'tuantuan-end': 'raw/tuantuan-end-release.wav',
  'paopao-name': 'raw/paopao-name-release.wav',
  'paopao-call': 'raw/paopao-call-release.wav',
  'paopao-super': 'raw/paopao-super-release.wav',
  'paopao-end': 'raw/paopao-end-release.wav',
  'tangtang-name': 'raw/tangtang-name-release.wav',
  'tangtang-call': 'raw/tangtang-call-release.wav',
  'tangtang-super': 'raw/tangtang-super-release.wav',
  'tangtang-end': 'raw/tangtang-end-release.wav',
  'dou-name': 'raw/dou-name-release.wav',
  'dou-call': 'raw/dou-call-release.wav',
  'dou-super': 'raw/dou-super-release.wav',
  'dou-end': 'raw/dou-end-release.wav',
  'bao-name': 'raw/bao-name-release.wav',
  'bao-call': 'raw/bao-call-release.wav',
  'bao-super': 'raw/bao-super-release.wav',
  'bao-end': 'raw/bao-end-release.wav',
  'shark-name': 'raw/shark-name-release.wav',
  'shark-call': 'raw/shark-call-release.wav',
  'shark-super': 'raw/shark-super-release.wav',
  'shark-end': 'raw/shark-end-release.wav',
  'falcon-name': 'raw/falcon-name-release.wav',
  'falcon-call': 'raw/falcon-call-release.wav',
  'falcon-super': 'raw/falcon-super-release.wav',
  'falcon-end': 'raw/falcon-end-release.wav',

  // 幻兽骑士 4 位 + 青龙/朱雀（O05 批次 2026-12-23）
  'dream-name': 'raw/dream-name-release.wav',
  'dream-call': 'raw/dream-call-release.wav',
  'dream-super': 'raw/dream-super-release.wav',
  'dream-end': 'raw/dream-end-release.wav',
  'fang-name': 'raw/fang-name-release.wav',
  'fang-call': 'raw/fang-call-release.wav',
  'fang-super': 'raw/fang-super-release.wav',
  'fang-end': 'raw/fang-end-release.wav',
  'stripe-name': 'raw/stripe-name-release.wav',
  'stripe-call': 'raw/stripe-call-release.wav',
  'stripe-super': 'raw/stripe-super-release.wav',
  'stripe-end': 'raw/stripe-end-release.wav',
  'jade-name': 'raw/jade-name-release.wav',
  'jade-call': 'raw/jade-call-release.wav',
  'jade-super': 'raw/jade-super-release.wav',
  'jade-end': 'raw/jade-end-release.wav',
  'azure-name': 'raw/azure-name-release.wav',
  'azure-call': 'raw/azure-call-release.wav',
  'azure-super': 'raw/azure-super-release.wav',
  'azure-end': 'raw/azure-end-release.wav',
  'vermilion-name': 'raw/vermilion-name-release.wav',
  'vermilion-call': 'raw/vermilion-call-release.wav',
  'vermilion-super': 'raw/vermilion-super-release.wav',
  'vermilion-end': 'raw/vermilion-end-release.wav',

  // 传说神兽补尾 2 位 + 深海奇兵 4 位（O05 批次 2026-12-23）
  'basalt-name': 'raw/basalt-name-release.wav',
  'basalt-call': 'raw/basalt-call-release.wav',
  'basalt-super': 'raw/basalt-super-release.wav',
  'basalt-end': 'raw/basalt-end-release.wav',
  'emperor-name': 'raw/emperor-name-release.wav',
  'emperor-call': 'raw/emperor-call-release.wav',
  'emperor-super': 'raw/emperor-super-release.wav',
  'emperor-end': 'raw/emperor-end-release.wav',
  'otter-name': 'raw/otter-name-release.wav',
  'otter-call': 'raw/otter-call-release.wav',
  'otter-super': 'raw/otter-super-release.wav',
  'otter-end': 'raw/otter-end-release.wav',
  'pearl-name': 'raw/pearl-name-release.wav',
  'pearl-call': 'raw/pearl-call-release.wav',
  'pearl-super': 'raw/pearl-super-release.wav',
  'pearl-end': 'raw/pearl-end-release.wav',
  'penguin-name': 'raw/penguin-name-release.wav',
  'penguin-call': 'raw/penguin-call-release.wav',
  'penguin-super': 'raw/penguin-super-release.wav',
  'penguin-end': 'raw/penguin-end-release.wav',
  'crab-name': 'raw/crab-name-release.wav',
  'crab-call': 'raw/crab-call-release.wav',
  'crab-super': 'raw/crab-super-release.wav',
  'crab-end': 'raw/crab-end-release.wav',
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
  console.log('---');
  if (over.length) console.warn('需人工复核：' + over.join(', '));
  console.log('共 ' + (Object.keys(SOURCES).length) + ' 条，合计 ' + Math.round(total / 102.4) / 10 + ' KB');
}

main().catch(err => { console.error(err); process.exit(1); });
