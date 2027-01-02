import { describe, expect, it } from 'vitest';
import { wordClip } from '../src/audio/word-clips';
import { CHOICE_PACKS, choicePackById } from '../src/data/choice-packs';
import { ENGLISH_CLOZE_PACK } from '../src/data/english-cloze';
import { ENGLISH_GRADE_LISTS } from '../src/data/english-grades';
import {
  ENGLISH_CHOICE_PACKS,
  ENGLISH_PHONICS_PACK,
  PHONICS_AUDIO_WORD,
} from '../src/data/english-phonics';
import { SAMPLE_LISTS } from '../src/data/samples';
import {
  PLACEMENT_TOTAL,
  answerPlacement,
  buildDefaultPlacementPool,
  createPlacement,
  recommendedPackFor,
  type PlacementGrade,
  type PlacementPoolByGrade,
  type PlacementQuestion,
} from '../src/core/learning/placement';
import type { ChoiceEntry, ChoiceSubject, Subject } from '../src/core/types';

const MAX_PROMPT_LEN = 48;
const MAX_OPTION_LEN = 20;

function normalizePrompt(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .replace(/[\s\u3000,?!，。？！、：:；;“”"'‘’（）()「」【】[\]—\-·]/g, '')
    .replace(/(^|[^\d])\.|(\.)(?!\d)/g, '$1');
}

function collectAllExistingChoiceIds(): Set<string> {
  const ids = new Set<string>();
  const subjects = Object.keys(CHOICE_PACKS) as ChoiceSubject[];
  for (const s of subjects) {
    const bucket = CHOICE_PACKS[s];
    for (const q of bucket.pack.questions) ids.add(q.id);
    for (const p of bucket.additionalPacks || []) {
      for (const q of p.questions) ids.add(q.id);
    }
  }
  return ids;
}

function countEnglishWords(sentence: string): number {
  const cleaned = sentence
    .replace(/___+/g, ' BLANK ')
    .replace(/[.,?!:;()"']/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(/\s+/).filter(Boolean).length;
}

function validateChoiceEntries(packId: string, entries: readonly ChoiceEntry[], existingIds: ReadonlySet<string>) {
  const localIds = new Set<string>();
  const prompts = new Set<string>();

  for (const q of entries) {
    expect(/^\d+$/.test(q.id), `${packId}#${q.id} 禁止裸数字 ID`).toBe(false);
    expect(localIds.has(q.id), `${packId} 重复 ID: ${q.id}`).toBe(false);
    expect(existingIds.has(q.id), `${packId}#${q.id} 与现有内置题库 ID 冲突`).toBe(false);
    localIds.add(q.id);

    const prompt = q.prompt.trim();
    const answer = q.answer.trim();
    expect(prompt.length, `${packId}#${q.id} 题干为空`).toBeGreaterThan(0);
    expect(prompt.length, `${packId}#${q.id} 题干超过 ${MAX_PROMPT_LEN} 字: ${prompt}`).toBeLessThanOrEqual(
      MAX_PROMPT_LEN,
    );

    const norm = normalizePrompt(prompt);
    expect(prompts.has(norm), `${packId}#${q.id} 重复题干: ${prompt}`).toBe(false);
    prompts.add(norm);

    expect(q.distractors, `${packId}#${q.id} 干扰项必须为 3 个`).toHaveLength(3);
    const opts = [answer, ...q.distractors.map(d => d.trim())];
    expect(new Set(opts).size, `${packId}#${q.id} 选项存在重复: ${opts.join('/')}`).toBe(4);
    for (const opt of opts) {
      expect(opt.length, `${packId}#${q.id} 选项为空`).toBeGreaterThan(0);
      expect(opt.length, `${packId}#${q.id} 选项超长: ${opt}`).toBeLessThanOrEqual(MAX_OPTION_LEN);
    }

    // 检查 option_length_anomaly（与 audit-lib.ts 同口径）
    const ansLen = answer.length;
    const dLens = q.distractors.map(d => d.trim().length);
    const maxDLen = Math.max(...dLens);
    const minDLen = Math.min(...dLens);
    expect(
      ansLen >= maxDLen * 2 && ansLen - maxDLen >= 3,
      `${packId}#${q.id} 正确答案显著过长: ${answer}`,
    ).toBe(false);
    expect(
      minDLen >= ansLen * 2 && minDLen - ansLen >= 3,
      `${packId}#${q.id} 正确答案显著过短: ${answer}`,
    ).toBe(false);

    // 必须有精准中文解析，且无解析与答案冲突
    const exp = (q.explanation || '').trim();
    expect(exp.length, `${packId}#${q.id} 缺少 explanation`).toBeGreaterThanOrEqual(6);
    if (answer.length >= 2 && !exp.includes(answer)) {
      const hitDist = q.distractors.find(d => d.trim().length >= 3 && exp.includes(d.trim()));
      expect(hitDist, `${packId}#${q.id} 解析提及干扰项但未含答案`).toBeUndefined();
    }
  }
}

describe('Q09 · 英语自然拼读 Phonics（72 题）', () => {
  const existingIds = collectAllExistingChoiceIds();

  it('元数据、题量、难度分布与 ID 规范完整合法', () => {
    expect(ENGLISH_PHONICS_PACK.id).toBe('builtin-english-phonics');
    expect(ENGLISH_PHONICS_PACK.subject).toBe('english');
    expect(ENGLISH_PHONICS_PACK.grade).toBe('小学');
    expect(ENGLISH_PHONICS_PACK.gradeRange).toBe('一～三年级');
    expect(ENGLISH_PHONICS_PACK.skillId).toBe('en.phonics');
    expect(ENGLISH_PHONICS_PACK.packGroup).toBe('special');
    expect(ENGLISH_PHONICS_PACK.builtin).toBe(true);
    expect(ENGLISH_CHOICE_PACKS.map(p => p.id)).toEqual([
      'builtin-english-phonics',
      'builtin-english-cloze',
    ]);

    expect(ENGLISH_PHONICS_PACK.questions).toHaveLength(72);
    const byDiff = { basic: 0, intermediate: 0, challenge: 0 };
    ENGLISH_PHONICS_PACK.questions.forEach((q, idx) => {
      expect(q.id).toBe(`en-phonics-${idx + 1}`);
      byDiff[q.difficulty] += 1;
    });
    expect(byDiff).toEqual({ basic: 24, intermediate: 24, challenge: 24 });

    validateChoiceEntries(ENGLISH_PHONICS_PACK.id, ENGLISH_PHONICS_PACK.questions, existingIds);
  });

  it('PHONICS_AUDIO_WORD 映射全部指向 src/assets/voice/ 中真实存在的离线 MP3', () => {
    const mappedIds = Object.keys(PHONICS_AUDIO_WORD);
    expect(mappedIds.length).toBe(72);
    for (const id of mappedIds) {
      const word = PHONICS_AUDIO_WORD[id].trim().toLowerCase();
      expect(Boolean(wordClip(word)), `${id} 映射语音词「${word}」在 src/assets/voice/ 中不存在`).toBe(true);
    }
  });
});

describe('Q09 · 英语句中选词 Cloze（96 题）', () => {
  const existingIds = collectAllExistingChoiceIds();
  const phonicsIds = new Set(ENGLISH_PHONICS_PACK.questions.map(q => q.id));

  it('元数据、题量、难度分布、ID 唯一性与内容质量全部达标', () => {
    expect(ENGLISH_CLOZE_PACK.id).toBe('builtin-english-cloze');
    expect(ENGLISH_CLOZE_PACK.subject).toBe('english');
    expect(ENGLISH_CLOZE_PACK.grade).toBe('小学');
    expect(ENGLISH_CLOZE_PACK.gradeRange).toBe('三～六年级');
    expect(ENGLISH_CLOZE_PACK.skillId).toBe('en.cloze');
    expect(ENGLISH_CLOZE_PACK.packGroup).toBe('special');
    expect(ENGLISH_CLOZE_PACK.builtin).toBe(true);

    expect(ENGLISH_CLOZE_PACK.questions).toHaveLength(96);
    const byDiff = { basic: 0, intermediate: 0, challenge: 0 };
    ENGLISH_CLOZE_PACK.questions.forEach((q, idx) => {
      expect(q.id).toBe(`en-cloze-${idx + 1}`);
      expect(phonicsIds.has(q.id)).toBe(false);
      byDiff[q.difficulty] += 1;
    });
    expect(byDiff).toEqual({ basic: 32, intermediate: 32, challenge: 32 });

    validateChoiceEntries(ENGLISH_CLOZE_PACK.id, ENGLISH_CLOZE_PACK.questions, existingIds);
  });

  it('全部句中选词题干含填空位且英文词数 ≤ 8 词，并覆盖高频不规则复数', () => {
    const answers = new Set<string>();
    for (const q of ENGLISH_CLOZE_PACK.questions) {
      expect(q.prompt.includes('___'), `${q.id} 缺少填空下划线 ___`).toBe(true);
      const blankCount = countEnglishWords(q.prompt);
      const filledCount = countEnglishWords(q.prompt.replace('___', q.answer));
      expect(blankCount, `${q.id} 题干超过 8 英文词 (${blankCount}): ${q.prompt}`).toBeLessThanOrEqual(8);
      expect(filledCount, `${q.id} 填入答案后超过 8 英文词 (${filledCount}): ${q.prompt}`).toBeLessThanOrEqual(8);
      answers.add(q.answer);
    }

    for (const irregular of ['men', 'women', 'feet', 'children', 'teeth', 'mice', 'sheep']) {
      expect(answers.has(irregular), `句中选词应覆盖不规则复数 ${irregular}`).toBe(true);
    }
  });
});

describe('Q09 · 5 题快速摸底定级引擎（placement.ts）', () => {
  const SUBJECTS: readonly Subject[] = ['english', 'math', 'chinese', 'science'];

  function runPattern(subject: Subject, initialGrade: number, pattern: readonly boolean[], seed = 1024) {
    const pool = buildDefaultPlacementPool(subject, seed);
    let state = createPlacement({ subject, initialGrade, seed, pool });
    const askedIds: string[] = [];
    for (let i = 0; i < pattern.length; i++) {
      expect(state.finished).toBe(false);
      expect(state.currentQuestion).not.toBeNull();
      const q = state.currentQuestion!;
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options[q.answerIndex]).toBe(q.answer);
      askedIds.push(q.id);
      const chosen = pattern[i] ? q.answerIndex : (q.answerIndex + 1) % 4;
      state = answerPlacement(state, chosen, pool);
    }
    return { state, askedIds };
  }

  it('覆盖四学科：全对升档、全错降档、交错稳档，且 5 题互不重复', () => {
    for (const subject of SUBJECTS) {
      const allRight = runPattern(subject, 3, [true, true, true, true, true], 42);
      expect(allRight.state.finished).toBe(true);
      expect(allRight.state.result).not.toBeNull();
      expect(new Set(allRight.askedIds).size).toBe(PLACEMENT_TOTAL);
      expect(allRight.state.result!.correctCount).toBe(5);
      expect(allRight.state.result!.total).toBe(5);
      expect(allRight.state.result!.recommendedGrade).toBeGreaterThan(3);
      expect(allRight.state.result!.recommendedGrade).toBe(6);
      expect(allRight.state.result!.recommendedDifficulty).toBe('challenge');
      expect(allRight.state.result!.recommendedAi).toBe('hard');

      const allWrong = runPattern(subject, 3, [false, false, false, false, false], 42);
      expect(allWrong.state.finished).toBe(true);
      expect(new Set(allWrong.askedIds).size).toBe(PLACEMENT_TOTAL);
      expect(allWrong.state.result!.correctCount).toBe(0);
      expect(allWrong.state.result!.recommendedGrade).toBeLessThan(3);
      expect(allWrong.state.result!.recommendedGrade).toBe(1);
      expect(allWrong.state.result!.recommendedDifficulty).toBe('basic');
      expect(allWrong.state.result!.recommendedAi).toBe('easy');

      const mixed = runPattern(subject, 3, [true, false, true, false, true], 42);
      expect(mixed.state.finished).toBe(true);
      expect(new Set(mixed.askedIds).size).toBe(PLACEMENT_TOTAL);
      expect(mixed.state.result!.correctCount).toBe(3);
      expect(mixed.state.level).toBe(3.5);
      expect(mixed.state.result!.recommendedGrade).toBeGreaterThanOrEqual(3);
      expect(mixed.state.result!.recommendedGrade).toBeLessThanOrEqual(4);
      expect(mixed.state.result!.recommendedAi).toBe('normal');
      expect(mixed.state.result!.summary.length).toBeGreaterThan(10);
    }
  });

  it('边界钳制在 [1, 6]，且连对加速 +0.5 档、单次升降为 0.5 半档', () => {
    const lowClamp = runPattern('math', 1, [false, false, false, false, false], 7);
    expect(lowClamp.state.level).toBe(1);
    expect(lowClamp.state.result!.recommendedGrade).toBe(1);

    const highClamp = runPattern('chinese', 6, [true, true, true, true, true], 7);
    expect(highClamp.state.level).toBe(6);
    expect(highClamp.state.result!.recommendedGrade).toBe(6);

    // 验证半档与连对加速轨迹：3.0 -> +0.5 (3.5) -> +1.0 (4.5) -> -0.5 (4.0) -> +0.5 (4.5) -> -0.5 (4.0)
    const trace = runPattern('english', 3, [true, true, false, true, false], 99);
    expect(trace.state.history.map(r => r.levelAfter)).toEqual([3.5, 4.5, 4.0, 4.5, 4.0]);

    // 结束后继续作答为幂等空操作
    const afterDone = answerPlacement(trace.state, 0);
    expect(afterDone).toBe(trace.state);
  });

  it('四学科 × 1～6 年级的推荐题包 ID 均真实存在于内置库中', () => {
    const builtinEnglishIds = new Set<string>([
      ...ENGLISH_GRADE_LISTS.map(l => l.id),
      ...SAMPLE_LISTS.map(l => l.id),
      ...ENGLISH_CHOICE_PACKS.map(p => p.id),
    ]);

    const grades: readonly PlacementGrade[] = [1, 2, 3, 4, 5, 6];
    for (const subject of SUBJECTS) {
      for (const grade of grades) {
        const rec = recommendedPackFor(subject, grade);
        expect(rec.id.startsWith('builtin-'), `${subject} G${grade} 推荐包应为内置包`).toBe(true);
        expect(rec.name.length).toBeGreaterThan(0);
        if (subject === 'english') {
          expect(builtinEnglishIds.has(rec.id), `英语推荐包 ${rec.id} 不在内置库中`).toBe(true);
        } else {
          const found = choicePackById(rec.id);
          expect(found, `${subject} 推荐包 ${rec.id} 在 choicePackById 中不存在`).not.toBeNull();
          expect(found!.subject).toBe(subject);
        }
      }
    }
  });

  it('支持自定义注入题池（纯函数确定性，不修改原状态）', () => {
    const makeQ = (grade: PlacementGrade, idx: number): PlacementQuestion => ({
      id: `custom-g${grade}-${idx}`,
      subject: 'math',
      grade,
      difficulty: grade <= 2 ? 'basic' : grade <= 4 ? 'intermediate' : 'challenge',
      prompt: `测试题 G${grade}-${idx}`,
      options: ['正确', '干扰1', '干扰2', '干扰3'],
      answerIndex: 0,
      answer: '正确',
    });
    const customPool: PlacementPoolByGrade = {
      1: [makeQ(1, 1), makeQ(1, 2)],
      2: [makeQ(2, 1), makeQ(2, 2)],
      3: [makeQ(3, 1), makeQ(3, 2)],
      4: [makeQ(4, 1), makeQ(4, 2)],
      5: [makeQ(5, 1), makeQ(5, 2)],
      6: [makeQ(6, 1), makeQ(6, 2)],
    };

    const s0 = createPlacement({ subject: 'math', initialGrade: 3, seed: 1, pool: customPool });
    const s1 = answerPlacement(s0, 0, customPool);
    expect(s0.step).toBe(0);
    expect(s0.history).toHaveLength(0);
    expect(s1.step).toBe(1);
    expect(s1.level).toBe(3.5);
    expect(s1.history).toHaveLength(1);
    expect(s1.currentQuestion!.id).not.toBe(s0.currentQuestion!.id);
  });

  it('英语摸底题的 audioText 不会剧透答案', () => {
    const pool = buildDefaultPlacementPool('english', 12345);
    const grades: readonly PlacementGrade[] = [1, 2, 3, 4, 5, 6];
    for (const g of grades) {
      for (const q of pool[g]) {
        if (!q.audioText) continue;
        // 若 audioText 存在，必须出现在题干中（如词译题或自然拼读参照词），不能仅等于正确答案
        expect(
          q.prompt.toLowerCase().includes(q.audioText.toLowerCase()),
          `${q.id} audioText=${q.audioText} 未出现在题干「${q.prompt}」中`,
        ).toBe(true);
      }
    }
  });
});
