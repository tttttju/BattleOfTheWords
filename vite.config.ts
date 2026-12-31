import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Alias, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { resolveEdition } from './config/editions.mjs';

const MODELS_DIR = resolve(__dirname, 'src/assets/models');

function resolveBuildHash(): string {
  try {
    const out = execSync('git rev-parse --short HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString('utf8')
      .trim();
    return out || 'dev';
  } catch {
    return 'dev';
  }
}

// 3D 模型以 base64 写进单文件 HTML 的 <script type="text/plain" data-model="...">，
// 运行时按需解码成 ArrayBuffer 交给 GLTFLoader；磁盘上仍是普通 .glb。
function glbModels(): Plugin {
  return {
    name: 'wa-glb-models',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        if (!existsSync(MODELS_DIR)) return html;
        const blocks = readdirSync(MODELS_DIR)
          .filter((name) => name.endsWith('.glb'))
          .sort()
          .map((name) => {
            const id = name.slice(0, -4);
            const data = readFileSync(resolve(MODELS_DIR, name)).toString('base64');
            return `<script type="text/plain" data-model="${id}">${data}</script>`;
          })
          .join('\n');
        if (!blocks) return html;
        return html.replace('</body>', blocks + '\n</body>');
      },
    },
  };
}

function glbList(): { id: string; buf: Uint8Array; hash: string }[] {
  if (!existsSync(MODELS_DIR)) return [];
  return readdirSync(MODELS_DIR)
    .filter((name) => name.endsWith('.glb'))
    .sort()
    .map((name) => {
      const buf = readFileSync(resolve(MODELS_DIR, name));
      const hash = createHash('sha256').update(buf).digest('hex').slice(0, 8);
      return { id: name.slice(0, -4), buf, hash };
    });
}

// 托管版（--mode hosted）：挂上 manifest、主屏幕图标与社媒分享封面；开启 3D 时按内容哈希输出 GLB。
function hostedAssets(include3d: boolean): Plugin {
  const files = include3d
    ? glbList().map((m) => ({ id: m.id, buf: m.buf, fileName: `models/${m.id}-${m.hash}.glb` }))
    : [];
  const urls: Record<string, string> = {};
  for (const f of files) urls[f.id] = './' + f.fileName;
  return {
    name: 'wa-hosted-assets',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const tags = [
          '<meta name="theme-color" content="#0e1430" />',
          '<meta name="mobile-web-app-capable" content="yes" />',
          '<meta name="apple-mobile-web-app-capable" content="yes" />',
          '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
          '<meta property="og:image" content="./icons/share-cover.jpg" />',
          '<link rel="apple-touch-icon" href="./icons/icon-180.png" />',
          '<link rel="manifest" href="./manifest.webmanifest" />',
          files.length ? `<script type="application/json" id="wa-model-urls">${JSON.stringify(urls)}</script>` : '',
        ]
          .filter(Boolean)
          .join('\n');
        return html.replace('</head>', tags + '\n</head>');
      },
    },
    // 首次加载时入口资源请求早于 SW 注册。把构建后的哈希文件名直接写入安装清单。
    writeBundle({ dir }, bundle) {
      if (!dir) throw new Error('托管版缺少输出目录');
      const assets = Object.keys(bundle).filter(name => /\.(js|css)$/.test(name)).sort();
      if (!assets.some(name => name.endsWith('.js')) || !assets.some(name => name.endsWith('.css'))) {
        throw new Error('托管版离线清单缺少脚本或样式');
      }
      const worker = readFileSync(resolve(__dirname, 'public/sw.js'), 'utf8');
      const revision = createHash('sha256')
        .update(readFileSync(resolve(dir, 'index.html')))
        .update(readFileSync(resolve(dir, 'manifest.webmanifest')))
        .update(worker).update(JSON.stringify(assets)).digest('hex').slice(0, 16);
      writeFileSync(resolve(dir, 'sw.js'),
        `const REVISION = '${revision}';\nconst ASSETS = ${JSON.stringify(assets)};\n` + worker);
    },
    generateBundle() {
      for (const f of files) this.emitFile({ type: 'asset', fileName: f.fileName, source: f.buf });
    },
  };
}

// 品牌元数据与 HTML 注释暗水印（从 config/brand.json 读取，WATERMARK=off 可关闭）。
function brandWatermark(opts: { enabled: boolean; target: string; edition: string }): Plugin {
  const brand = JSON.parse(readFileSync(resolve(__dirname, 'config/brand.json'), 'utf8')) as {
    projectName: string;
    projectNameEn: string;
    author: string;
    authorUrl: string;
  };
  const pkg = JSON.parse(readFileSync(resolve(__dirname, 'package.json'), 'utf8')) as { version?: string };
  const version = pkg.version || '0.1.0';
  const authorMeta = `<meta name="author" content="${brand.author} (${brand.authorUrl})" />`;
  const banner = [
    '<!--',
    `  ${brand.projectName} · ${brand.projectNameEn}`,
    `  Author: ${brand.authorUrl}`,
    `  Build: ${opts.target} / ${opts.edition} (v${version})`,
    '-->',
  ].join('\n');
  return {
    name: 'wa-brand-watermark',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        if (!opts.enabled) {
          return html.replace(/^[ \t]*<meta\s+name="author"[^>]*>\r?\n?/im, '');
        }
        let out = /<meta\s+name="author"/i.test(html)
          ? html.replace(/<meta\s+name="author"[^>]*>/i, authorMeta)
          : html.replace('</head>', `    ${authorMeta}\n  </head>`);
        if (out.indexOf(banner) === -1) {
          out = /^<!doctype html>/i.test(out)
            ? out.replace(/^<!doctype html>/i, (m) => m + '\n' + banner)
            : banner + '\n' + out;
        }
        return out;
      },
    },
  };
}

// 默认产物是一个自包含的单文件 HTML（脚本、样式、图片全内嵌），
// 双击本地文件即可离线运行，也可以直接放到任意静态网站上。
// --mode lite 构建精简版：不内嵌 mp3 发音、配乐与角色语音，改用设备本机语音。
// --mode hosted 构建托管版（dist-hosted/）：分文件输出 + manifest + Service Worker，用于 HTTPS 托管（iPad / 社媒在线试玩）。
// EDITION=core|social|family|classroom|full 控制编译期功能开关与资产裁剪。
export default defineConfig(({ mode }) => {
  const lite = mode === 'lite';
  const hosted = mode === 'hosted';
  const { id: edition, flags } = resolveEdition(process.env.EDITION);

  const aliases: Alias[] = [];
  if (lite) {
    aliases.push(
      { find: /^\.\/word-clips$/, replacement: resolve(__dirname, 'src/audio/word-clips.lite.ts') },
      { find: /^\.\.\/\.\.\/audio\/word-clips$/, replacement: resolve(__dirname, 'src/audio/word-clips.lite.ts') },
      { find: /^\.\/audio\/word-clips$/, replacement: resolve(__dirname, 'src/audio/word-clips.lite.ts') },
      { find: /^\.\/bgm-clips$/, replacement: resolve(__dirname, 'src/audio/bgm-clips.lite.ts') },
      { find: /^\.\.\/audio\/bgm-clips$/, replacement: resolve(__dirname, 'src/audio/bgm-clips.lite.ts') },
      { find: /^\.\/audio\/bgm-clips$/, replacement: resolve(__dirname, 'src/audio/bgm-clips.lite.ts') },
      { find: /^\.\/char-voice$/, replacement: resolve(__dirname, 'src/audio/char-voice.lite.ts') },
      { find: /^\.\.\/\.\.\/audio\/char-voice$/, replacement: resolve(__dirname, 'src/audio/char-voice.lite.ts') },
      { find: /^\.\/audio\/char-voice$/, replacement: resolve(__dirname, 'src/audio/char-voice.lite.ts') },
    );
  }
  if (!flags.coloring) {
    aliases.push(
      { find: /^\.\.\/\.\.\/data\/color-art$/, replacement: resolve(__dirname, 'src/data/color-art.stub.ts') },
      { find: /^\.\/color-art$/, replacement: resolve(__dirname, 'src/data/color-art.stub.ts') },
    );
  }
  if (!flags.camp) {
    aliases.push(
      { find: /^\.\.\/\.\.\/audio\/camp-clips$/, replacement: resolve(__dirname, 'src/audio/camp-clips.stub.ts') },
      { find: /^\.\/camp-clips$/, replacement: resolve(__dirname, 'src/audio/camp-clips.stub.ts') },
    );
  }
  if (!flags.stage3d) {
    aliases.push(
      { find: /^\.\/webgl-stage$/, replacement: resolve(__dirname, 'src/ui/battle/stage/webgl-stage.stub.ts') },
      { find: /^\.\/model-source$/, replacement: resolve(__dirname, 'src/ui/battle/stage/model-source.stub.ts') },
    );
  }
  if (!flags.rosterExtra) {
    aliases.push(
      { find: /^(?:\.\/|\.\.\/\.\.\/)poets\/art$/, replacement: resolve(__dirname, 'src/poets/art.stub.ts') },
      { find: /^\.\/data\/char-art-extra$/, replacement: resolve(__dirname, 'src/data/char-art-extra.stub.ts') },
      { find: /^\.\.\/data\/char-art-extra$/, replacement: resolve(__dirname, 'src/data/char-art-extra.stub.ts') },
    );
  }
  if (!flags.expedition && !flags.rosterExtra) {
    aliases.push(
      { find: /^\.\.\/common\/legend$/, replacement: resolve(__dirname, 'src/ui/common/legend.stub.ts') },
      { find: /^\.\/legend$/, replacement: resolve(__dirname, 'src/ui/common/legend.stub.ts') },
    );
  }

  const defaultOutDir = hosted ? 'dist-hosted' : lite ? 'dist-lite' : 'dist';
  const outDir = process.env.OUT_DIR || (edition === 'full' ? defaultOutDir : `dist-${edition}`);
  const watermark = !/^(0|false|off|no)$/i.test((process.env.WATERMARK || '').trim());
  const buildTarget = hosted ? 'hosted' : lite ? 'lite' : 'singlefile';

  const basePlugins: Plugin[] = hosted
    ? [hostedAssets(flags.stage3d)]
    : flags.stage3d
      ? [glbModels(), viteSingleFile()]
      : [viteSingleFile()];
  const plugins: Plugin[] = [...basePlugins, brandWatermark({ enabled: watermark, target: buildTarget, edition })];

  return {
    base: './',
    define: {
      __EDITION__: JSON.stringify(edition),
      __BUILD_HASH__: JSON.stringify(resolveBuildHash()),
      __FEAT_COOP__: JSON.stringify(flags.coop),
      __FEAT_ADV_RULES__: JSON.stringify(flags.advRules),
      __FEAT_EXPEDITION__: JSON.stringify(flags.expedition),
      __FEAT_ROSTER_EXTRA__: JSON.stringify(flags.rosterExtra),
      __FEAT_COLLECTION__: JSON.stringify(flags.collection),
      __FEAT_COLORING__: JSON.stringify(flags.coloring),
      __FEAT_CAMP__: JSON.stringify(flags.camp),
      __FEAT_3D__: JSON.stringify(flags.stage3d),
      __FEAT_TEACHER__: JSON.stringify(flags.teacherTools),
      __WATERMARK__: JSON.stringify(watermark),
    },
    plugins,
    resolve: aliases.length ? { alias: aliases } : undefined,
    build: {
      target: 'es2017',
      cssTarget: 'chrome61',
      // 托管版不内联音频（1,156 条 MP3 均 ≤8KB，按需加载可将首屏 JS 从 ~4.4MB gzip 降至 ~0.5MB）。
      assetsInlineLimit: hosted
        ? (filePath: string) => (/\.(mp3|m4a|ogg|wav)$/i.test(filePath) ? false : undefined)
        : 100000000,
      cssCodeSplit: false,
      outDir,
      emptyOutDir: true,
    },
    server: { port: 5188, strictPort: true },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  } as any;
});
