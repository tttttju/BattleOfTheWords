import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// 产物是一个自包含的单文件 HTML（脚本、样式、图片全内嵌），
// 双击本地文件即可离线运行，也可以直接放到任意静态网站上。
// --mode lite 构建精简版：不内嵌 mp3 发音，改用设备本机语音。
export default defineConfig(({ mode }) => {
  const lite = mode === 'lite';
  return {
    base: './',
    plugins: [viteSingleFile()],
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
          ],
        }
      : undefined,
    build: {
      target: 'es2017',
      cssTarget: 'chrome61',
      assetsInlineLimit: 100000000,
      cssCodeSplit: false,
      outDir: lite ? 'dist-lite' : 'dist',
      emptyOutDir: true,
    },
    server: { port: 5188, strictPort: true },
    test: {
      include: ['tests/**/*.test.ts'],
      environment: 'node',
    },
  } as any;
});
