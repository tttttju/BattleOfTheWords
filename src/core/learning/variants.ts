// N07：战后错因诊断与 1～2 题变式修复（M3）
// 原则：同题背答案不计为修复；给出具体错因提示，用换考法/新数字/同技能变式验证是否真会，7 天后可复验。
import { makeChoiceQuestion } from '../questions/choice-questions';
import { choiceArchiveKeys, type MasteryProfile, dueAfterCorrect, ensureProfile, saveMastery, wordKey, type MasteryStore } from './mastery';
import { QuestionDeck } from '../questions/questions';
import { mulberry32 } from '../rng';
import type { BattleParams, BattleQuestion, ChoiceEntry, ChoiceSubject, QuestionMode, WordEntry } from '../types';
import { SAMPLE_LISTS } from '../../data/samples';
import { buildClockVariant } from '../../data/clock-questions';

export interface ErrorDiagnosis {
  tag: string;
  tip: string;
}

export interface VariantPracticeItem {
  /** 原始错题/错词在掌握档案中的 key */
  originalKey: string;
  /** 原始错题/错词简述（供孩子对照） */
  originalLabel: string;
  /** 错因诊断 */
  cause: ErrorDiagnosis;
  /** 是否真正是变式题（非原题机械重复）；false 时答对也不计为修复 */
  isVariant: boolean;
  /** 变式说明（例如「换为看中文选英文」/「同题型新数字变式」/「同知识点另一题」） */
  variantNote: string;
  /** 实际要作答的变式题目 */
  question: BattleQuestion;
  /** 战后短解析 */
  explanation: string;
}

export interface VariantRepairResult {
  repaired: boolean;
  reason: 'ok' | 'same-question' | 'assisted' | 'wrong' | 'missing-item';
}

export function diagnoseErrorCause(
  subject: ChoiceSubject | 'english',
  item: { prompt?: string; answer?: string; en?: string; zh?: string; id?: string; qmode?: QuestionMode },
): ErrorDiagnosis {
  if (subject === 'english') {
    if (item.qmode === 'listen') {
      return {
        tag: '听音记词意',
        tip: `听准「${item.en || ''}」的发音并记住意思「${item.zh || ''}」，换种问法再认一次。`,
      };
    }
    return {
      tag: '词义混淆',
      tip: `把「${item.en || ''}」和「${item.zh || ''}」配对记牢，下面换种问法再练一次。`,
    };
  }

  const p = (item.prompt || '').trim();
  const id = (item.id || '').toLowerCase();

  if (subject === 'math') {
    if (/余几/.test(p)) {
      return { tag: '有余数除法', tip: '先找最接近被除数的商，余数一定要小于除数。' };
    }
    if (/\d+\/\d+/.test(p)) {
      return { tag: '分数通分与约分', tip: '先把分母通分再算分子，结果记得约成最简分数。' };
    }
    if (/%/.test(p)) {
      return { tag: '百分数转换关系', tip: '先分清已知整体还是部分，小数转百分数右移两位。' };
    }
    if (/x\s*\+/.test(p)) {
      return { tag: '方程移项步骤', tip: '等式两边先消去常数项，再除以未知数系数。' };
    }
    if (/周长|面积|体积|圆半径/.test(p)) {
      return { tag: '图形公式混淆', tip: '先区分周长、面积与体积公式，再代入长宽高或半径。' };
    }
    if (/米.*厘米|时.*分/.test(p)) {
      return { tag: '单位进率换算', tip: '记住 1 米 = 100 厘米、1 时 = 60 分，先换算大单位再相加。' };
    }
    if (/[∶:]/.test(p)) {
      return { tag: '比例基本性质', tip: '看前项扩大了几倍，后项也按相同倍数变化。' };
    }
    if (/[−-]/.test(p)) {
      return { tag: '退位计算步骤', tip: '个位不够减要向十位借 1，十位别忘先减 1 再算。' };
    }
    if (/[×÷]/.test(p) && /[+−-]/.test(p)) {
      return { tag: '运算顺序', tip: '先算乘除、再算加减，同一级从左往右算，算完再检查一下。' };
    }
    return { tag: '口算与检查', tip: '看清运算符号，一步一步认真算，算完再检查一下。' };
  }

  if (subject === 'chinese') {
    if (/声母|韵母|读音|多音字|拼/.test(p) || /initials|finals|pinyin|polyphone/.test(id)) {
      return { tag: '字音规则', tip: '读准声母、韵母和词语里的读音，注意平翘舌和多音字。' };
    }
    if (/诗|句|作者|朝代/.test(p) || /poem/.test(id)) {
      return { tag: '古诗理解', tip: '结合整句画面和关键字词来理解诗意，不只背单字。' };
    }
    if (/缩句|病句|修辞|描写|问题/.test(p) || /sentence|rhetorical|description/.test(id)) {
      return { tag: '句式与表达', tip: '先抓住句子的主要意思或关键词，再看用的是什么表达方式。' };
    }
    return { tag: '词义辨析', tip: '放进整句话里想想词语的意思，注意近义词的搭配。' };
  }

  // science
  if (/实验|两组|对比|暗箱|说明|条件|变化/.test(p)) {
    return { tag: '实验条件与推理', tip: '对比实验每次只能改一个条件，其余条件必须保持一样。' };
  }
  return { tag: '科学原理与现象', tip: '把生活现象和背后的科学道理连起来记。' };
}

/** 认识钟表题的错因诊断：按 entry.clock.skill 细分为「钟面认读」与「时间单位与经过时间」。 */
export function diagnoseClockCause(entry: ChoiceEntry): ErrorDiagnosis {
  const skill = entry.clock?.skill;
  if (skill === 'read-hour' || skill === 'read-half' || skill === 'hand-identify'
    || skill === 'read-five' || skill === 'read-minute' || skill === 'hour-hand-shift'
    || skill === 'pick-clock') {
    const tips: Record<string, string> = {
      'read-hour': '整时时长针总是指着 12，短针指着几就是几时。',
      'read-half': '半时时短针落在两个数中间，先读左边那个数，再看长针指着 6。',
      'hand-identify': '短而粗的是时针，细而长的是分针；分针走一大格是 5 分钟。',
      'read-five': '分针指着几，就用几乘 5 分钟，不要直接读成那个数字。',
      'read-minute': '分针从 12 起数小格，1 小格 1 分钟，一大格 5 分钟。',
      'hour-hand-shift': '快到时和刚过时，短针都在两个数之间，要读小的那个数。',
      'pick-clock': '看时间选钟面时，先看短针有没有跟着分针往前走，再核对长针指向的分钟。',
    };
    return { tag: '钟面认读', tip: tips[skill] || '先看短针在哪两个数之间，再看长针指着几。' };
  }
  if (skill === 'elapsed') {
    return { tag: '时间单位与经过时间', tip: '先把出发和到达都化成分钟再相减，跨整点时借 1 时 = 60 分。' };
  }
  if (skill === 'minute-second') {
    return { tag: '时间单位与经过时间', tip: '1 分 = 60 秒，按 60 进位换算，不要按 100 算。' };
  }
  if (skill === 'ampm') {
    return { tag: '时间单位与经过时间', tip: '下午和晚上的时刻加 12 时就是 24 时计时法，中午 12 时不变。' };
  }
  return { tag: '钟面认读', tip: '先看短针，再看长针。' };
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

function buildMathEntry(
  id: string,
  difficulty: ChoiceEntry['difficulty'],
  prompt: string,
  answer: number,
  errors: number[],
  explanation: string,
  format: (n: number) => string = String,
): ChoiceEntry {
  const pool = errors.concat([answer - 1, answer + 1, answer + 2, answer + 3, answer + 10]);
  const seen = new Set<string>([format(answer)]);
  const distractors: string[] = [];
  for (let i = 0; i < pool.length && distractors.length < 3; i++) {
    const v = pool[i];
    if (!Number.isFinite(v) || v < 0) continue;
    const f = format(v);
    if (seen.has(f)) continue;
    seen.add(f);
    distractors.push(f);
  }
  while (distractors.length < 3) {
    const fallback = format(answer + distractors.length + 4);
    if (!seen.has(fallback)) {
      seen.add(fallback);
      distractors.push(fallback);
    } else {
      distractors.push(String(Math.round(answer) + distractors.length + 11));
    }
  }
  return {
    id,
    difficulty,
    prompt,
    answer: format(answer),
    distractors: [distractors[0], distractors[1], distractors[2]],
    explanation,
  };
}

/** 根据数学错题题干生成同技能、不同数字的新变式题（非原题）。 */
export function generateMathVariant(orig: ChoiceEntry, seed = 17): ChoiceEntry | null {
  const p = orig.prompt.trim();
  const delta = (Math.abs(seed) % 3) + 1; // 1..3 稳定偏移，确保与原题数字不同
  const id = orig.id + '-var-' + delta;

  // 1. 简单整数/小数加减：a ± b = ?
  let m = p.match(/^(\d+)\s*([+−-])\s*(\d+)\s*=\s*\?$/);
  if (m) {
    const a = Number(m[1]);
    const op = m[2];
    const b = Number(m[3]);
    if (op === '+') {
      const na = a + delta;
      const nb = b + 1;
      const ans = na + nb;
      return buildMathEntry(id, orig.difficulty, `${na} + ${nb} = ?`, ans, [ans + 10, ans - 10, ans + 1], `再算一题：${na} + ${nb} = ${ans}。`);
    }
    // 退位减法保持个位借位特征
    const needBorrow = a % 10 < b % 10;
    const na = a + (needBorrow ? 10 : delta);
    const nb = needBorrow ? b : Math.max(1, b + 1);
    if (na > nb) {
      const ans = na - nb;
      return buildMathEntry(id, orig.difficulty, `${na} − ${nb} = ?`, ans, [ans + 10, ans - 10, ans + 2], `再算一题：${na} − ${nb} = ${ans}。`);
    }
  }

  // 2. 整数乘法：a × b = ?
  m = p.match(/^(\d+)\s*×\s*(\d+)\s*=\s*\?$/);
  if (m) {
    const na = Number(m[1]) + 1;
    const nb = Number(m[2]);
    const ans = na * nb;
    return buildMathEntry(id, orig.difficulty, `${na} × ${nb} = ?`, ans, [ans + nb, ans - nb, na + nb], `再算一题：${na} × ${nb} = ${ans}。`);
  }

  // 3. 整除：a ÷ b = ?
  m = p.match(/^(\d+)\s*÷\s*(\d+)\s*=\s*\?$/);
  if (m) {
    const b = Number(m[2]);
    const q = Math.round(Number(m[1]) / b);
    if (b > 1 && q * b === Number(m[1])) {
      const nq = q + delta;
      const na = nq * b;
      return buildMathEntry(id, orig.difficulty, `${na} ÷ ${b} = ?`, nq, [nq + 1, Math.max(1, nq - 1), nq + 2], `再算一题：${na} ÷ ${b} = ${nq}。`);
    }
  }

  // 4. 有余数除法：a ÷ b 余几？
  m = p.match(/^(\d+)\s*÷\s*(\d+)\s*余几[？?]$/);
  if (m) {
    const b = Number(m[2]);
    const q = Math.floor(Number(m[1]) / b) + 1;
    const r = (Number(m[1]) % b) === b - 1 ? 1 : (Number(m[1]) % b) + 1;
    const na = q * b + r;
    return buildMathEntry(id, orig.difficulty, `${na} ÷ ${b} 余几？`, r, [q, Math.max(0, b - r), r + 1], `再算一题：${b} × ${q} = ${b * q}，余 ${r}。`);
  }

  // 5. 未知加数：a + ? = c 或 ? + b = c
  m = p.match(/^(\d+)\s*\+\s*\?\s*=\s*(\d+)$/);
  if (m) {
    const na = Number(m[1]) + delta;
    const ans = Number(m[2]) - Number(m[1]) + 1;
    const nc = na + ans;
    return buildMathEntry(id, orig.difficulty, `${na} + ? = ${nc}`, ans, [na, ans + 2, Math.max(1, ans - 2)], `再算一题：${nc} − ${na} = ${ans}。`);
  }

  // 6. 长方形周长/面积
  m = p.match(/^长方形\s*(\d+)×(\d+)\s*的(周长|面积)$/);
  if (m) {
    const nl = Number(m[1]) + 1;
    const nw = Number(m[2]) + 1;
    if (m[3] === '周长') {
      const ans = 2 * (nl + nw);
      return buildMathEntry(id, orig.difficulty, `长方形 ${nl}×${nw} 的周长`, ans, [nl + nw, nl * nw, 2 * nl], `验算看看：（${nl} + ${nw}）× 2 = ${ans}。`);
    }
    const ans = nl * nw;
    return buildMathEntry(id, orig.difficulty, `长方形 ${nl}×${nw} 的面积`, ans, [2 * (nl + nw), nl + nw, ans + nl], `验算看看：${nl} × ${nw} = ${ans}。`);
  }

  // 7. 简易方程：ax + b = c
  m = p.match(/^(\d+)x\s*\+\s*(\d+)\s*=\s*(\d+)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]) + 1;
    const sol = Math.round((Number(m[3]) - Number(m[2])) / a) + 1;
    const c = a * sol + b;
    return buildMathEntry(id, orig.difficulty, `${a}x + ${b} = ${c}`, sol, [c - b, sol + 1, Math.max(1, sol - 1)], `验算看看：(${c} − ${b}) ÷ ${a} = ${sol}。`);
  }

  // 8. 单位换算：a米b厘米 / a时b分
  m = p.match(/^(\d+)米(\d+)厘米\s*=\s*\?厘米$/);
  if (m) {
    const nm = Number(m[1]) + 1;
    const ncm = (Number(m[2]) + 5) % 90 + 5;
    const ans = nm * 100 + ncm;
    return buildMathEntry(id, orig.difficulty, `${nm}米${ncm}厘米 = ?厘米`, ans, [nm * 10 + ncm, nm * 100, ans + 10], `验算看看：${nm}×100 + ${ncm} = ${ans} 厘米。`);
  }
  m = p.match(/^(\d+)时(\d+)分\s*=\s*\?分$/);
  if (m) {
    const nh = Number(m[1]) + 1;
    const nmin = (Number(m[2]) + 10) % 50 + 5;
    const ans = nh * 60 + nmin;
    return buildMathEntry(id, orig.difficulty, `${nh}时${nmin}分 = ?分`, ans, [nh * 100 + nmin, nh * 60, ans + 10], `验算看看：${nh}×60 + ${nmin} = ${ans} 分。`);
  }

  // 9. 分数加减：a/b ± 1/d = ?
  m = p.match(/^(\d+)\/(\d+)\s*([+−-])\s*1\/(\d+)\s*=\s*\?$/);
  if (m) {
    const numA = Number(m[1]);
    const b = Number(m[2]);
    const op = m[3];
    const d = Number(m[4]);
    const nd = d === 2 ? 3 : d + 1;
    const den = (b * nd) / gcd(b, nd);
    const left = numA * (den / b);
    const right = den / nd;
    const ans = op === '+' ? left + right : left - right;
    if (ans > 0) {
      const fmt = (v: number) => {
        const g = gcd(v, den);
        return g === den ? String(v / den) : `${v / g}/${den / g}`;
      };
      return buildMathEntry(
        id, orig.difficulty, `${numA}/${b} ${op} 1/${nd} = ?`, ans,
        [Math.max(1, ans - 1), ans + 1, ans + 2],
        `通分算算：${left}/${den} ${op} ${right}/${den} = ${fmt(ans)}。`,
        fmt,
      );
    }
  }

  return null;
}

function alternateEnglishMode(mode: QuestionMode): QuestionMode {
  if (mode === 'en2zh') return 'zh2en';
  if (mode === 'zh2en' || mode === 'listen' || mode === 'pic2en') return 'en2zh';
  return 'zh2en';
}

export function buildPostBattleVariants(opts: {
  battle: BattleParams;
  missedWords: readonly WordEntry[];
  missedChoices: readonly ChoiceEntry[];
  seed?: number;
  maxCount?: number;
  profile?: MasteryProfile;
}): VariantPracticeItem[] {
  const maxCount = Math.max(1, Math.min(2, opts.maxCount ?? 2));
  const rng = mulberry32(opts.seed ?? 20261218);
  const out: VariantPracticeItem[] = [];

  if (opts.battle.choicePack) {
    const pack = opts.battle.choicePack;
    const archiveKey = choiceArchiveKeys(opts.profile);
    const usedIds = new Set<string>();
    const picked = opts.missedChoices.slice(0, maxCount);
    for (let i = 0; i < picked.length; i++) {
      const orig = picked[i];
      let cause = diagnoseErrorCause(pack.subject, { prompt: orig.prompt, answer: orig.answer, id: orig.id });
      if (orig.clock) cause = diagnoseClockCause(orig);
      let variantEntry: ChoiceEntry | null = null;
      let variantNote = '';
      if (pack.subject === 'math') {
        if (orig.clock) {
          variantEntry = buildClockVariant(orig, (opts.seed ?? 17) + i * 37);
          if (variantEntry) {
            variantNote = (orig.clock.faces.length > 0 || orig.clock.optionFaces)
              ? '换个时间再练一题'
              : '同类题目再练一题';
          }
        } else {
          variantEntry = generateMathVariant(orig, (opts.seed ?? 17) + i);
          if (variantEntry && variantEntry.prompt !== orig.prompt) {
            variantNote = '换组数字再算一题';
          } else {
            variantEntry = null;
          }
        }
      }
      if (!variantEntry) {
        // 从同题包找一道不同题干的同难度/同错因题作为变式
        const candidates = pack.questions.filter(
          (q) => q.id !== orig.id && q.prompt !== orig.prompt && !usedIds.has(q.id),
        );
        const sameDiff = candidates.filter((q) => q.difficulty === orig.difficulty);
        const pool = sameDiff.length ? sameDiff : candidates;
        if (pool.length) {
          variantEntry = pool[Math.floor(rng() * pool.length)];
          usedIds.add(variantEntry.id);
          variantNote = '同类题目再练一题';
        }
      }
      const isVariant = Boolean(variantEntry);
      const target = variantEntry || orig;
      const question = makeChoiceQuestion(target, i, rng);
      out.push({
        originalKey: archiveKey(orig),
        originalLabel: orig.prompt,
        cause,
        isVariant,
        variantNote: isVariant ? variantNote : '这组只有这一题，再练一次加深印象',
        question,
        explanation: target.explanation || cause.tip,
      });
    }
    return out;
  }

  // 英语：对最多 1～2 个错词切换考法 + 重新洗干扰项，避免原题背选项位置
  const altMode = alternateEnglishMode(opts.battle.config.mode);
  const wordPool: WordEntry[] = opts.battle.words.slice();
  if (wordPool.length < 4) {
    const fallback = SAMPLE_LISTS[0]?.words || [];
    for (let i = 0; i < fallback.length; i++) wordPool.push(fallback[i]);
  }
  const deck = new QuestionDeck(wordPool, altMode, rng);
  const picked = opts.missedWords.slice(0, maxCount);
  for (let i = 0; i < picked.length; i++) {
    const w = picked[i];
    const cause = diagnoseErrorCause('english', { en: w.en, zh: w.zh, qmode: opts.battle.config.mode });
    const question = deck.forWord(w, i);
    out.push({
      originalKey: wordKey(w.en),
      originalLabel: `${w.en}（${w.zh}）`,
      cause,
      isVariant: true,
      variantNote: altMode === 'zh2en' ? '换个问法：看中文选英文' : '换个问法：看英文选中文',
      question,
      explanation: `「${w.en}」的意思是「${w.zh}」。`,
    });
  }
  return out;
}

/**
 * 记录战后变式修复结果：
 * - 只有真正的变式题（isVariant=true）且独立答对（passed=true，借助提示传 assisted）才计为修复；
 * - 同题背答案（isVariant=false）一律不计为修复；
 * - 修复后写入 vr 并设置/保留首次学会时间 fl，后续第 5～9 天可复验 L7。
 */
export function recordVariantRepair(
  store: MasteryStore,
  playerName: string,
  originalKey: string,
  causeTag: string,
  isVariant: boolean,
  passed: boolean | 'assisted',
  now = Date.now(),
  persist = true,
): VariantRepairResult {
  if (!isVariant) return { repaired: false, reason: 'same-question' };
  if (passed === 'assisted') return { repaired: false, reason: 'assisted' };
  if (!passed) return { repaired: false, reason: 'wrong' };
  const profile = ensureProfile(store, playerName, now);
  const item = profile.items[originalKey];
  if (!item) return { repaired: false, reason: 'missing-item' };
  item.vr = { at: now, cause: causeTag };
  if (item.fl === undefined) item.fl = now;
  // 变式通过后安排后续间隔复习，便于在 5～9 天窗口复验 L7，但不直接跳满档位
  item.b = Math.max(item.b, 1);
  item.d = dueAfterCorrect(item.b, now);
  item.l = now;
  profile.updatedAt = now;
  if (persist) saveMastery(store);
  return { repaired: true, reason: 'ok' };
}
