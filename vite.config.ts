import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const MODELS_DIR = resolve(__dirname, 'src/assets/models');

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

// 托管版（--mode hosted）：GLB 按内容哈希单独输出到 models/，HTML 只写一份地址清单；
// 同时挂上 manifest 与主屏幕图标，供 iPad「添加到主屏幕」与 Service Worker 使用。
function glbModelsHosted(): Plugin {
  const files = glbList().map((m) => ({ id: m.id, buf: m.buf, fileName: `models/${m.id}-${m.hash}.glb` }));
  const urls: Record<string, string> = {};
  for (const f of files) urls[f.id] = './' + f.fileName;
  return {
    name: 'wa-glb-models-hosted',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const tags = [
          '<meta name="theme-color" content="#0e1430" />',
          '<meta name="mobile-web-app-capable" content="yes" />',
          '<meta name="apple-mobile-web-app-capable" content="yes" />',
          '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />',
          '<link rel="apple-touch-icon" href="./icons/icon-180.png" />',
          '<link rel="manifest" href="./manifest.webmanifest" />',
          files.length ? `<script type="application/json" id="wa-model-urls">${JSON.stringify(urls)}</script>` : '',
        ].join('\n');
        return html.replace('</head>', tags + '\n</head>');
      },
    },
    generateBundle() {
      for (const f of files) this.emitFile({ type: 'asset', fileName: f.fileName, source: f.buf });
    },
  };
}

// 默认产物是一个自包含的单文件 HTML（脚本、样式、图片全内嵌），
// 双击本地文件即可离线运行，也可以直接放到任意静态网站上。
// --mode lite 构建精简版：不内嵌 mp3 发音，改用设备本机语音。
// --mode hosted 构建托管版（dist-hosted/）：分文件输出 + manifest + Service Worker，用于 HTTPS 托管（iPad）。
export default defineConfig(({ mode }) => {
  const lite = mode === 'lite';
  const hosted = mode === 'hosted';
  return {
    base: './',
    plugins: hosted ? [glbModelsHosted()] : [glbModels(), viteSingleFile()],
    resolve: lite
      ? {
          alias: [
            {
              find: /^\.\/word-clips$/,
              replacement: resolve(__dirname, 'src/audio/word-clips.lite.ts'),
            },
            {
              find: /^\.\.\/\.\.\/audio\/word-clips$/,
              replacement: resolve(__dirname, 'src/audio/word-clips.lite.ts'),
            },
            {
              find: /^\.\/audio\/word-clips$/,
              replacement: resolve(__dirname, 'src/audio/word-clips.lite.ts'),
            },
            {
              find: /^\.\/bgm-clips$/,
              replacement: resolve(__dirname, 'src/audio/bgm-clips.lite.ts'),
            },
            {
              find: /^\.\.\/audio\/bgm-clips$/,
              replacement: resolve(__dirname, 'src/audio/bgm-clips.lite.ts'),
            },
            {
              find: /^\.\/audio\/bgm-clips$/,
              replacement: resolve(__dirname, 'src/audio/bgm-clips.lite.ts'),
            },
            {
              find: /^\.\/char-voice$/,
              replacement: resolve(__dirname, 'src/audio/char-voice.lite.ts'),
            },
            {
              find: /^\.\.\/\.\.\/audio\/char-voice$/,
              replacement: resolve(__dirname, 'src/audio/char-voice.lite.ts'),
            },
            {
              find: /^\.\/audio\/char-voice$/,
              replacement: resolve(__dirname, 'src/audio/char-voice.lite.ts'),
            },
          ],
        }
      : undefined,
    build: {
      target: 'es2017',
      cssTarget: 'chrome61',
      assetsInlineLimit: hosted ? 8192 : 100000000,
      cssCodeSplit: false,
      outDir: hosted ? 'dist-hosted' : lite ? 'dist-lite' : 'dist',
      emptyOutDir: true,
    },
    server: { port: 5188, strictPort: true },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  } as any;
});
