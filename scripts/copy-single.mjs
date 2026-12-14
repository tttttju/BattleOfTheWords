// 构建后把单文件产物复制到分发位置：
// - 完整版：dist/index.html → dist/单词擂台.html、docs/index.html
// - 精简版（--lite）：dist-lite/index.html → dist/单词擂台-精简版.html（不覆盖 docs/index.html）
import { copyFileSync, existsSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const lite = process.argv.includes('--lite');
const src = join(lite ? 'dist-lite' : 'dist', 'index.html');
if (!existsSync(src)) {
  console.error(`${src} 不存在，构建失败？`);
  process.exit(1);
}

mkdirSync('dist', { recursive: true });
if (lite) {
  const dst = join('dist', '单词擂台-精简版.html');
  copyFileSync(src, dst);
  console.log(`已生成 ${dst}（${(statSync(dst).size / 1024).toFixed(0)} KB）`);
} else {
  mkdirSync('docs', { recursive: true });
  for (const dst of [join('dist', '单词擂台.html'), join('docs', 'index.html')]) {
    copyFileSync(src, dst);
    console.log(`已生成 ${dst}（${(statSync(dst).size / 1024).toFixed(0)} KB）`);
  }
}
