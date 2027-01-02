import { describe, expect, it } from 'vitest';
import { auditContent } from '../scripts/content/audit-lib';
import { studyGradesFor } from '../src/data/choice-packs';
import { firstGrade, secondGrade } from '../src/data/chinese-grades-lower';
import { thirdGrade, fourthGrade } from '../src/data/chinese-grades-middle';
import { fifthGrade, sixthGrade } from '../src/data/chinese-grades-upper';
import type { ChoiceEntry, ChoicePack } from '../src/core/types';
import type { StudyTopicDefinition } from '../src/data/study-catalog';

const CJK_RE = /[\u4e00-\u9fff]/;

/** 常见虚词与提问模板字，不视为泄露答案的实词汉字。 */
const STEM_LEAK_STOP_CHARS = new Set(
  '的了着过是在有和与或把被让给向从到对为以而但就也都还又再很最更不没无个只每这那哪谁什怎几么吗呢吧啊呀哦嗯请要能会可以应该'.split(''),
);

/** 合法在题干中直接引用目标字/标点/结构或做整句信息提取的题型，不计为 stem_char_leak。 */
export const STEM_LEAK_EXEMPT_TOPICS = new Set<string>([
  'initials',
  'finals',
  'tones',
  'strokes',
  'opposites',
  'character-structure',
  'polyphones',
  'end-marks',
  'semantic-radicals',
  'sentence-types',
  'sentence-facts',
  'sentence-core',
  'logical-connectors',
  'sentence-errors',
  'explanation-methods',
  'punctuation-functions',
]);

export interface StemCharLeakResult {
  leaked: boolean;
  exempt: boolean;
  sharedChars: string[];
  answerShareCount: number;
  distractorShareCounts: number[];
}

function extractContentCjk(text: string): Set<string> {
  const out = new Set<string>();
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (CJK_RE.test(ch) && !STEM_LEAK_STOP_CHARS.has(ch)) {
      out.add(ch);
    }
  }
  return out;
}

/**
 * 检测「题干实词汉字泄露（stem_char_leak）」：
 * 当题干与正确答案共享 >= 1 个实词汉字，而 3 个干扰项与题干的实词汉字共享数均为 0 时标为泄露。
 */
export function detectStemCharLeak(
  entry: Pick<ChoiceEntry, 'prompt' | 'answer' | 'distractors'>,
  options?: { topicId?: string },
): StemCharLeakResult {
  const exempt = Boolean(options?.topicId && STEM_LEAK_EXEMPT_TOPICS.has(options.topicId));
  const promptChars = extractContentCjk(entry.prompt);
  const answerChars = extractContentCjk(entry.answer);
  const sharedChars: string[] = [];
  answerChars.forEach((ch) => {
    if (promptChars.has(ch)) sharedChars.push(ch);
  });
  const distractorShareCounts = entry.distractors.map((d) => {
    const dChars = extractContentCjk(d);
    let count = 0;
    dChars.forEach((ch) => {
      if (promptChars.has(ch)) count += 1;
    });
    return count;
  });
  const answerShareCount = sharedChars.length;
  const leaked = !exempt && answerShareCount >= 1 && distractorShareCounts.every((n) => n === 0);
  return {
    leaked,
    exempt,
    sharedChars,
    answerShareCount,
    distractorShareCounts,
  };
}

function collectTopics(): Map<string, StudyTopicDefinition> {
  const map = new Map<string, StudyTopicDefinition>();
  const allGrades = [firstGrade, secondGrade, thirdGrade, fourthGrade, fifthGrade, sixthGrade];
  for (const grade of allGrades) {
    for (const t of [...grade.upper, ...grade.lower]) {
      map.set(t.id, t);
    }
  }
  return map;
}

function allGradeChinesePacks(): ChoicePack[] {
  return studyGradesFor('chinese').map((g) => g.pack);
}

describe('Q05 语文五类重灾区重写与防泄露质量门禁', () => {
  const topics = collectTopics();

  it('detectStemCharLeak 算法能准确检出字面泄露并放行同词根/近扰/豁免题型', () => {
    // 旧 AABB 泄露：题干含「整齐」，仅正确答案含「整」「齐」
    const oldAabb = detectStemCharLeak({
      prompt: '把「整齐」按AABB式重叠。',
      answer: '整整齐齐',
      distractors: ['干干净净', '明明白白', '清清楚楚'],
    });
    expect(oldAabb.leaked).toBe(true);
    expect(oldAabb.sharedChars).toEqual(['整', '齐']);

    // 重写后同词根 AABB：四个选项共享相同词根，0 泄露
    const newAabb = detectStemCharLeak({
      prompt: '把「整齐」变成AABB式词语，正确的是？',
      answer: '整整齐齐',
      distractors: ['整齐整齐', '整整齐', '整齐齐整'],
    });
    expect(newAabb.leaked).toBe(false);
    expect(newAabb.distractorShareCounts).toEqual([2, 2, 2]);

    // 旧近义词泄露：「寻找」→「寻觅」共享「寻」，三干扰项全无
    const oldSyn = detectStemCharLeak({
      prompt: '「寻找」的近义词是？',
      answer: '寻觅',
      distractors: ['放下', '赶走', '躲开'],
    });
    expect(oldSyn.leaked).toBe(true);

    // 重写后近义词：同字近扰项消除泄露
    const newSynShared = detectStemCharLeak({
      prompt: '「安静」的近义词是？',
      answer: '宁静',
      distractors: ['冷静', '静止', '平缓'],
    });
    expect(newSynShared.leaked).toBe(false);

    // 无共享字近义词：0 泄露
    const newSynDisjoint = detectStemCharLeak({
      prompt: '「美丽」的近义词是？',
      answer: '漂亮',
      distractors: ['鲜艳', '整洁', '大方'],
    });
    expect(newSynDisjoint.leaked).toBe(false);

    // 豁免题型放行
    const exemptRes = detectStemCharLeak(
      {
        prompt: '「围」是什么结构？',
        answer: '全包围',
        distractors: ['左右', '上下', '独体'],
      },
      { topicId: 'character-structure' },
    );
    expect(exemptRes.exempt).toBe(true);
    expect(exemptRes.leaked).toBe(false);
  });

  it('二上 · 音序查字（44 题）：题干纯汉字禁现拼音、大写字母干扰有效、0 泄露', () => {
    const t = topics.get('dictionary-initial')!;
    expect(t).toBeDefined();
    expect(t.questions.length).toBeGreaterThanOrEqual(44);
    const seenChars = new Set<string>();
    for (const q of t.questions) {
      expect(/[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(q.prompt), `题干禁现拼音: ${q.prompt}`).toBe(false);
      const m = q.prompt.match(/「([\u4e00-\u9fff])」/);
      expect(m, `题干需给出单个汉字: ${q.prompt}`).toBeTruthy();
      seenChars.add(m![1]);
      for (const opt of [q.answer, ...q.distractors]) {
        expect(/^[A-Z]$/.test(opt), `选项需为单个大写字母: ${opt}`).toBe(true);
      }
      expect(q.explanation || '', q.prompt).toContain(q.answer);
      expect(/[a-zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+/.test(q.explanation || ''), `解析需注明读音: ${q.prompt}`).toBe(true);
      expect(detectStemCharLeak(q).leaked, q.prompt).toBe(false);
    }
    expect(seenChars.size).toBe(t.questions.length);
  });

  it('三上 · AABB 式词语（44 题）：全部为同词根错误叠法，禁用无关词根、0 泄露', () => {
    const t = topics.get('aabb-words')!;
    expect(t).toBeDefined();
    expect(t.questions.length).toBeGreaterThanOrEqual(44);
    for (const q of t.questions) {
      const m = q.prompt.match(/「([\u4e00-\u9fff]{2})」/);
      expect(m, `题干需含两字词根: ${q.prompt}`).toBeTruthy();
      const [a, b] = [m![1][0], m![1][1]];
      expect(a, q.prompt).not.toBe(b);
      expect(q.answer, q.prompt).toBe(`${a}${a}${b}${b}`);
      const allowed = new Set([a, b]);
      for (const d of q.distractors) {
        const chars = Array.from(d);
        expect(chars.every((ch) => allowed.has(ch)), `干扰项禁用无关词根: ${q.prompt} -> ${d}`).toBe(true);
        expect(d.includes(a) && d.includes(b), `干扰项应保留原词根两字: ${q.prompt} -> ${d}`).toBe(true);
        expect(d, `干扰项不能是合法 AABB/BBAA: ${d}`).not.toBe(`${a}${a}${b}${b}`);
        expect(d, `干扰项不能是合法 BBAA: ${d}`).not.toBe(`${b}${b}${a}${a}`);
      }
      expect(detectStemCharLeak(q).leaked, q.prompt).toBe(false);
    }
  });

  it('三上 · 近义词（44 题）：禁用明显反义词，0 泄露', () => {
    const t = topics.get('synonyms')!;
    expect(t).toBeDefined();
    expect(t.questions.length).toBeGreaterThanOrEqual(44);
    const obviousAntonyms: ReadonlyArray<[string, string]> = [
      ['美丽', '丑陋'], ['简单', '复杂'], ['勇敢', '胆小'], ['勇敢', '害羞'],
      ['准确', '马虎'], ['赞美', '批评'], ['愉快', '烦恼'], ['仔细', '粗心'],
      ['安静', '喧闹'], ['清楚', '模糊'], ['快乐', '悲伤'], ['快乐', '难过'],
      ['保护', '破坏'], ['希望', '失望'], ['困难', '轻松'], ['困难', '顺利'],
      ['谦虚', '骄傲'], ['谦虚', '傲慢'], ['锋利', '迟钝'], ['宽阔', '狭窄'],
      ['茂密', '稀疏'], ['欣赏', '讨厌'], ['感激', '怨恨'], ['诚实', '虚伪'],
      ['聪明', '愚蠢'], ['聪明', '笨拙'], ['镇静', '慌张'], ['鼓励', '打击'],
      ['熟悉', '陌生'], ['熟悉', '生疏'], ['赞叹', '批评'], ['炎热', '寒冷'],
    ];
    for (const q of t.questions) {
      const m = q.prompt.match(/「([\u4e00-\u9fff]{2})」/);
      expect(m, q.prompt).toBeTruthy();
      const target = m![1];
      for (const opt of [q.answer, ...q.distractors]) {
        expect(/^[\u4e00-\u9fff]{2}$/.test(opt), `选项需为两字词: ${opt}`).toBe(true);
      }
      for (const [w1, w2] of obviousAntonyms) {
        if (target === w1) {
          expect(q.distractors, `禁止明显反义词 ${w2} 出现在「${w1}」干扰项中`).not.toContain(w2);
        }
      }
      expect(detectStemCharLeak(q).leaked, `近义词发生字面泄露: ${q.prompt} -> ${q.answer}`).toBe(false);
    }
  });

  it('六下 · 表达得体（44 题）：删除漫画反派台词、长度均衡、0 泄露', () => {
    const t = topics.get('appropriate-expression')!;
    expect(t).toBeDefined();
    expect(t.questions.length).toBeGreaterThanOrEqual(44);
    const villainRe = /(滚开|滚到|滚下来|你真蠢|真讨厌|我不听|没素质|你根本不懂|我命令你|必须道歉|太丑了|活该|闭嘴|长眼睛没有|私吞|肯定有毒|你长眼睛)/;
    for (const q of t.questions) {
      const opts = [q.answer, ...q.distractors];
      for (const opt of opts) {
        expect(villainRe.test(opt), `存在漫画式无礼反派台词: ${opt}`).toBe(false);
        expect(opt.length, `选项超长: ${opt}`).toBeLessThanOrEqual(14);
      }
      const lens = opts.map((o) => o.trim().length);
      expect(Math.max(...lens) / Math.min(...lens), `选项长度不均衡: ${q.prompt}`).toBeLessThan(1.6);
      expect(detectStemCharLeak(q).leaked, `表达得体发生字面泄露: ${q.prompt} -> ${q.answer}`).toBe(false);
    }
  });

  it('六下 · 观点与论据（44 题）：删除无关胡言乱语、长度均衡、0 泄露', () => {
    const t = topics.get('argument-evidence')!;
    expect(t).toBeDefined();
    expect(t.questions.length).toBeGreaterThanOrEqual(44);
    const nonsenseRe = /(书包是蓝色的|闹钟是绿色的|这根绳子是黄的|操场上有人散步|标牌是用木头做|花盆是陶瓷做成|彩笔一共十二种色|围裙印着格子图案|图书馆离我家很近|我买了一支新钢笔)/;
    for (const q of t.questions) {
      const opts = [q.answer, ...q.distractors];
      for (const opt of opts) {
        expect(nonsenseRe.test(opt), `存在无关胡扯干扰项: ${opt}`).toBe(false);
        expect(opt.length, `选项超长: ${opt}`).toBeLessThanOrEqual(14);
      }
      const lens = opts.map((o) => o.trim().length);
      expect(Math.max(...lens) / Math.min(...lens), `选项长度不均衡: ${q.prompt}`).toBeLessThan(1.6);
      expect(detectStemCharLeak(q).leaked, `观点与论据发生字面泄露: ${q.prompt} -> ${q.answer}`).toBe(false);
    }
  });

  it('全量三个语文年级文件通过内容审计门禁（0 重复语义 / 0 长度异常 / 0 缺解析 / 0 解析冲突 / 长度合标）', () => {
    const packs = allGradeChinesePacks();
    expect(packs).toHaveLength(6);

    const report = auditContent({
      choicePacks: packs,
      englishLists: [],
      voiceClipKeys: new Set(),
      wordPicKeys: new Set(),
    });

    expect(report.issueCounts.duplicate_choice_id || 0).toBe(0);
    expect(report.issueCounts.bare_numeric_choice_id || 0).toBe(0);
    expect(report.issueCounts.duplicate_semantic || 0).toBe(0);
    expect(report.issueCounts.option_length_anomaly || 0).toBe(0);
    expect(report.issueCounts.explanation_missing || 0).toBe(0);
    expect(report.issueCounts.explanation_mismatch || 0).toBe(0);

    for (const pack of packs) {
      for (const q of pack.questions) {
        expect(q.prompt.trim().length, q.prompt).toBeLessThanOrEqual(48);
        expect(q.explanation?.trim(), q.prompt).toBeTruthy();
        const opts = [q.answer, ...q.distractors].map((o) => o.trim());
        expect(new Set(opts).size, q.prompt).toBe(4);
        for (const opt of opts) {
          expect(opt.length, `${q.prompt} -> ${opt}`).toBeGreaterThan(0);
          expect(opt.length, `${q.prompt} -> ${opt}`).toBeLessThanOrEqual(20);
        }
      }
    }

    // 顺带守护同样易出现局部照抄泄露的动词/量词/形近字题型
    for (const guardedId of ['action-verbs', 'measure-words', 'similar-characters']) {
      const t = topics.get(guardedId)!;
      expect(t, guardedId).toBeDefined();
      for (const q of t.questions) {
        expect(detectStemCharLeak(q, { topicId: guardedId }).leaked, `${guardedId}: ${q.prompt} -> ${q.answer}`).toBe(false);
      }
    }
  });
});
