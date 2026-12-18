// N09：三构建资源预算检查（full / lite / hosted）
// 用法：npm run budget:check [--out _reports/budget-report.json]
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));

const MB = 1024 * 1024;
const KB = 1024;

export const DEFAULT_BUDGETS = {
  fullMaxBytes: 35 * MB,
  liteMaxBytes: 26 * MB,
  hostedHtmlMaxBytes: 8 * KB,
  hostedFirstScreenGzipMaxBytes: 6 * MB,
  hostedMaxSingleGlbBytes: 1.5 * MB,
};

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

export function collectBuildMetrics(rootDir = REPO_ROOT) {
  const fullPath = resolve(rootDir, 'dist', '单词擂台.html');
  const litePath = resolve(rootDir, 'dist', '单词擂台-精简版.html');
  const hostedDir = resolve(rootDir, 'dist-hosted');
  const hostedIndex = resolve(hostedDir, 'index.html');

  const fullExists = existsSync(fullPath);
  const liteExists = existsSync(litePath);
  const hostedExists = existsSync(hostedIndex);

  const fullBytes = fullExists ? statSync(fullPath).size : 0;
  const fullGzipBytes = fullExists ? gzipSync(readFileSync(fullPath)).length : 0;

  const liteBytes = liteExists ? statSync(litePath).size : 0;
  const liteGzipBytes = liteExists ? gzipSync(readFileSync(litePath)).length : 0;

  let hostedHtmlBytes = 0;
  let hostedEntryJsBytes = 0;
  let hostedEntryJsGzipBytes = 0;
  let hostedEntryCssBytes = 0;
  let hostedEntryCssGzipBytes = 0;
  let hostedMaxGlbBytes = 0;
  let hostedGlbCount = 0;
  let hostedTotalBytes = 0;
  let hostedAssetCount = 0;

  if (hostedExists) {
    const htmlBuf = readFileSync(hostedIndex);
    hostedHtmlBytes = htmlBuf.length;
    const files = walkFiles(hostedDir);
    hostedAssetCount = files.length;
    for (const f of files) {
      const sz = statSync(f).size;
      hostedTotalBytes += sz;
      if (f.endsWith('.js') && f.includes(join('assets', 'index-'))) {
        hostedEntryJsBytes += sz;
        hostedEntryJsGzipBytes += gzipSync(readFileSync(f)).length;
      } else if (f.endsWith('.css') && f.includes(join('assets', 'style-'))) {
        hostedEntryCssBytes += sz;
        hostedEntryCssGzipBytes += gzipSync(readFileSync(f)).length;
      } else if (f.endsWith('.glb')) {
        hostedGlbCount += 1;
        if (sz > hostedMaxGlbBytes) hostedMaxGlbBytes = sz;
      }
    }
  }

  return {
    full: { exists: fullExists, bytes: fullBytes, gzipBytes: fullGzipBytes },
    lite: { exists: liteExists, bytes: liteBytes, gzipBytes: liteGzipBytes },
    hosted: {
      exists: hostedExists,
      htmlBytes: hostedHtmlBytes,
      entryJsBytes: hostedEntryJsBytes,
      entryJsGzipBytes: hostedEntryJsGzipBytes,
      entryCssBytes: hostedEntryCssBytes,
      entryCssGzipBytes: hostedEntryCssGzipBytes,
      firstScreenGzipBytes: hostedHtmlBytes + hostedEntryJsGzipBytes + hostedEntryCssGzipBytes,
      glbCount: hostedGlbCount,
      maxGlbBytes: hostedMaxGlbBytes,
      assetCount: hostedAssetCount,
      totalBytes: hostedTotalBytes,
    },
  };
}

export function evaluateBudget(metrics, limits = DEFAULT_BUDGETS) {
  const violations = [];
  if (!metrics.full.exists) violations.push('缺少完整版产物 dist/单词擂台.html');
  else if (metrics.full.bytes > limits.fullMaxBytes) {
    violations.push(`完整版体积 ${(metrics.full.bytes / MB).toFixed(2)}MB 超过预算 ${(limits.fullMaxBytes / MB).toFixed(1)}MB`);
  }

  if (!metrics.lite.exists) violations.push('缺少精简版产物 dist/单词擂台-精简版.html');
  else {
    if (metrics.lite.bytes > limits.liteMaxBytes) {
      violations.push(`精简版体积 ${(metrics.lite.bytes / MB).toFixed(2)}MB 超过预算 ${(limits.liteMaxBytes / MB).toFixed(1)}MB`);
    }
    if (metrics.full.exists && metrics.lite.bytes >= metrics.full.bytes) {
      violations.push(`精简版体积 (${metrics.lite.bytes}) 未小于完整版 (${metrics.full.bytes})`);
    }
  }

  if (!metrics.hosted.exists) violations.push('缺少托管版产物 dist-hosted/index.html');
  else {
    if (metrics.hosted.htmlBytes > limits.hostedHtmlMaxBytes) {
      violations.push(`托管版 index.html ${(metrics.hosted.htmlBytes / KB).toFixed(1)}KB 超过预算 ${(limits.hostedHtmlMaxBytes / KB).toFixed(1)}KB`);
    }
    if (metrics.hosted.firstScreenGzipBytes > limits.hostedFirstScreenGzipMaxBytes) {
      violations.push(
        `托管版首屏 gzip 传输 ${(metrics.hosted.firstScreenGzipBytes / MB).toFixed(2)}MB 超过预算 ${(limits.hostedFirstScreenGzipMaxBytes / MB).toFixed(1)}MB`,
      );
    }
    if (metrics.hosted.maxGlbBytes > limits.hostedMaxSingleGlbBytes) {
      violations.push(
        `托管版单个 GLB 模型 ${(metrics.hosted.maxGlbBytes / MB).toFixed(2)}MB 超过预算 ${(limits.hostedMaxSingleGlbBytes / MB).toFixed(1)}MB`,
      );
    }
  }

  return { passed: violations.length === 0, violations };
}

function fmtMb(bytes) {
  return (bytes / MB).toFixed(2) + ' MB';
}

function main() {
  const args = process.argv.slice(2);
  let outPath = resolve(REPO_ROOT, '_reports', 'budget-report.json');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1]) outPath = resolve(args[++i]);
  }
  const metrics = collectBuildMetrics(REPO_ROOT);
  const result = evaluateBudget(metrics, DEFAULT_BUDGETS);
  const report = {
    checkedAt: new Date().toISOString(),
    passed: result.passed,
    violations: result.violations,
    limits: DEFAULT_BUDGETS,
    metrics,
  };
  mkdirSync(resolve(outPath, '..'), { recursive: true });
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

  console.log('三构建资源预算报告：');
  console.log(`  full   : ${fmtMb(metrics.full.bytes)} (gzip ${fmtMb(metrics.full.gzipBytes)})`);
  console.log(`  lite   : ${fmtMb(metrics.lite.bytes)} (gzip ${fmtMb(metrics.lite.gzipBytes)})`);
  console.log(
    `  hosted : 首屏 gzip ${fmtMb(metrics.hosted.firstScreenGzipBytes)} | 最大 GLB ${fmtMb(metrics.hosted.maxGlbBytes)} (${metrics.hosted.glbCount} 个) | 资源总计 ${metrics.hosted.assetCount} 文件 ${fmtMb(metrics.hosted.totalBytes)}`,
  );
  console.log(`报告已写入：${outPath}`);
  if (!result.passed) {
    console.error('资源预算门禁未通过：\n' + result.violations.map((v) => '  - ' + v).join('\n'));
    process.exit(1);
  }
  console.log('三构建资源预算全部达标！');
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main();
}
