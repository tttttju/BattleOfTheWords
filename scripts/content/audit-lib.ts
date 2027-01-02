import type { ChoiceEntry, ChoicePack, ChoiceSubject, WordList } from '../../src/core/types';
import { clockHourAngle, clockMinuteAngle, clockSecondAngle, formatClockTime, reverseClockFromAngles } from '../../src/core/questions/clock';
import { reverseComputeVisualMath, visualSpecFingerprint } from '../../src/core/questions/visual-math-verify';

export interface AuditIssue {
  severity: 'error' | 'warn' | 'info';
  kind:
    | 'duplicate_choice_id'
    | 'bare_numeric_choice_id'
    | 'duplicate_semantic'
    | 'option_length_anomaly'
    | 'absolute_wording'
    | 'explanation_missing'
    | 'explanation_mismatch'
    | 'math_mismatch'
    | 'math_unparsed'
    | 'clock_mismatch'
    | 'clock_unparsed'
    | 'visual_mismatch'
    | 'visual_unparsed'
    | 'pack_pool_too_small'
    | 'stem_char_leak'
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

export interface ClockAuditCheck {
  total: number;
  verified: number;
  mismatched: number;
  unparsed: number;
  bySkill: Record<string, number>;
  /** 分钟级覆盖：整时（小时值）、半时（小时值）、五分格（分钟值）、任意分钟（分钟值） */
  coverage: { hour: number[]; half: number[]; five: number[]; minute: number[] };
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
  clockAudit: ClockAuditCheck;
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
const STOP_HANZI = new Set(
  '的一是在不了有人这中大为上个国我以要他时来用们生到作地于出就分对成会可主发年动同工也能下过子说产种面而方后多定行学法所民得经十三之进着等部度家电力里如水化高自二理起小物现实加量都两体制机当使点从业本去把性好应开它合还因由其些然前外天政四日那社义事平形相全表间样与关各重新线内数正心反你明看原又么利比或但质气第向道命此变条只没结解问意建月公无系军很情者最立代想已通并提直题党程展五果料象员革位入常文总次品式活设及管特件长求老头基资边流路级少图山统接知较将组见计别她手角期根论运农指几九区强放决西被干做必战先回则任取据处队南给色光门即保治北造百规热领七海口东导器压志世金增争济阶油思术极交受联什认六共权收证改清己美再采转更单风切打白教速花带安场身车例真务具万每目至达走积示议声报斗完类八离华名确才科张信马节话米整空元况今集温传土许步群广石记需段研界拉林律叫且究观越织装影算低持音众书布复容儿须际商非验连断深难近矿千周委素技备半办青省列习响约支般史感劳便团往酸历市克何除消构府称太准精值号率族维划选标写存候毛亲快效斯院查江型眼王按格养易置派层片始却专状育厂京识适属圆包火住调满县局照参红细引听该铁价严哪项句词误错切贴当'.split(''),
);

export function detectStemCharLeak(prompt: string, answer: string, distractors: readonly string[]): string[] {
  const stemChars = new Set<string>();
  for (const ch of prompt) {
    if (/[\u4e00-\u9fff]/.test(ch) && !STOP_HANZI.has(ch)) stemChars.add(ch);
  }
  if (!stemChars.size) return [];
  const shared = (text: string): string[] => {
    const out: string[] = [];
    for (const ch of text) {
      if (stemChars.has(ch) && out.indexOf(ch) < 0) out.push(ch);
    }
    return out;
  };
  const ansShared = shared(answer);
  if (!ansShared.length) return [];
  for (const d of distractors) {
    if (shared(d).length > 0) return [];
  }
  return ansShared;
}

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

// 认识钟表：文字题（无钟面）的独立答案表，与题库生成器分开维护，用于审计比对。
const CLOCK_TEXT_FACT_ANSWERS: Readonly<Record<string, string>> = {
  '钟面上，短针叫什么？': '时针',
  '钟面上，长针叫什么？': '分针',
  '分针走一大格是多少分钟？': '5分钟',
  '分针走一圈是多少分钟？': '60分钟',
  '时针走一大格是多少小时？': '1小时',
  '钟面上一共有多少个大格？': '12个',
  '钟面上一共有多少个小格？': '60个',
  '分针走一小格是多少分钟？': '1分钟',
  '一天里，时针转几圈？': '2圈',
  '时针走一圈是多少小时？': '12小时',
  '小明上午 8 时上学，钟面短针指着几？': '指着8',
  '6 时整，钟面上两针在哪里？': '时针指6，分针指12',
  '中午 12 时，钟面上两针指着哪里？': '两针都指12',
  '9 时整，分针指着几？': '指着12',
  '钟面上最细最长、走得最快的是哪根针？': '秒针',
  '过了 1 小时，钟面上的针会怎样？': '时针走一大格',
};

/**
 * 认识钟表题独立反算：
 * 有钟面 → 从钟面数据算指针角度再反算时刻（双钟面算经过分钟）；
 * 无钟面 → 按题干模板/事实表核算。返回 null 表示无法自动核验。
 */
export function reverseComputeClock(entry: ChoiceEntry): string | null {
  const clock = entry.clock;
  if (!clock) return null;
  if (clock.optionFaces) {
    const promptMatch = entry.prompt.match(/「([^」]+)」/);
    if (!promptMatch) return null;
    const targetTime = promptMatch[1];
    const opts = [entry.answer, ...entry.distractors];
    const matched: string[] = [];
    for (const opt of opts) {
      const face = clock.optionFaces[opt];
      if (!face) return null;
      const reversed = reverseClockFromAngles(
        clockHourAngle(face.hour, face.minute, Boolean(face.snapHour)),
        clockMinuteAngle(face.minute),
      );
      if (reversed && formatClockTime(reversed.hour, reversed.minute) === targetTime) {
        matched.push(opt);
      }
    }
    if (matched.length !== 1) return null;
    return matched[0];
  }
  if (clock.faces.length === 0) {
    const p = entry.prompt.trim();
    let m = p.match(/^(\d+)分 = \?秒$/);
    if (m) return `${Number(m[1]) * 60}秒`;
    m = p.match(/^(\d+)分(\d+)秒 = \?秒$/);
    if (m) return `${Number(m[1]) * 60 + Number(m[2])}秒`;
    m = p.match(/^(?:下午|晚上) (\d+) 时用 24 时计时法怎么表示？$/);
    if (m) return `${Number(m[1]) + 12}时`;
    m = p.match(/^(?:下午|晚上) (\d+) 时 (\d+) 分用 24 时计时法怎么表示？$/);
    if (m) return `${Number(m[1]) + 12}时${m[2]}分`;
    return CLOCK_TEXT_FACT_ANSWERS[p] || null;
  }
  const times: { hour: number; minute: number; second?: number }[] = [];
  for (const face of clock.faces) {
    const reversed = reverseClockFromAngles(
      clockHourAngle(face.hour, face.minute),
      clockMinuteAngle(face.minute),
      face.second !== undefined ? clockSecondAngle(face.second) : undefined,
    );
    if (!reversed) return null;
    times.push(reversed);
  }
  if (times.length === 1) return formatClockTime(times[0].hour, times[0].minute, times[0].second);
  if (times.length === 2) {
    let duration = (times[1].hour * 60 + times[1].minute) - (times[0].hour * 60 + times[0].minute);
    if (duration < 0) duration += 12 * 60;
    return `${duration}分钟`;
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
  const clockAudit: ClockAuditCheck = {
    total: 0, verified: 0, mismatched: 0, unparsed: 0, bySkill: {},
    coverage: { hour: [], half: [], five: [], minute: [] },
  };
  const coverageSets = { hour: new Set<number>(), half: new Set<number>(), five: new Set<number>(), minute: new Set<number>() };

  const promptSeen = new Map<string, { subject: ChoiceSubject; packId: string; itemId: string; prompt: string }>();
  const globalChoiceIdSeen = new Map<string, { subject: ChoiceSubject; packId: string; packName: string }>();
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
    const hasSpecificGrade = Boolean(studyMeta?.grade) || Boolean(pack.gradeRange) || /[一二三四五六]年级/.test(pack.name);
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
    const hasSkillTag = Boolean(studyMeta?.topic) || Boolean(pack.skillId) || Boolean(pack.unit);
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
    if (pack.questions.length < 20) {
      addIssue({
        severity: 'warn',
        kind: 'pack_pool_too_small',
        subject: pack.subject,
        packId: pack.id,
        packName: pack.name,
        itemId: '*',
        detail: `题包总题量(${pack.questions.length})少于 20 题，存在单局高频重复风险`,
      });
    }

    for (const q of pack.questions) {
      if (/^\d+$/.test(q.id.trim())) {
        addIssue({
          severity: 'error',
          kind: 'bare_numeric_choice_id',
          subject: pack.subject,
          packId: pack.id,
          packName: pack.name,
          itemId: q.id,
          detail: `禁止内置四选一题使用裸数字 ID「${q.id}」，须带学科/题包命名空间前缀`,
        });
      }
      const prevId = globalChoiceIdSeen.get(q.id);
      if (prevId) {
        addIssue({
          severity: 'error',
          kind: 'duplicate_choice_id',
          subject: pack.subject,
          packId: pack.id,
          packName: pack.name,
          itemId: q.id,
          detail: `跨题包重复四选一 ID「${q.id}」，首次出现于 ${prevId.packId} (${prevId.packName})`,
        });
      } else {
        globalChoiceIdSeen.set(q.id, { subject: pack.subject, packId: pack.id, packName: pack.name });
      }

      const normPrompt = normalizeText(q.prompt);
      // 钟面题与可视化数学题按「图形数据 + 题干」判重，避免不同图形共用同句题干被误报
      const dupIdentity = q.clock && q.clock.faces.length
        ? 'clock:' + q.clock.faces.map(f => `${f.hour}:${f.minute}${f.second !== undefined ? ':' + f.second : ''}${f.minuteTicks ? 't' : ''}${f.caption ? '@' + f.caption : ''}`).join('|') + '|' + normPrompt
        : q.visual
          ? 'visual:' + visualSpecFingerprint(q.visual) + '|' + normPrompt
          : normPrompt;
      const dupKey = `${pack.subject}:${dupIdentity}`;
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

      // 语文/科学：检测题干实词向正确答案单向泄露（三个干扰项均不含该字）
      if (pack.subject === 'science' || pack.subject === 'chinese') {
        const leaked = detectStemCharLeak(q.prompt, q.answer, q.distractors);
        if (leaked.length > 0 && /AABB|叠词|仿写|照样子|变成/.test(q.prompt + (pack.name || ''))) {
          addIssue({
            severity: 'warn',
            kind: 'stem_char_leak',
            subject: pack.subject,
            packId: pack.id,
            packName: pack.name,
            itemId: q.id,
            detail: `题干与正确答案共享实词「${leaked.join('、')}」而三项干扰项均不含，存在一眼秒杀泄露：“${q.prompt}” → “${q.answer}”`,
          });
        }
      }

      // 数学题独立反算答案（认识钟表题走钟面角度反算，Q08 可视化题走 visual 反算）
      if (pack.subject === 'math') {
        mathReverse.total += 1;
        if (q.visual) {
          const expected = reverseComputeVisualMath(q);
          if (!expected) {
            mathReverse.unparsed += 1;
            addIssue({
              severity: 'info',
              kind: 'visual_unparsed',
              subject: 'math',
              packId: pack.id,
              packName: pack.name,
              itemId: q.id,
              detail: `可视化数学题未能自动反算：“${q.prompt}”`,
            });
          } else if (q.answer.trim() === expected) {
            mathReverse.verified += 1;
          } else {
            mathReverse.mismatched += 1;
            addIssue({
              severity: 'error',
              kind: 'visual_mismatch',
              subject: 'math',
              packId: pack.id,
              packName: pack.name,
              itemId: q.id,
              detail: `可视化数学题反算不一致：标注「${q.answer}」，反算「${expected}」`,
            });
          }
        } else if (q.clock) {
          clockAudit.total += 1;
          const skill = q.clock.skill;
          clockAudit.bySkill[skill] = (clockAudit.bySkill[skill] || 0) + 1;
          if (q.clock.faces.length) {
            const face = q.clock.faces[0];
            if (skill === 'read-hour') coverageSets.hour.add(face.hour);
            else if (skill === 'read-half') coverageSets.half.add(face.hour);
            else if (skill === 'read-five') coverageSets.five.add(face.minute);
            else if (skill === 'read-minute') coverageSets.minute.add(face.minute);
          }
          const expected = reverseComputeClock(q);
          if (!expected) {
            clockAudit.unparsed += 1;
            mathReverse.unparsed += 1;
            addIssue({
              severity: 'info',
              kind: 'clock_unparsed',
              subject: 'math',
              packId: pack.id,
              packName: pack.name,
              itemId: q.id,
              detail: `钟表题未能自动反算：“${q.prompt}”`,
            });
          } else if (q.answer.trim() === expected) {
            clockAudit.verified += 1;
            mathReverse.verified += 1;
          } else {
            clockAudit.mismatched += 1;
            mathReverse.mismatched += 1;
            addIssue({
              severity: 'error',
              kind: 'clock_mismatch',
              subject: 'math',
              packId: pack.id,
              packName: pack.name,
              itemId: q.id,
              detail: `钟面反算不一致：“${q.prompt}” 标注答案=${q.answer}，反算=${expected}`,
            });
          }
        } else {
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

  // 钟表题抽检：从专题包与年级目录中确定性抽取 30 题钟面题供双人目检（重点：时针偏移、小格清晰）
  const clockCandidates: { pack: ChoicePack; q: ChoiceEntry }[] = [];
  for (const pack of input.choicePacks) {
    for (const q of pack.questions) {
      if (q.clock && (q.clock.faces.length > 0 || q.clock.optionFaces)) clockCandidates.push({ pack, q });
    }
  }
  clockCandidates.sort((a, b) => hashSeed(`${a.pack.id}:${a.q.id}`) - hashSeed(`${b.pack.id}:${b.q.id}`));
  let clockPicked = 0;
  for (const { pack, q } of clockCandidates) {
    if (clockPicked >= 30) break;
    if (addedReviewKeys.has(`${pack.id}#${q.id}`)) continue;
    addReviewRow(pack, q, '钟面几何目检（时针偏移/小格清晰）');
    clockPicked += 1;
  }

  clockAudit.coverage = {
    hour: Array.from(coverageSets.hour).sort((a, b) => a - b),
    half: Array.from(coverageSets.half).sort((a, b) => a - b),
    five: Array.from(coverageSets.five).sort((a, b) => a - b),
    minute: Array.from(coverageSets.minute).sort((a, b) => a - b),
  };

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
    clockAudit,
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
    `| 认识钟表（含在数学内） | ${report.clockAudit.total} 题 | 钟面角度反算/文字模板通过 ${report.clockAudit.verified}/${report.clockAudit.total}，错误 ${report.clockAudit.mismatched}，未覆盖 ${report.clockAudit.unparsed}；整时小时覆盖 ${report.clockAudit.coverage.hour.join('、') || '—'}；半时 ${report.clockAudit.coverage.half.join('、') || '—'}；五分格分钟 ${report.clockAudit.coverage.five.join('、') || '—'}；任意分钟 ${report.clockAudit.coverage.minute.length} 个 |`,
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
    `| 跨包重复题号 (\`duplicate_choice_id\`) | ${report.issueCounts.duplicate_choice_id || 0} | error | 阻塞级：内置四选一题号全局必须唯一 |`,
    `| 裸数字题号 (\`bare_numeric_choice_id\`) | ${report.issueCounts.bare_numeric_choice_id || 0} | error | 阻塞级：禁止内置四选一题使用纯数字 ID |`,
    `| 数学答案反算不一致 (\`math_mismatch\`) | ${report.issueCounts.math_mismatch || 0} | error | 阻塞级：标注答案与独立算式反算结果不同 |`,
    `| 钟面反算不一致 (\`clock_mismatch\`) | ${report.issueCounts.clock_mismatch || 0} | error | 阻塞级：钟面角度反算时刻与标注答案不同 |`,
    `| 可视化数学反算不一致 (\`visual_mismatch\`) | ${report.issueCounts.visual_mismatch || 0} | error | 阻塞级：SVG 可视化数学题反算结果与标注答案不同 |`,
    `| 钟表题未覆盖反算 (\`clock_unparsed\`) | ${report.issueCounts.clock_unparsed || 0} | info | 钟表文字题未命中反算模板或事实表 |`,
    `| 题池容量过小 (\`pack_pool_too_small\`) | ${report.issueCounts.pack_pool_too_small || 0} | warn | 题包总题量低于 20 题 |`,
    `| 题干词根泄露 (\`stem_char_leak\`) | ${report.issueCounts.stem_char_leak || 0} | warn | 叠词/仿写等题型题干实词单向泄露至正确答案 |`,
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
  const clockReview = report.reviewChecklist.filter((r) => r.sampleReason.includes('钟面')).length;
  lines.push('## 7. 语文、科学与钟面人工双人抽检表', '');
  lines.push(`已生成 [content-review-checklist.csv](content-review-checklist.csv)，共 **${report.reviewChecklist.length} 题**（语文 ${cnReview} 题、科学 ${sciReview} 题、钟面 ${clockReview} 题），包含所有自动标疑题以及按题包/难度分层的确定性抽检样本（每包 ≥10% 且至少 3 题）；钟面题重点目检时针偏移与小格清晰。`, '');

  return lines.join('\n');
}
