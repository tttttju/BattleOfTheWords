import type { WordEntry } from '../types';

export interface ParseError {
  line: number;
  text: string;
  reason: string;
}

const CJK_RE = /[\u3400-\u4dbf\u4e00-\u9fff]/;
const SEP_CHARS = ',，:：-—=、/';

function isSepChar(ch: string): boolean {
  return SEP_CHARS.indexOf(ch) >= 0 || /\s/.test(ch);
}

function stripTrailSeps(s: string): string {
  let i = s.length;
  while (i > 0 && isSepChar(s.charAt(i - 1))) i -= 1;
  return s.slice(0, i);
}

function stripLeadSeps(s: string): string {
  let i = 0;
  while (i < s.length && isSepChar(s.charAt(i))) i += 1;
  return s.slice(i);
}

function isCjk(ch: string): boolean {
  const c = ch.charCodeAt(0);
  return (c >= 0x4e00 && c <= 0x9fff) || (c >= 0x3400 && c <= 0x4dbf);
}

function isLatin(ch: string): boolean {
  return (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z');
}

function firstNonSpace(s: string): number {
  for (let i = 0; i < s.length; i++) {
    if (!/\s/.test(s.charAt(i))) return i;
  }
  return -1;
}

function firstCjk(s: string): number {
  for (let i = 0; i < s.length; i++) {
    if (isCjk(s.charAt(i))) return i;
  }
  return -1;
}

function firstLatin(s: string): number {
  for (let i = 0; i < s.length; i++) {
    if (isLatin(s.charAt(i))) return i;
  }
  return -1;
}

function cleanEn(raw: string): string {
  return stripTrailSeps(raw).replace(/\s+/g, ' ').trim();
}

function cleanZh(raw: string): string {
  return stripLeadSeps(raw).trim();
}

function splitNoTab(line: string): { en: string; zh: string } {
  const start = firstNonSpace(line);
  if (start < 0) return { en: '', zh: '' };

  if (isCjk(line.charAt(start))) {
    const latin = firstLatin(line);
    if (latin < 0) return { en: '', zh: cleanZh(line) };
    return { en: line.slice(latin), zh: line.slice(0, latin) };
  }

  let cjk = firstCjk(line);
  if (cjk < 0) return { en: line, zh: '' };

  let split = cjk;
  let k = cjk;
  while (k > 0 && isLatin(line.charAt(k - 1))) k--;
  if (k < cjk) {
    const enLeft = line.slice(0, k);
    if (cleanEn(enLeft) !== '') split = k;
  }
  return { en: line.slice(0, split), zh: line.slice(split) };
}

function parseLine(line: string): { en: string; zh: string } {
  const tab = line.indexOf('\t');
  if (tab >= 0) {
    return { en: line.slice(0, tab), zh: line.slice(tab + 1) };
  }
  return splitNoTab(line);
}

export function parseWordText(
  text: string,
): { words: WordEntry[]; errors: ParseError[]; duplicates: string[] } {
  const words: WordEntry[] = [];
  const errors: ParseError[] = [];
  const duplicates: string[] = [];
  const seen = new Set<string>();
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = src.split('\n');

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    if (trimmed === '' || trimmed.charAt(0) === '#') continue;

    const split = parseLine(raw);
    const en = cleanEn(split.en);
    const zh = cleanZh(split.zh);

    if (en === '') {
      errors.push({ line: i + 1, text: raw, reason: '缺英文' });
      continue;
    }
    if (zh === '') {
      errors.push({ line: i + 1, text: raw, reason: '缺中文' });
      continue;
    }
    if (CJK_RE.test(en)) {
      errors.push({ line: i + 1, text: raw, reason: '英文里有中文' });
      continue;
    }

    const key = en.toLowerCase();
    if (seen.has(key)) {
      duplicates.push(en);
      continue;
    }
    seen.add(key);
    words.push({ en, zh });
  }

  return { words, errors, duplicates };
}

export function serializeWords(words: WordEntry[]): string {
  const lines: string[] = [];
  for (let i = 0; i < words.length; i++) {
    lines.push(words[i].en + '\t' + words[i].zh);
  }
  return lines.join('\n');
}

export function validateForBattle(words: WordEntry[]): string | null {
  const ens = new Set<string>();
  const zhs = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    ens.add(words[i].en.toLowerCase());
    zhs.add(words[i].zh);
  }
  if (ens.size < 4 || zhs.size < 4) {
    return '至少要有 4 个不同英文和 4 个不同中文意思，才能出四选一';
  }
  return null;
}

/** 保留全部错词，仅补入能增加英文或释义种类的原局词条。 */
export function buildReviewList(missed: WordEntry[], source: WordEntry[]): WordEntry[] {
  const words = missed.slice();
  const english = new Set(words.map(word => word.en.toLowerCase()));
  const meanings = new Set(words.map(word => word.zh));
  for (const word of source) {
    if (english.size >= 4 && meanings.size >= 4) break;
    const key = word.en.toLowerCase();
    if (english.has(key) || (english.size >= 4 && meanings.has(word.zh))) continue;
    words.push(word);
    english.add(key);
    meanings.add(word.zh);
  }
  return words;
}

/** 文件词单进入编辑器前转为每行一词，保留原行号供预览定位。 */
export function importWordText(text: string, extension: string): string {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const csvRow = /^\s*("(?:[^"]|"")*"|[^",]*?)\s*,\s*("(?:[^"]|"")*"|[^",]*?)\s*$/;
  const unquote = (cell: string) => cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell.trim();
  let first = true;
  return lines.map((line, index) => {
    if (!line.trim() || line.trim().startsWith('#')) return line;
    let row = line;
    if (extension === 'csv') {
      const match = csvRow.exec(line);
      if (!match) throw new Error('第 ' + (index + 1) + ' 行格式不对：每行需要「英文, 中文」两列（内容里不要多打英文逗号）');
      row = unquote(match[1]) + '\t' + unquote(match[2]);
    }
    if (first) {
      first = false;
      if (/^\s*(en|english|word|英文|单词)\s*\t\s*(zh|chinese|meaning|中文|释义)\s*$/i.test(row)) return '';
    }
    return row;
  }).join('\n');
}

/** 同一英文只保留先选词表中的第一条释义；有词表 id 时给词条带上来源。 */
export function mergeWordLists(
  lists: ReadonlyArray<{ id?: string; words: WordEntry[] }>,
): WordEntry[] {
  const seen = new Set<string>();
  const merged: WordEntry[] = [];
  for (const list of lists) {
    for (const word of list.words) {
      const en = word.en.trim().replace(/\s+/g, ' ');
      const key = en.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({
        en,
        zh: word.zh.trim(),
        ...(word.src ? { src: word.src } : list.id ? { src: list.id } : {}),
      });
    }
  }
  return merged;
}
