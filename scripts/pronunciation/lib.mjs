// 内置英语示范发音升级 · 制作流水线共享逻辑。
// 设计稿：docs/superpowers/specs/2026-12-08-builtin-pronunciation-design.md
// 纯函数，供 CLI 脚本与 tests/pronunciation-tools.test.ts 共用。

// 设计稿 §2：十个样词（确定音色的盲听样本）。
export const SAMPLE_WORDS = [
  'apple',
  'banana',
  'desk',
  'clock',
  'five',
  'brother',
  'chair',
  'evidence',
  'hypothesis',
  'evaluate',
];

// 设计稿 §3.2：锁定的提示词版本。改写指令必须升版本号，并重新过盲听。
export const PROMPT_VERSION = 'v1';
export const TTS_INSTRUCTION =
  '用自然、清楚的美式英语，中性成人音色，以适合学生跟读的速度只读这个词一次。' +
  '保持正常重音和弱读，完整发出词尾。';

export function normalizeKey(word) {
  return String(word === undefined || word === null ? '' : word).trim().toLowerCase();
}

/**
 * 设计稿 §3.1：汇总词条。
 * lists：内置词表（src/data/samples.ts 的 SAMPLE_LISTS）。
 * fileKeys：两个资源目录里的音频文件键（去扩展名）。
 * 返回 entries（每键一条）、conflicts（同键多释义，需教学评审定夺）、
 * uncovered（内置词表未收录，需补释义）、duplicates（重复文件键，必须为空才能发布）。
 */
export function buildManifest(lists, fileKeys) {
  const uses = new Map();
  for (const list of lists) {
    for (const word of list.words || []) {
      const key = normalizeKey(word.en);
      if (!key) continue;
      if (!uses.has(key)) uses.set(key, []);
      uses.get(key).push({ zh: word.zh, listId: list.id });
    }
  }

  const entries = [];
  const conflicts = [];
  const uncovered = [];
  const seen = new Set();
  const duplicates = [];
  for (const raw of fileKeys) {
    const key = normalizeKey(raw);
    if (seen.has(key)) {
      duplicates.push(key);
      continue;
    }
    seen.add(key);
    const wordUses = uses.get(key) || [];
    const zh = [...new Set(wordUses.map((u) => u.zh))];
    const entry = {
      key,
      zh,
      lists: wordUses.map((u) => u.listId),
      sample: SAMPLE_WORDS.indexOf(key) >= 0,
      ambiguous: zh.length > 1,
    };
    entries.push(entry);
    if (zh.length > 1) conflicts.push(entry);
    if (wordUses.length === 0) uncovered.push(entry);
  }
  return { entries, conflicts, uncovered, duplicates };
}

/** 设计稿 §3.2：单词生成输入。消歧词把释义放进指令字段。 */
export function buildPrompt(entry) {
  const key = normalizeKey(entry.key);
  const hint = entry.zh.join('、');
  const instruction =
    entry.zh.length > 1
      ? TTS_INSTRUCTION + '这个词有多个含义，这里按「' + hint + '」的常用读音来读。'
      : TTS_INSTRUCTION;
  return {
    key,
    text: key,
    instruction,
    promptVersion: PROMPT_VERSION,
    ambiguous: entry.ambiguous,
    hint,
  };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled(items, seed) {
  const out = items.slice();
  const rng = mulberry32(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * 设计稿 §2：盲听清单。打乱顺序并隐藏来源（旧版 / 候选音色 A / B），
 * 输出中性文件名 t01.mp3… 与对照的答案表。
 * samples：[{ word, source, file }]，file 为原始音频路径。
 */
export function buildBlindSheet(samples, seed) {
  const order = shuffled(samples, seed);
  const rows = [];
  const key = [];
  for (let i = 0; i < order.length; i++) {
    const alias = 't' + String(i + 1).padStart(2, '0') + '.mp3';
    rows.push({ order: i + 1, file: alias });
    key.push({ file: alias, word: order[i].word, source: order[i].source });
  }
  return { rows, key };
}

/** 简易 CSV（RFC 4180 引号规则），供制作记录等输出使用。 */
export function toCsv(rows) {
  const lines = rows.map((row) =>
    row
      .map((cell) => {
        const text = String(cell === undefined || cell === null ? '' : cell);
        return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
      })
      .join(','),
  );
  return lines.join('\r\n') + '\r\n';
}
