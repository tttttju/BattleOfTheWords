import type { ChoiceEntry, ChoicePack, ChoiceSubject, WordList } from '../../src/core/types';

export interface AuditIssue {
  severity: 'error' | 'warn' | 'info';
  kind:
    | 'duplicate_semantic'
    | 'option_length_anomaly'
    | 'absolute_wording'
    | 'explanation_missing'
    | 'explanation_mismatch'
    | 'math_mismatch'
    | 'math_unparsed'
    | 'missing_grade_tag'
    | 'missing_skill_tag'
    | 'word_meaning_conflict'
    | 'word_clip_missing';
  subject: ChoiceSubject | 'english';
  packId: string;
  packName: string;
  itemId: string;
  detail: string;
}

export interface MathReverseCheck {
  total: number;
  verified: number;
  mismatched: number;
  unparsed: number;
}

export interface ReviewChecklistRow {
  subject: ChoiceSubject;
  packId: string;
  packName: string;
  questionId: string;
  difficulty: string;
  prompt: string;
  answer: string;
  distractors: string;
  explanation: string;
  autoFlags: string;
  sampleReason: string;
}

export interface ContentAuditReport {
  generatedAt: string;
  totals: {
    choicePacks: number;
    choiceQuestions: number;
    bySubject: Record<ChoiceSubject, { packs: number; questions: number }>;
    englishLists: number;
    englishRows: number;
    englishUniqueWords: number;
    cambridgeLevels: number;
    cambridgeUniqueWords: number;
    allEnglishUniqueWords: number;
    voiceCovered: number;
    voiceCoveragePct: number;
    picCovered: number;
    picCoveragePct: number;
  };
  mathReverse: MathReverseCheck;
  issueCounts: Record<string, number>;
  issues: AuditIssue[];
  reviewChecklist: ReviewChecklistRow[];
}

export interface AuditInput {
  choicePacks: readonly ChoicePack[];
  /** 核心内置词表（SAMPLE_LISTS + ENGLISH_GRADE_LISTS 等） */
  englishLists: readonly WordList[];
  /** 剑桥分级词表（可选，用于全量英语词审计） */
  cambridgeLists?: readonly WordList[];
  voiceClipKeys: ReadonlySet<string>;
  wordPicKeys: ReadonlySet<string>;
  /** 已知归属具体年级+知识点的题包 ID 映射（用于区分是否已有年级/技能标签） */
  studyMetaByPackId?: ReadonlyMap<string, { grade: string; term?: string; topic?: string }>;
}

const ABSOLUTE_RE = /(一定|总是|唯一|绝对|必然|永远|绝不|只能|从不|所有.{0,4}(?:都|均|必))/;

function normalizeText(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000,?!，。？！、：:；;“”"'‘’（）()「」【】[\]—\-·]/g, '')
    .replace(/(^|[^\d])\.|(\.)(?!\d)/g, '$1');
}

function wordPicKey(en: string): string {
  return en
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function approxEq(a: number, b: number): boolean {
  return Math.abs(a - b) < 1e-6;
}

function parseNumericAnswer(ans: string): number | null {
  const s = ans.trim();
  const frac = s.match(/^(-?\d+)\/(\d+)$/);
  if (frac) {
    const den = Number(frac[2]);
    return den !== 0 ? Number(frac[1]) / den : null;
  }
  if (/^-?\d+(?:\.\d+)?$/.test(s)) return Number(s);
  return null;
}

function formatFraction(num: number, den: number): string {
  const g = gcd(num, den);
  return g === den ? String(num / den) : `${num / g}/${den / g}`;
}

/**
 * 独立反算常见小学数学题干的正确答案。
 * 返回 { expected: string } 表示已解析并算出唯一答案；返回 null 表示该题干模板暂未纳入自动反算。
 */
export function reverseComputeMath(prompt: string): { expected: string; numeric?: number } | null {
  const p = prompt.trim();

  // 1. 分数加减：a/b + c/d = ? 或 a/b − c/d = ?
  let m = p.match(/^(\d+)\/(\d+)\s*([+−-])\s*(\d+)\/(\d+)\s*=\s*\?$/);
  if (m) {
    const a = Number(m[1]), b = Number(m[2]), op = m[3], c = Number(m[4]), d = Number(m[5]);
    const den = (b * d) / gcd(b, d);
    const num = op === '+' ? a * (den / b) + c * (den / d) : a * (den / b) - c * (den / d);
    return { expected: formatFraction(num, den), numeric: num / den };
  }

  // 2. 先乘后加：a × b + c = ?
  m = p.match(/^(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)\s*=\s*\?$/);
  if (m) {
    const v = Number(m[1]) * Number(m[2]) + Number(m[3]);
    return { expected: String(Math.round(v * 1e6) / 1e6), numeric: v };
  }

  // 3. 乘除混合：a ÷ b × c = ?
  m = p.match(/^(\d+(?:\.\d+)?)\s*÷\s*(\d+(?:\.\d+)?)\s*×\s*(\d+(?:\.\d+)?)\s*=\s*\?$/);
  if (m) {
    const v = (Number(m[1]) / Number(m[2])) * Number(m[3]);
    return { expected: String(Math.round(v * 1e6) / 1e6), numeric: v };
  }

  // 4. 简单四则：a op b = ?
  m = p.match(/^(\d+(?:\.\d+)?)\s*([+−\-×÷])\s*(\d+(?:\.\d+)?)\s*=\s*\?$/);
  if (m) {
    const a = Number(m[1]), op = m[2], b = Number(m[3]);
    let v = 0;
    if (op === '+') v = a + b;
    else if (op === '−' || op === '-') v = a - b;
    else if (op === '×') v = a * b;
    else v = a / b;
    return { expected: String(Math.round(v * 1e6) / 1e6), numeric: v };
  }

  // 5. 未知数四则：a + ? = c / ? + b = c / a − ? = c / ? − b = c / a × ? = c / ? × b = c / a ÷ ? = c / ? ÷ b = c
  m = p.match(/^(\d+(?:\.\d+)?)\s*\+\s*\?\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[2]) - Number(m[1])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^\?\s*\+\s*(\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[2]) - Number(m[1])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^(\d+(?:\.\d+)?)\s*[−-]\s*\?\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[1]) - Number(m[2])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^\?\s*[−-]\s*(\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[2]) + Number(m[1])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^(\d+(?:\.\d+)?)\s*×\s*\?\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[2]) / Number(m[1])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^\?\s*×\s*(\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[2]) / Number(m[1])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^(\d+(?:\.\d+)?)\s*÷\s*\?\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[1]) / Number(m[2])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }
  m = p.match(/^\?\s*÷\s*(\d+(?:\.\d+)?)\s*=\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round((Number(m[1]) * Number(m[2])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }

  // 6. 位值：a个十和b个一 = ?
  m = p.match(/^(\d+)个十和(\d+)个一\s*=\s*\?$/);
  if (m) {
    const v = Number(m[1]) * 10 + Number(m[2]);
    return { expected: String(v), numeric: v };
  }

  // 7. 长度换算：a米b厘米 = ?厘米
  m = p.match(/^(\d+)米(\d+)厘米\s*=\s*\?厘米$/);
  if (m) {
    const v = Number(m[1]) * 100 + Number(m[2]);
    return { expected: String(v), numeric: v };
  }

  // 8. 有余数除法：a ÷ b 余几？
  m = p.match(/^(\d+)\s*÷\s*(\d+)\s*余几[？?]$/);
  if (m) {
    const v = Number(m[1]) % Number(m[2]);
    return { expected: String(v), numeric: v };
  }

  // 9. 时间换算：a时b分 = ?分
  m = p.match(/^(\d+)时(\d+)分\s*=\s*\?分$/);
  if (m) {
    const v = Number(m[1]) * 60 + Number(m[2]);
    return { expected: String(v), numeric: v };
  }

  // 10. 长方形周长/面积
  m = p.match(/^长方形\s*(\d+)×(\d+)\s*的(周长|面积)$/);
  if (m) {
    const l = Number(m[1]), w = Number(m[2]);
    const v = m[3] === '周长' ? 2 * (l + w) : l * w;
    return { expected: String(v), numeric: v };
  }

  // 11. 长方体体积
  m = p.match(/^长方体\s*(\d+)×(\d+)×(\d+)\s*的体积$/);
  if (m) {
    const v = Number(m[1]) * Number(m[2]) * Number(m[3]);
    return { expected: String(v), numeric: v };
  }

  // 12. 简易方程：ax + b = c
  m = p.match(/^(\d+)x\s*\+\s*(\d+)\s*=\s*(\d+)$/);
  if (m) {
    const v = (Number(m[3]) - Number(m[2])) / Number(m[1]);
    return { expected: String(Math.round(v * 1e6) / 1e6), numeric: v };
  }

  // 13. 小数转百分数：x = ?%
  m = p.match(/^(\d+(?:\.\d+)?)\s*=\s*\?%$/);
  if (m) {
    const v = Math.round(Number(m[1]) * 100 * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }

  // 14. 百分数求部分：whole 的 p% 是几？
  m = p.match(/^(\d+(?:\.\d+)?)\s*的\s*(\d+(?:\.\d+)?)%\s*是几[？?]$/);
  if (m) {
    const v = Math.round(((Number(m[1]) * Number(m[2])) / 100) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }

  // 15. 百分数求整体：? 的 p% 是 part
  m = p.match(/^\?\s*的\s*(\d+(?:\.\d+)?)%\s*是\s*(\d+(?:\.\d+)?)$/);
  if (m) {
    const v = Math.round(((Number(m[2]) * 100) / Number(m[1])) * 1e6) / 1e6;
    return { expected: String(v), numeric: v };
  }

  // 16. 比例：a∶b = c∶?
  m = p.match(/^(\d+)[∶:](\d+)\s*=\s*(\d+)[∶:]\?$/);
  if (m) {
    const v = (Number(m[2]) * Number(m[3])) / Number(m[1]);
    return { expected: String(Math.round(v * 1e6) / 1e6), numeric: v };
  }

  // 17. 圆周长 / 面积：圆半径 r，周长/面积 = ?π
  m = p.match(/^圆半径\s*(\d+)，\s*(周长|面积)\s*=\s*\?π$/);
  if (m) {
    const r = Number(m[1]);
    const v = m[2] === '周长' ? 2 * r : r * r;
    return { expected: String(v), numeric: v };
  }

  return null;
}

function hashSeed(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function auditContent(input: AuditInput): ContentAuditReport {
  const issues: AuditIssue[] = [];
  const bySubject: Record<ChoiceSubject, { packs: number; questions: number }> = {
    math: { packs: 0, questions: 0 },
    chinese: { packs: 0, questions: 0 },
    science: { packs: 0, questions: 0 },
  };
  const mathReverse: MathReverseCheck = { total: 0, verified: 0, mismatched: 0, unparsed: 0 };

  const promptSeen = new Map<string, { subject: ChoiceSubject; packId: string; itemId: string; prompt: string }>();
  const flagsByQuestion = new Map<string, string[]>();
  const addIssue = (issue: AuditIssue) => {
    issues.push(issue);
    const qk = `${issue.packId}#${issue.itemId}`;
    const list = flagsByQuestion.get(qk) || [];
    list.push(`${issue.kind}(${issue.severity})`);
    flagsByQuestion.set(qk, list);
  };

  for (const pack of input.choicePacks) {
    bySubject[pack.subject].packs += 1;
    bySubject[pack.subject].questions += pack.questions.length;

    const studyMeta = input.studyMetaByPackId?.get(pack.id);
    const hasSpecificGrade = Boolean(studyMeta?.grade) || /[一二三四五六]年级/.test(pack.name);
    if (!hasSpecificGrade) {
      addIssue({
        severity: 'info',
        kind: 'missing_grade_tag',
        subject: pack.subject,
        packId: pack.id,
        packName: pack.name,
        itemId: '*',
        detail: `题包仅标注泛化年级“${pack.grade}”，尚未拆到具体年级（1～6 年级）`,
      });
    }
    const hasSkillTag = Boolean(studyMeta?.topic) || Boolean(pack.unit);
    if (!hasSkillTag) {
      addIssue({
        severity: 'info',
        kind: 'missing_skill_tag',
        subject: pack.subject,
        packId: pack.id,
        packName: pack.name,
        itemId: '*',
        detail: '题包缺少显式 skillId / unit 知识点标签',
      });
    }

    for (const q of pack.questions) {
      const normPrompt = normalizeText(q.prompt);
      const dupKey = `${pack.subject}:${normPrompt}`;
      const prev = promptSeen.get(dupKey);
      if (prev) {
        addIssue({
          severity: 'warn',
          kind: 'duplicate_semantic',
          subject: pack.subject,
          packId: pack.id,
          packName: pack.name,
          itemId: q.id,
          detail: `与 ${prev.packId}#${prev.itemId} 题干规范化后重复：“${q.prompt}”`,
        });
      } else {
        promptSeen.set(dupKey, { subject: pack.subject, packId: pack.id, itemId: q.id, prompt: q.prompt });
      }

      // 选项异常长短检测（答案显著长于或短于全部干扰项）
      const ansLen = q.answer.trim().length;
      const dLens = q.distractors.map((d) => d.trim().length);
      const maxDLen = Math.max(...dLens);
      const minDLen = Math.min(...dLens);
      if (ansLen >= maxDLen * 2 && ansLen - maxDLen >= 3) {
        addIssue({
          severity: 'warn',
          kind: 'option_length_anomaly',
          subject: pack.subject,
          packId: pack.id,
          packName: pack.name,
          itemId: q.id,
          detail: `正确答案长度(${ansLen})显著长于全部干扰项(最长 ${maxDLen})：“${q.answer}”`,
        });
      } else if (minDLen >= ansLen * 2 && minDLen - ansLen >= 3) {
        addIssue({
          severity: 'warn',
          kind: 'option_length_anomaly',
          subject: pack.subject,
          packId: pack.id,
          packName: pack.name,
          itemId: q.id,
          detail: `正确答案长度(${ansLen})显著短于全部干扰项(最短 ${minDLen})：“${q.answer}”`,
        });
      }

      // 可疑绝对化表述（科学 / 语文重点复核）
      if (pack.subject === 'science' || pack.subject === 'chinese') {
        const matchPrompt = q.prompt.match(ABSOLUTE_RE);
        const matchAns = q.answer.match(ABSOLUTE_RE);
        if (matchPrompt || matchAns) {
          addIssue({
            severity: 'warn',
            kind: 'absolute_wording',
            subject: pack.subject,
            packId: pack.id,
            packName: pack.name,
            itemId: q.id,
            detail: `含绝对化表述「${(matchPrompt || matchAns)![0]}」，需人工核对科学/语文严谨性：“${q.prompt}” → “${q.answer}”`,
          });
        }
      }

      // 解析缺失或与答案潜在冲突
      const exp = (q.explanation || '').trim();
      if (!exp) {
        addIssue({
          severity: 'warn',
          kind: 'explanation_missing',
          subject: pack.subject,
          packId: pack.id,
          packName: pack.name,
          itemId: q.id,
          detail: '缺少战后解析（explanation）',
        });
      } else if (pack.subject !== 'math') {
        // 如果解析里完整出现了某个较长干扰项（>=3字），却完全未出现正确答案（>=2字），标为潜在解析不一致待复核
        const ansClean = q.answer.trim();
        if (ansClean.length >= 2 && !exp.includes(ansClean)) {
          const hitDist = q.distractors.find((d) => d.trim().length >= 3 && exp.includes(d.trim()));
          if (hitDist) {
            addIssue({
              severity: 'warn',
              kind: 'explanation_mismatch',
              subject: pack.subject,
              packId: pack.id,
              packName: pack.name,
              itemId: q.id,
              detail: `解析提及干扰项「${hitDist}」但未直接包含答案「${ansClean}」，建议人工复核`,
            });
          }
        }
      }

      // 数学题独立反算答案
      if (pack.subject === 'math') {
        mathReverse.total += 1;
        const computed = reverseComputeMath(q.prompt);
        if (!computed) {
          mathReverse.unparsed += 1;
          addIssue({
            severity: 'info',
            kind: 'math_unparsed',
            subject: 'math',
            packId: pack.id,
            packName: pack.name,
            itemId: q.id,
            detail: `未命中自动反算规则：“${q.prompt}”`,
          });
        } else {
          const ansNum = parseNumericAnswer(q.answer);
          const ok =
            q.answer.trim() === computed.expected ||
            (ansNum !== null && computed.numeric !== undefined && approxEq(ansNum, computed.numeric));
          if (ok) {
            mathReverse.verified += 1;
          } else {
            mathReverse.mismatched += 1;
            addIssue({
              severity: 'error',
              kind: 'math_mismatch',
              subject: 'math',
              packId: pack.id,
              packName: pack.name,
              itemId: q.id,
              detail: `数学反算不一致：“${q.prompt}” 标注答案=${q.answer}，反算=${computed.expected}`,
            });
          }
        }
      }
    }
  }

  // 英语内置词表审计
  const coreUnique = new Map<string, { zhSet: Set<string>; lists: Set<string> }>();
  let englishRows = 0;
  for (const list of input.englishLists) {
    for (const w of list.words) {
      englishRows += 1;
      const key = w.en.trim().toLowerCase();
      if (!coreUnique.has(key)) coreUnique.set(key, { zhSet: new Set(), lists: new Set() });
      const rec = coreUnique.get(key)!;
      rec.zhSet.add(w.zh.trim());
      rec.lists.add(list.id);
    }
  }

  const cambridgeLists = input.cambridgeLists || [];
  const cambridgeUnique = new Set<string>();
  const allUnique = new Map<string, { zhSet: Set<string>; lists: Set<string> }>();
  for (const [k, v] of coreUnique.entries()) {
    allUnique.set(k, { zhSet: new Set(v.zhSet), lists: new Set(v.lists) });
  }
  for (const list of cambridgeLists) {
    for (const w of list.words) {
      const key = w.en.trim().toLowerCase();
      cambridgeUnique.add(key);
      if (!allUnique.has(key)) allUnique.set(key, { zhSet: new Set(), lists: new Set() });
      const rec = allUnique.get(key)!;
      rec.zhSet.add(w.zh.trim());
      rec.lists.add(list.id);
    }
  }

  let voiceCovered = 0;
  let picCovered = 0;
  const sortedCoreWords = Array.from(coreUnique.keys()).sort();
  for (const word of sortedCoreWords) {
    const rec = coreUnique.get(word)!;
    if (input.voiceClipKeys.has(word)) {
      voiceCovered += 1;
    } else {
      addIssue({
        severity: 'warn',
        kind: 'word_clip_missing',
        subject: 'english',
        packId: Array.from(rec.lists).sort().join(','),
        packName: '英语内置词表',
        itemId: word,
        detail: `核心词表词条「${word}」缺少内置 MP3 发音`,
      });
    }
    if (input.wordPicKeys.has(wordPicKey(word))) picCovered += 1;

    if (rec.zhSet.size > 1) {
      addIssue({
        severity: 'info',
        kind: 'word_meaning_conflict',
        subject: 'english',
        packId: Array.from(rec.lists).sort().join(','),
        packName: '英语内置词表',
        itemId: word,
        detail: `同一英文词在不同词表中中文释义写法不同：${Array.from(rec.zhSet).join(' / ')}`,
      });
    }
  }

  // 生成语文与科学人工双人抽检清单：全部自动标疑题 + 每题包确定性分层抽检（每包至少 10% 且不少于 3 题）
  const reviewChecklist: ReviewChecklistRow[] = [];
  const addedReviewKeys = new Set<string>();
  const addReviewRow = (pack: ChoicePack, q: ChoiceEntry, reason: string) => {
    const rk = `${pack.id}#${q.id}`;
    if (addedReviewKeys.has(rk)) return;
    addedReviewKeys.add(rk);
    const flags = flagsByQuestion.get(rk) || [];
    reviewChecklist.push({
      subject: pack.subject,
      packId: pack.id,
      packName: pack.name,
      questionId: q.id,
      difficulty: q.difficulty,
      prompt: q.prompt,
      answer: q.answer,
      distractors: q.distractors.join(' / '),
      explanation: q.explanation || '',
      autoFlags: flags.join('; '),
      sampleReason: reason,
    });
  };

  for (const pack of input.choicePacks) {
    if (pack.subject !== 'chinese' && pack.subject !== 'science') continue;
    // 1. 先收入本包所有被自动标疑（warn/error）的题目
    for (const q of pack.questions) {
      const flags = flagsByQuestion.get(`${pack.id}#${q.id}`) || [];
      if (flags.some((f) => f.includes('(warn)') || f.includes('(error)'))) {
        addReviewRow(pack, q, '自动标疑复核');
      }
    }
    // 2. 按难度分层，确定性抽检至少 10%（每包最少 3 题，涵盖 basic / intermediate / challenge）
    const targetCount = Math.max(3, Math.ceil(pack.questions.length * 0.1));
    const ordered = pack.questions
      .slice()
      .sort((a, b) => hashSeed(`${pack.id}:${a.id}`) - hashSeed(`${pack.id}:${b.id}`));
    let picked = 0;
    for (const diff of ['basic', 'intermediate', 'challenge'] as const) {
      const candidate = ordered.find((q) => q.difficulty === diff && !addedReviewKeys.has(`${pack.id}#${q.id}`));
      if (candidate) {
        addReviewRow(pack, candidate, `分层随机抽检(${diff})`);
        picked += 1;
      }
    }
    for (const q of ordered) {
      if (picked >= targetCount) break;
      const rk = `${pack.id}#${q.id}`;
      if (addedReviewKeys.has(rk)) continue;
      addReviewRow(pack, q, '分层随机抽检');
      picked += 1;
    }
  }

  const issueCounts: Record<string, number> = {};
  for (const iss of issues) {
    issueCounts[iss.kind] = (issueCounts[iss.kind] || 0) + 1;
  }

  const choiceQuestions = bySubject.math.questions + bySubject.chinese.questions + bySubject.science.questions;
  const coreCount = coreUnique.size;

  return {
    generatedAt: new Date().toISOString().slice(0, 10),
    totals: {
      choicePacks: input.choicePacks.length,
      choiceQuestions,
      bySubject,
      englishLists: input.englishLists.length,
      englishRows,
      englishUniqueWords: coreCount,
      cambridgeLevels: cambridgeLists.length,
      cambridgeUniqueWords: cambridgeUnique.size,
      allEnglishUniqueWords: allUnique.size,
      voiceCovered,
      voiceCoveragePct: coreCount > 0 ? Math.round((voiceCovered / coreCount) * 1000) / 10 : 0,
      picCovered,
      picCoveragePct: coreCount > 0 ? Math.round((picCovered / coreCount) * 1000) / 10 : 0,
    },
    mathReverse,
    issueCounts,
    issues,
    reviewChecklist,
  };
}

function csvEscape(v: string): string {
  return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

export function renderReviewChecklistCsv(rows: readonly ReviewChecklistRow[]): string {
  const headers = [
    '学科', '题包ID', '题包名', '题号', '难度', '题干', '标注答案', '干扰项', '解析', '自动标疑', '抽检原因',
    '审核人A结论(通过/疑点/错误)', '审核人A备注', '审核人B结论(通过/疑点/错误)', '审核人B备注', '最终状态',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push([
      r.subject, r.packId, r.packName, r.questionId, r.difficulty,
      r.prompt, r.answer, r.distractors, r.explanation, r.autoFlags, r.sampleReason,
      '', '', '', '', '待双人审核',
    ].map(csvEscape).join(','));
  }
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}

export function renderAuditMarkdown(report: ContentAuditReport): string {
  const t = report.totals;
  const lines: string[] = [
    '# 内容质量自动审计报告（N04）',
    '',
    `生成日期：${report.generatedAt} · 本报告由 \`npm run content:audit\` 自动生成；**自动检查不能替代教学审核**，语文与科学双人抽检清单见 [content-review-checklist.csv](content-review-checklist.csv)。`,
    '',
    '## 1. 覆盖范围总览',
    '',
    '| 类别 | 数量 | 说明 |',
    '|---|---:|---|',
    `| 数学四选一 | ${t.bySubject.math.questions} 题（${t.bySubject.math.packs} 包） | 独立反算校验通过 ${report.mathReverse.verified}/${report.mathReverse.total}，错误 ${report.mathReverse.mismatched}，未覆盖模板 ${report.mathReverse.unparsed} |`,
    `| 语文四选一 | ${t.bySubject.chinese.questions} 题（${t.bySubject.chinese.packs} 包） | 已纳入自动审计 + 人工双人抽检表 |`,
    `| 科学四选一 | ${t.bySubject.science.questions} 题（${t.bySubject.science.packs} 包） | 已纳入自动审计 + 人工双人抽检表 |`,
    `| 四选一合计 | **${t.choiceQuestions} 题**（${t.choicePacks} 包） | 覆盖全部内置四选一题库 |`,
    `| 英语核心词表 | ${t.englishLists} 份 / ${t.englishRows} 行 / **${t.englishUniqueWords} 去重词** | 内嵌发音覆盖 ${t.voiceCovered}/${t.englishUniqueWords}（${t.voiceCoveragePct}%）；词图覆盖 ${t.picCovered}/${t.englishUniqueWords}（${t.picCoveragePct}%） |`,
    `| 剑桥分级词库（含扩展） | ${t.cambridgeLevels} 级 / ${t.cambridgeUniqueWords} 去重词 | 与核心词表合并后共 ${t.allEnglishUniqueWords} 个去重英文词 |`,
    '',
    '## 2. 自动检查汇总',
    '',
    '| 检查项 | 数量 | 级别 | 说明 |',
    '|---|---:|---|---|',
    `| 数学答案反算不一致 (\`math_mismatch\`) | ${report.issueCounts.math_mismatch || 0} | error | 阻塞级：标注答案与独立算式反算结果不同 |`,
    `| 重复语义题干 (\`duplicate_semantic\`) | ${report.issueCounts.duplicate_semantic || 0} | warn | 同学科内规范化题干重复 |`,
    `| 选项异常长短 (\`option_length_anomaly\`) | ${report.issueCounts.option_length_anomaly || 0} | warn | 正确答案显著长于或短于全部干扰项 |`,
    `| 可疑绝对化表述 (\`absolute_wording\`) | ${report.issueCounts.absolute_wording || 0} | warn | 语文/科学题干或答案含“一定/总是/唯一/绝对”等词 |`,
    `| 解析缺失 (\`explanation_missing\`) | ${report.issueCounts.explanation_missing || 0} | warn | 缺少战后解析 |`,
    `| 解析与答案潜在冲突 (\`explanation_mismatch\`) | ${report.issueCounts.explanation_mismatch || 0} | warn | 解析提及长干扰项却未出现答案，待复核 |`,
    `| 核心词表发音缺失 (\`word_clip_missing\`) | ${report.issueCounts.word_clip_missing || 0} | warn | 英语核心词条缺少内置 MP3 |`,
    `| 同词释义写法差异 (\`word_meaning_conflict\`) | ${report.issueCounts.word_meaning_conflict || 0} | info | 同一英文词在不同词表中文释义写法不同 |`,
    `| 缺少具体年级标签 (\`missing_grade_tag\`) | ${report.issueCounts.missing_grade_tag || 0} | info | 题包级仅标“小学”，未细分到 1～6 年级（M2 待补） |`,
    `| 缺少技能标签 (\`missing_skill_tag\`) | ${report.issueCounts.missing_skill_tag || 0} | info | 题包缺少显式 skillId / unit（M2 待补） |`,
    '',
  ];

  const errorIssues = report.issues.filter((i) => i.severity === 'error');
  const warnIssues = report.issues.filter((i) => i.severity === 'warn');
  const infoMetaIssues = report.issues.filter((i) => i.kind === 'missing_grade_tag' || i.kind === 'missing_skill_tag');
  const wordConflictIssues = report.issues.filter((i) => i.kind === 'word_meaning_conflict');

  lines.push('## 3. 阻塞错误（Error）', '');
  if (!errorIssues.length) {
    lines.push('无阻塞错误（数学反算全部一致）。', '');
  } else {
    lines.push('| 学科 | 题包 | 题号 | 详情 |', '|---|---|---|---|');
    for (const iss of errorIssues) {
      lines.push(`| ${iss.subject} | \`${iss.packId}\` (${iss.packName}) | \`${iss.itemId}\` | ${iss.detail.replace(/\|/g, '\\|')} |`);
    }
    lines.push('');
  }

  lines.push(`## 4. 自动标疑清单（Warn，共 ${warnIssues.length} 条）`, '');
  if (!warnIssues.length) {
    lines.push('无自动标疑项。', '');
  } else {
    lines.push('| 类型 | 学科 | 题包 | 题号 | 详情 |', '|---|---|---|---|---|');
    for (const iss of warnIssues) {
      lines.push(`| \`${iss.kind}\` | ${iss.subject} | \`${iss.packId}\` (${iss.packName}) | \`${iss.itemId}\` | ${iss.detail.replace(/\|/g, '\\|')} |`);
    }
    lines.push('');
  }

  lines.push(`## 5. 年级与技能缺标签基线（共 ${infoMetaIssues.length} 条，供 M2 补齐）`, '');
  if (!infoMetaIssues.length) {
    lines.push('所有题包均已有年级与技能标签。', '');
  } else {
    lines.push('| 类型 | 学科 | 题包 | 说明 |', '|---|---|---|---|');
    for (const iss of infoMetaIssues) {
      lines.push(`| \`${iss.kind}\` | ${iss.subject} | \`${iss.packId}\` (${iss.packName}) | ${iss.detail.replace(/\|/g, '\\|')} |`);
    }
    lines.push('');
  }

  if (wordConflictIssues.length) {
    lines.push(`## 6. 英语同词释义差异（共 ${wordConflictIssues.length} 词）`, '');
    lines.push('| 单词 | 涉及词表 | 释义写法 |', '|---|---|---|');
    for (const iss of wordConflictIssues) {
      lines.push(`| \`${iss.itemId}\` | \`${iss.packId}\` | ${iss.detail.replace(/\|/g, '\\|')} |`);
    }
    lines.push('');
  }

  const cnReview = report.reviewChecklist.filter((r) => r.subject === 'chinese').length;
  const sciReview = report.reviewChecklist.filter((r) => r.subject === 'science').length;
  lines.push('## 7. 语文与科学人工双人抽检表', '');
  lines.push(`已生成 [content-review-checklist.csv](content-review-checklist.csv)，共 **${report.reviewChecklist.length} 题**（语文 ${cnReview} 题、科学 ${sciReview} 题），包含所有自动标疑题以及按题包/难度分层的确定性抽检样本（每包 ≥10% 且至少 3 题）。`, '');

  return lines.join('\n');
}
