import type { WordEntry } from '../core/types';

// 后续补齐词卡插图时，只需把透明底 WebP 放入 src/assets/word-pics/<word>.webp，
// 构建会自动识别并接入「看图选英文」，无需改动任何代码。
const rawPics = import.meta.glob<string>('../assets/word-pics/*.webp', { eager: true, import: 'default' });

const picMap: Record<string, string> = {};
for (const path of Object.keys(rawPics)) {
  const match = path.match(/\/([^/]+)\.webp$/);
  if (match) {
    picMap[match[1].toLowerCase()] = rawPics[path];
  }
}

/** 将英文词/短语规范化为插图文件名键（小写、空格转短横线） */
export function wordPicKey(en: string): string {
  return en
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** 查询某个英文单词的词卡插图 URL（无配图时返回 undefined） */
export function wordPic(en: string): string | undefined {
  const key = wordPicKey(en);
  return key ? picMap[key] : undefined;
}

export function hasWordPic(en: string): boolean {
  return Boolean(wordPic(en));
}

/** 从词表中筛选出已有配图的词条（按英文小写去重） */
export function filterWordsWithPics(words: readonly WordEntry[]): WordEntry[] {
  const seen = new Set<string>();
  const out: WordEntry[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!hasWordPic(w.en)) continue;
    const key = w.en.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(w);
  }
  return out;
}

/** 统计词表中已配图词条数量 */
export function countWordPics(words: readonly WordEntry[]): number {
  return filterWordsWithPics(words).length;
}
