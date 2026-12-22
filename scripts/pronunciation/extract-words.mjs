#!/usr/bin/env node
// 制作流水线第一步（设计稿 §2/§3.1/§3.2/§3.5）：
// 从发音资源目录提取词键，对照内置词表合并中文释义，
// 生成：manifest.json、prompts.json、conflicts.csv、production-record.csv、
// paths-baseline.json（升级前相对路径清单，供 verify-release 校验）、sample-plan.md。
//
// 用法：node scripts/pronunciation/extract-words.mjs [--out production/pronunciation]
// 只读仓库资源，不联网；制作机密钥通过环境变量传给供应商工具，不在本脚本里出现。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { PROMPT_VERSION, buildManifest, buildPrompt, normalizeKey, toCsv } from './lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');

const AUDIO_DIRS = [
  { id: 'primary', rel: 'src/assets/voice/primary' },
  { id: 'inquiry', rel: 'src/assets/voice/inquiry' },
  { id: 'builtin', rel: 'src/assets/voice/builtin' },
];

// 设计稿 §2：样词在教室音箱上的听辨重点。
const SAMPLE_FOCUS = {
  apple: '非重读音节是否自然，有没有为了“慢”而逐音节拆读',
  banana: '非重读音节是否自然，有没有为了“慢”而逐音节拆读',
  desk: '尾部辅音是否清楚，是否加了额外元音',
  clock: '尾部辅音是否清楚，是否加了额外元音',
  five: '尾部辅音是否清楚，是否加了额外元音',
  brother: '辅音和元音是否清楚，音色是否适合跟读',
  chair: '辅音和元音是否清楚，音色是否适合跟读',
  evidence: '多音节重音是否正确，长词是否保持自然节奏',
  hypothesis: '多音节重音是否正确，长词是否保持自然节奏',
  evaluate: '多音节重音是否正确，长词是否保持自然节奏',
};

function argValue(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : fallback;
}

async function loadSampleLists() {
  const vite = await createServer({
    root: repoRoot,
    configFile: false,
    server: { middlewareMode: true, ws: false },
  });
  try {
    const { SAMPLE_LISTS } = await vite.ssrLoadModule('/src/data/samples.ts');
    const { ENGLISH_STUDY_GRADES } = await vite.ssrLoadModule('/src/data/english-grades.ts');
    const { CAMBRIDGE_LEVELS, cambridgeTopicToWordList } = await vite.ssrLoadModule('/src/data/cambridge.ts');
    const sampleKeys = new Set(SAMPLE_LISTS.flatMap(list => list.words.map(word => normalizeKey(word.en))));
    const gradeTopics = ENGLISH_STUDY_GRADES.flatMap(grade => grade.terms.flatMap(term => term.topics));
    const gradeLists = gradeTopics.map(({ list }) => ({
      ...list,
      words: list.words.filter(word => !sampleKeys.has(normalizeKey(word.en))),
    }));
    const gradeKeys = new Set(gradeLists.flatMap(list => list.words.map(word => normalizeKey(word.en))));
    const cambridgeLists = CAMBRIDGE_LEVELS.flatMap(level => level.topics.map(topic => {
      const list = cambridgeTopicToWordList(level, topic, false);
      return {
        ...list,
        words: list.words.filter(word => {
          const key = normalizeKey(word.en);
          return !sampleKeys.has(key) && !gradeKeys.has(key);
        }),
      };
    }));
    return [...SAMPLE_LISTS, ...gradeLists, ...cambridgeLists];
  } finally {
    await vite.close();
  }
}

function scanDir(dir) {
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith('.mp3'))
    .sort()
    .map((name) => name.slice(0, -4));
}

const outDir = path.resolve(repoRoot, argValue('--out', 'production/pronunciation'));
fs.mkdirSync(outDir, { recursive: true });

const sampleLists = await loadSampleLists();

const keys = [];
const counts = {};
const fileOf = new Map(); // key -> 相对路径（相对仓库根）
for (const dirInfo of AUDIO_DIRS) {
  const stems = scanDir(path.join(repoRoot, dirInfo.rel));
  counts[dirInfo.id] = stems.length;
  for (const stem of stems) {
    keys.push(stem);
    fileOf.set(stem, dirInfo.rel + '/' + stem + '.mp3');
  }
}

const manifest = buildManifest(sampleLists, keys);
if (manifest.duplicates.length > 0) {
  console.error('发现重复文件键（现有播放器每键只映射一个音频）：' + manifest.duplicates.join(', '));
  process.exit(1);
}

const generatedAt = new Date().toISOString();
const stats = {
  entries: manifest.entries.length,
  primaryKeys: counts.primary,
  inquiryKeys: counts.inquiry,
  builtinKeys: counts.builtin,
  sampleWords: manifest.entries.filter((entry) => entry.sample).length,
  conflicts: manifest.conflicts.length,
  uncovered: manifest.uncovered.length,
};

// 1) manifest.json：制作全量依据。
fs.writeFileSync(
  path.join(outDir, 'manifest.json'),
  JSON.stringify({ generatedAt, promptVersion: PROMPT_VERSION, stats, ...manifest }, null, 2) + '\n',
  'utf8',
);

// 2) prompts.json：逐词生成输入（§3.2 只传目标词；消歧放指令字段）。
fs.writeFileSync(
  path.join(outDir, 'prompts.json'),
  JSON.stringify(
    manifest.entries.map((entry) => Object.assign(buildPrompt(entry), { file: fileOf.get(entry.key) })),
    null,
    2,
  ) + '\n',
  'utf8',
);

// 3) conflicts.csv：同键多释义，单独登记，由教学评审确定本期词义（§3.1）。
fs.writeFileSync(
  path.join(outDir, 'conflicts.csv'),
  toCsv([
    ['词键', '候选释义', '出现词表', '音频文件', '本期词义（评审填写）'],
    ...manifest.conflicts.map((entry) => [
      entry.key,
      entry.zh.join(' | '),
      entry.lists.join(' | '),
      fileOf.get(entry.key),
      '',
    ]),
  ]),
  'utf8',
);

// 4) production-record.csv：每词一行制作记录（§3.5），后半部分由制作负责人回填。
fs.writeFileSync(
  path.join(outDir, 'production-record.csv'),
  toCsv([
    ['词键', '音频文件', '释义', '输入参数', '生成批次', '文件哈希', '校听结论', '返修原因'],
    ...manifest.entries.map((entry) => [
      entry.key,
      fileOf.get(entry.key),
      entry.zh.join('、') || '（待补释义）',
      PROMPT_VERSION,
      '',
      '',
      '',
      '',
    ]),
  ]),
  'utf8',
);

// 5) paths-baseline.json：升级前相对路径清单 + 哈希，供 verify-release.mjs 资源校验（§4）。
fs.writeFileSync(
  path.join(outDir, 'paths-baseline.json'),
  JSON.stringify(
    {
      generatedAt,
      paths: [...fileOf.values()].sort(),
    },
    null,
    2,
  ) + '\n',
  'utf8',
);

// 6) sample-plan.md：十个样词的盲听准备清单（§2）。
fs.writeFileSync(
  path.join(outDir, 'sample-plan.md'),
  [
    '# 样音盲听准备清单（§2）',
    '',
    '- 模型/音色要求：支持英文单词合成、可固定模型版本与音色、可分别传指令与目标文本。',
    '- 生成前确认：音频允许随游戏离线分发；记录模型、音色标识、计费单位和价格日期。',
    '- 候选量：两名评审、两种候选音色各 10 条 + 旧版，每词三个样本（共 30 条）。',
    '- 盲听方法：把每条样音按 prompts.json 里的指令生成后，用',
    '  `node scripts/pronunciation/blind-listen.mjs <目录> --seed 20261208` 打乱并隐藏来源，',
    '  先耳机查音，再用教室音箱在约 3 米处听辨；每词记录“教学首选”和具体问题，允许平票。',
    '- 入选建议：两位评审均确认 10 词读音正确，且各自至少在 8 个词上偏好同一候选胜过旧版。',
    '',
    '| 样词 | 在教室音箱上重点听什么 |',
    '| --- | --- |',
    ...Object.keys(SAMPLE_FOCUS).map(
      (word) => '| ' + word + ' | ' + SAMPLE_FOCUS[word] + ' |',
    ),
  ].join('\n') + '\n',
  'utf8',
);

console.log(
  '词条 ' + stats.entries +
    '（primary ' + stats.primaryKeys + ' + inquiry ' + stats.inquiryKeys + ' + builtin ' + stats.builtinKeys + '），' +
    '样词 ' + stats.sampleWords + '，多释义待评审 ' + stats.conflicts +
    '，未收录待补释义 ' + stats.uncovered,
);
console.log('输出目录：' + path.relative(repoRoot, outDir));
