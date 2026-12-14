// 统计单文件构建体积及内联资源占比，并更新 pronunciation-work/html-size.json
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const TARGETS = ['dist/index.html', 'dist/单词擂台.html', 'docs/index.html'];

function analyzeHtml(html) {
  const buckets = {
    audioMp3: 0,
    imageWebp: 0,
    imagePng: 0,
    imageSvg: 0,
    otherDataUri: 0,
  };
  const re = /data:([a-zA-Z0-9.+/-]+);base64,([A-Za-z0-9+/=]+)/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    const mime = match[1].toLowerCase();
    const len = match[0].length;
    if (mime === 'audio/mpeg' || mime === 'audio/mp3') buckets.audioMp3 += len;
    else if (mime === 'image/webp') buckets.imageWebp += len;
    else if (mime === 'image/png') buckets.imagePng += len;
    else if (mime === 'image/svg+xml') buckets.imageSvg += len;
    else buckets.otherDataUri += len;
  }
  const totalBytes = Buffer.byteLength(html, 'utf8');
  const dataTotal =
    buckets.audioMp3 +
    buckets.imageWebp +
    buckets.imagePng +
    buckets.imageSvg +
    buckets.otherDataUri;
  return {
    totalBytes,
    audioMp3Bytes: buckets.audioMp3,
    imageWebpBytes: buckets.imageWebp,
    imagePngBytes: buckets.imagePng,
    imageSvgBytes: buckets.imageSvg,
    otherDataUriBytes: buckets.otherDataUri,
    codeAndMarkupBytes: Math.max(0, totalBytes - dataTotal),
  };
}

const files = {};
for (const rel of TARGETS) {
  if (existsSync(rel)) files[rel] = statSync(rel).size;
}

const mainPath = 'dist/index.html';
if (!existsSync(mainPath)) {
  console.error('dist/index.html 不存在，请先运行 npm run build');
  process.exit(1);
}

const breakdown = analyzeHtml(readFileSync(mainPath, 'utf8'));
const report = {
  recordedAt: new Date().toISOString(),
  files,
  breakdown,
};

const outPath = join('pronunciation-work', 'html-size.json');
writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

const mb = (n) => (n / (1024 * 1024)).toFixed(2) + ' MB';
console.log(`已写入 ${outPath}`);
console.log(`总大小: ${mb(breakdown.totalBytes)} (${breakdown.totalBytes} B)`);
console.log(
  `  音频(base64): ${mb(breakdown.audioMp3Bytes)} | WebP(base64): ${mb(breakdown.imageWebpBytes)} | 代码与标记: ${mb(breakdown.codeAndMarkupBytes)}`,
);
