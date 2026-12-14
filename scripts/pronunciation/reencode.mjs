// 将 src/assets/voice 下全部 mp3 统一重编码为 32kbps / 22.05kHz 单声道并去除元数据
import { spawn } from 'node:child_process';
import { readdirSync, renameSync, statSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const VOICE_DIR = join('src', 'assets', 'voice');
const CONCURRENCY = 8;

function collectMp3(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectMp3(full));
    else if (entry.isFile() && entry.name.endsWith('.mp3')) out.push(full);
  }
  return out.sort();
}

function transcodeOne(file) {
  return new Promise((resolve, reject) => {
    const tmp = file + '.tmp.mp3';
    const before = statSync(file).size;
    const args = [
      '-y',
      '-v',
      'error',
      '-i',
      file,
      '-ac',
      '1',
      '-ar',
      '22050',
      '-b:a',
      '32k',
      '-map_metadata',
      '-1',
      tmp,
    ];
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    p.stderr.on('data', (chunk) => {
      err += chunk.toString();
    });
    p.on('close', (code) => {
      if (code !== 0) {
        try {
          unlinkSync(tmp);
        } catch {
          // ignore
        }
        reject(new Error(`ffmpeg 失败 (${file}): ${err.trim()}`));
        return;
      }
      const after = statSync(tmp).size;
      if (after <= 0) {
        unlinkSync(tmp);
        reject(new Error(`输出为空: ${file}`));
        return;
      }
      renameSync(tmp, file);
      resolve({ file, before, after });
    });
  });
}

async function main() {
  const files = collectMp3(VOICE_DIR);
  if (!files.length) {
    console.error('未找到 mp3 文件');
    process.exit(1);
  }
  let idx = 0;
  let totalBefore = 0;
  let totalAfter = 0;
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (idx < files.length) {
      const cur = files[idx++];
      const res = await transcodeOne(cur);
      totalBefore += res.before;
      totalAfter += res.after;
    }
  });
  await Promise.all(workers);
  const ratio = ((totalAfter / totalBefore) * 100).toFixed(1);
  console.log(
    `重编码完成：${files.length} 个文件，${(totalBefore / 1048576).toFixed(2)} MB → ${(totalAfter / 1048576).toFixed(2)} MB（${ratio}%）`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
