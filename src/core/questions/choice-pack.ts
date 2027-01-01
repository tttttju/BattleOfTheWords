import type { ChoiceEntry, ChoicePack } from '../types';

export interface ChoicePackParseError {
  line: number;
  text: string;
  reason: string;
}

export interface ChoicePackParseResult {
  entries: ChoiceEntry[];
  errors: ChoicePackParseError[];
}

const HEADER_FIRSTS = ['题干', '题目'];

/**
 * 自建题包（本地存档、备份导入、粘贴解析）不允许携带结构化 clock 字段；
 * 钟面题只支持内置「认识钟表」专题。返回明确错误文案，合法时返回 null。
 */
export function choicePackForbiddenFieldError(raw: unknown): string | null {
  const packs = Array.isArray(raw) ? raw : raw && typeof raw === 'object' ? [raw] : [];
  for (const pack of packs) {
    const questions = pack && typeof pack === 'object' && Array.isArray((pack as { questions?: unknown }).questions)
      ? (pack as { questions: unknown[] }).questions
      : [];
    for (const q of questions) {
      if (q && typeof q === 'object' && 'clock' in q) {
        return '自建题包暂不支持钟表图形题，想练认钟表请直接用内置「认识钟表」专题';
      }
      if (q && typeof q === 'object' && 'visual' in q) {
        return '自建题包暂不支持数学可视化图形题，请直接选用内置可视化专题';
      }
      if (q && typeof q === 'object') {
        for (const key of Object.keys(q)) {
          const lower = key.toLowerCase();
          if (lower === 'clock') {
            return '自建题包暂不支持钟表图形题，想练认钟表请直接用内置「认识钟表」专题';
          }
          if (lower === 'visual') {
            return '自建题包暂不支持数学可视化图形题，请直接选用内置可视化专题';
          }
        }
      }
    }
  }
  return null;
}

/**
 * 解析老师从 Excel / WPS 粘贴的题库文本。
 * 每行一题，Tab 键分列：题目、正确答案、错误选项 1～3、讲解（可选）。
 */
export function parseChoicePackText(text: string): ChoicePackParseResult {
  const entries: ChoiceEntry[] = [];
  const errors: ChoicePackParseError[] = [];
  const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim()) continue;
    const cells = raw.split('\t').map(cell => cell.trim());
    if (HEADER_FIRSTS.indexOf(cells[0]) >= 0 && (cells[1] === '正确答案' || cells[1] === '答案')) continue;
    const lineNo = i + 1;
    const fail = (reason: string) => errors.push({ line: lineNo, text: raw, reason });

    if (cells.length < 5) {
      fail('需要 5 列（题目、正确答案、错误选项 1～3），请从表格复制或按 Tab 键分列');
      continue;
    }
    if (cells.length > 6) {
      fail('最多 6 列，第 6 列是讲解');
      continue;
    }

    const prompt = cells[0];
    const answer = cells[1];
    const distractors = [cells[2], cells[3], cells[4]] as [string, string, string];
    if (!prompt) { fail('题目不能为空'); continue; }
    if (!answer) { fail('正确答案不能为空'); continue; }
    const emptyDistractor = distractors.findIndex(value => !value);
    if (emptyDistractor >= 0) { fail('错误选项 ' + (emptyDistractor + 1) + ' 不能为空'); continue; }

    const options = [answer, ...distractors];
    const unique = new Set(options);
    if (unique.size !== options.length) {
      fail('四个选项不能重复');
      continue;
    }

    entries.push({
      id: 'q' + (entries.length + 1),
      difficulty: 'intermediate',
      prompt,
      answer,
      distractors,
      ...(cells[5] ? { explanation: cells[5] } : {}),
    });
  }

  return { entries, errors };
}

/** 从本局错题生成可继续练习和开战的题包。 */
export function choicePackFromMissed(
  source: ChoicePack,
  missed: readonly ChoiceEntry[],
  id: string,
  now: number,
): ChoicePack {
  const seen = new Set<string>();
  const questions: ChoiceEntry[] = [];
  for (const entry of missed) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    questions.push({ ...entry, id: 'q' + (questions.length + 1) });
  }
  return {
    id,
    subject: source.subject,
    name: source.name + ' · 错题',
    grade: source.grade,
    unit: source.unit || '',
    questions,
    builtin: false,
    createdAt: now,
    updatedAt: now,
  };
}
