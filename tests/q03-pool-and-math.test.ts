import { describe, expect, it } from 'vitest';
import { auditContent } from '../scripts/content/audit-lib';
import { ChoiceDeck } from '../src/core/questions/choice-questions';
import { mulberry32 } from '../src/core/rng';
import type { ChoiceDifficulty, ChoiceEntry, ChoicePack, ChoiceSubject, ItemSelector } from '../src/core/types';
import { CHINESE_PACK } from '../src/data/chinese';
import {
  CHOICE_PACKS,
  MIN_PLAYABLE_POOL,
  TARGET_PLAYABLE_POOL,
  choicePackById,
  choicePackFor,
  selectPlayableQuestions,
  studyForPack,
} from '../src/data/choice-packs';
import { CLOCK_PACK } from '../src/data/clock-questions';
import { MATH_PACK } from '../src/data/math';
import { MATH_STUDY_GRADES } from '../src/data/math-grade-packs';
import { ADD_SUB_PACK, MUL_DIV_PACK } from '../src/data/math-packs';

function makeSyntheticEntries(counts: Record<ChoiceDifficulty, number>): ChoiceEntry[] {
  const out: ChoiceEntry[] = [];
  for (const level of ['basic', 'intermediate', 'challenge'] as const) {
    for (let i = 1; i <= counts[level]; i++) {
      out.push({
        id: `syn-${level}-${i}`,
        difficulty: level,
        prompt: `${level} 题 ${i}`,
        answer: `答${i}`,
        distractors: [`错A${i}`, `错B${i}`, `错C${i}`],
        explanation: `解析 ${i}`,
      });
    }
  }
  return out;
}

describe('Q03 最小安全出题池与加权牌堆', () => {
  it('筛选不足 20 题时保留全部目标题并按相邻难度稳定补齐至 24 题；达到 20 题时不补齐', () => {
    expect(MIN_PLAYABLE_POOL).toBe(20);
    expect(TARGET_PLAYABLE_POOL).toBe(24);

    // 10 + 10 + 10：basic 优先从 intermediate 补 10 题，再从 challenge 补 4 题
    const mixed = makeSyntheticEntries({ basic: 10, intermediate: 10, challenge: 10 });
    const basicPool = selectPlayableQuestions(mixed, 'basic');
    expect(basicPool).toHaveLength(24);
    expect(basicPool.slice(0, 10).every(e => e.difficulty === 'basic')).toBe(true);
    expect(basicPool.slice(10, 20).every(e => e.difficulty === 'intermediate')).toBe(true);
    expect(basicPool.slice(20, 24).every(e => e.difficulty === 'challenge')).toBe(true);
    // 确定性稳定顺序
    expect(selectPlayableQuestions(mixed, 'basic').map(e => e.id)).toEqual(basicPool.map(e => e.id));

    // challenge 优先从 intermediate 补，再从 basic 补
    const challengePool = selectPlayableQuestions(mixed, 'challenge');
    expect(challengePool).toHaveLength(24);
    expect(challengePool.slice(0, 10).every(e => e.difficulty === 'challenge')).toBe(true);
    expect(challengePool.slice(10, 20).every(e => e.difficulty === 'intermediate')).toBe(true);
    expect(challengePool.slice(20, 24).every(e => e.difficulty === 'basic')).toBe(true);

    // intermediate 交替从 basic / challenge 补齐
    const interPool = selectPlayableQuestions(mixed, 'intermediate');
    expect(interPool).toHaveLength(24);
    expect(interPool.slice(0, 10).every(e => e.difficulty === 'intermediate')).toBe(true);
    expect(interPool.slice(10, 16).map(e => e.difficulty)).toEqual([
      'basic', 'challenge', 'basic', 'challenge', 'basic', 'challenge',
    ]);

    // 达到 MIN_PLAYABLE_POOL = 20 时不补齐
    const large = makeSyntheticEntries({ basic: 20, intermediate: 10, challenge: 10 });
    const exactPool = selectPlayableQuestions(large, 'basic');
    expect(exactPool).toHaveLength(20);
    expect(exactPool.every(e => e.difficulty === 'basic')).toBe(true);

    // 总量本身不足 24 题时返回全部题不重复
    const tiny = makeSyntheticEntries({ basic: 5, intermediate: 5, challenge: 5 });
    const tinyPool = selectPlayableQuestions(tiny, 'basic');
    expect(tinyPool).toHaveLength(15);
    expect(new Set(tinyPool.map(e => e.id)).size).toBe(15);
  });

  it('所有内置四选一入口（专项、年级、册别、知识点）开局题池均 ≥ 24 题', () => {
    const levels: ChoiceDifficulty[] = ['basic', 'intermediate', 'challenge'];
    for (const subject of Object.keys(CHOICE_PACKS) as ChoiceSubject[]) {
      const { pack, additionalPacks = [] } = CHOICE_PACKS[subject];
      for (const p of [pack, ...additionalPacks]) {
        for (const level of levels) {
          const playable = choicePackFor(subject, level, p.id);
          expect(playable.questions.length, `${p.id}/${level}`).toBeGreaterThanOrEqual(24);
          expect(new Set(playable.questions.map(q => q.id)).size, `${p.id}/${level} 重复`).toBe(playable.questions.length);
        }
      }
    }
    for (const grade of MATH_STUDY_GRADES) {
      for (const term of grade.terms) {
        expect(choicePackFor('math', 'basic', term.pack.id).questions.length).toBeGreaterThanOrEqual(24);
        for (const topic of term.topics) {
          expect(choicePackFor('math', 'basic', topic.pack.id).questions.length).toBeGreaterThanOrEqual(24);
        }
      }
    }
  });

  it('ChoiceDeck 传入 preferredDifficulty 时约 70% 命中目标难度，50 题对局无连续重复且单题最多重复 ≤ 2 次', () => {
    const scenarios: { label: string; pool: readonly ChoiceEntry[]; pref: ChoiceDifficulty; minRate: number; maxRate: number }[] = [
      {
        label: '语文专项 16+8 补齐池',
        pool: choicePackFor('chinese', 'basic').questions,
        pref: 'basic',
        minRate: 0.64,
        maxRate: 0.76,
      },
      {
        label: '12+12 混合池',
        pool: selectPlayableQuestions(makeSyntheticEntries({ basic: 12, intermediate: 12, challenge: 12 }), 'basic'),
        pref: 'basic',
        minRate: 0.64,
        maxRate: 0.76,
      },
      {
        label: '8+16 小目标补齐池',
        pool: selectPlayableQuestions(makeSyntheticEntries({ basic: 8, intermediate: 8, challenge: 8 }), 'basic'),
        pref: 'basic',
        minRate: 0.44,
        maxRate: 0.56,
      },
    ];

    for (const sc of scenarios) {
      expect(sc.pool).toHaveLength(24);
      let prefHits = 0;
      const seeds = 80;
      const draws = 50;
      for (let seed = 1; seed <= seeds; seed++) {
        const deck = new ChoiceDeck(sc.pool, mulberry32(seed), undefined, sc.pref);
        const counts = new Map<string, number>();
        let prevId: string | undefined;
        for (let i = 0; i < draws; i++) {
          const q = deck.next(undefined, i + 1);
          expect(q.entry.id, `${sc.label} seed=${seed} 第${i + 1}题连续重复`).not.toBe(prevId);
          prevId = q.entry.id;
          counts.set(q.entry.id, (counts.get(q.entry.id) || 0) + 1);
          if (q.entry.difficulty === sc.pref) prefHits += 1;
        }
        const maxAppearances = Math.max(...Array.from(counts.values()));
        // 最多出现 3 次（即单题最多重复 ≤ 2 次）
        expect(maxAppearances, `${sc.label} seed=${seed} 单题出现次数超标`).toBeLessThanOrEqual(3);
      }
      const rate = prefHits / (seeds * draws);
      expect(rate, `${sc.label} 命中率=${rate.toFixed(3)}`).toBeGreaterThanOrEqual(sc.minRate);
      expect(rate, `${sc.label} 命中率=${rate.toFixed(3)}`).toBeLessThanOrEqual(sc.maxRate);
    }
  });

  it('ChoiceDeck 传入 preferredDifficulty 时兼容错题回炉与到期优先选择器', () => {
    const pool = choicePackFor('chinese', 'basic').questions;
    const deck = new ChoiceDeck(pool, mulberry32(42), undefined, 'basic');
    const first = deck.next(undefined, 1);
    deck.markMissed(first);
    expect(deck.next(undefined, 2).entry.id).not.toBe(first.entry.id);
    expect(deck.next(undefined, 3).entry.id).not.toBe(first.entry.id);
    expect(deck.next(undefined, 4).entry.id).toBe(first.entry.id);

    const targetId = pool[pool.length - 1].id;
    const sel: ItemSelector = {
      predict: () => undefined,
      isDue: key => key === `c:${targetId}`,
    };
    let dueSeen = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const d = new ChoiceDeck(pool, mulberry32(seed), sel, 'basic');
      const firstThree = [d.next(undefined, 1), d.next(undefined, 2), d.next(undefined, 3)];
      if (firstThree.some(q => q.entry.id === targetId)) dueSeen += 1;
    }
    expect(dueSeen).toBeGreaterThanOrEqual(30);
  });
});

describe('Q03 数学薄弱池扩充与语文专项 48 题', () => {
  it('二上·乘法口诀扩至完整 45 组，涵盖 2×2~9×9 全部乘法对并分三档，不与乘除法专项重复', () => {
    const pack = choicePackById('builtin-math-grade-2-upper-times-tables')!;
    expect(pack.questions).toHaveLength(45);

    const mulDivPrompts = new Set(MUL_DIV_PACK.questions.map(q => q.prompt));
    const diffs = new Set(pack.questions.map(q => q.difficulty));
    expect(diffs).toEqual(new Set(['basic', 'intermediate', 'challenge']));

    const coveredPairs = new Set<string>();
    for (const q of pack.questions) {
      expect(mulDivPrompts.has(q.prompt), `与 MUL_DIV_PACK 重复: ${q.prompt}`).toBe(false);
      const mMul = q.prompt.match(/^(\d+) × (\d+) = \?$/);
      const mMiss = q.prompt.match(/^(\d+) × \? = (\d+)$/);
      expect(Boolean(mMul || mMiss), `非法乘法口诀题干: ${q.prompt}`).toBe(true);
      const a = Number((mMul || mMiss)![1]);
      const b = mMul ? Number(mMul[2]) : Number(mMiss![2]) / a;
      const key = `${Math.min(a, b)}x${Math.max(a, b)}`;
      coveredPairs.add(key);
    }
    expect(coveredPairs.size).toBe(45);
    for (let a = 2; a <= 9; a++) {
      for (let b = a; b <= 9; b++) {
        expect(coveredPairs.has(`${a}x${b}`), `缺少乘法对 ${a}×${b}`).toBe(true);
      }
    }
  });

  it('一上·10以内加法扩至 36 题（含 0 加法与交换律组合），不与加减法专项重复', () => {
    const pack = choicePackById('builtin-math-grade-1-upper-add-to-10')!;
    expect(pack.questions).toHaveLength(36);

    const addSubPrompts = new Set(ADD_SUB_PACK.questions.map(q => q.prompt));
    let hasZero = 0;
    let hasCommutative = 0;
    for (const q of pack.questions) {
      expect(addSubPrompts.has(q.prompt), `与 ADD_SUB_PACK 重复: ${q.prompt}`).toBe(false);
      const m = q.prompt.match(/^(\d+) \+ (\d+) = \?$/);
      expect(m, q.prompt).not.toBeNull();
      const a = Number(m![1]);
      const b = Number(m![2]);
      expect(a + b).toBeLessThanOrEqual(10);
      if (a === 0 || b === 0) hasZero += 1;
      if (a > b && b > 0) hasCommutative += 1;
    }
    expect(hasZero).toBeGreaterThanOrEqual(6);
    expect(hasCommutative).toBeGreaterThanOrEqual(5);
  });

  it('六下·圆的周长与圆的面积均扩至 24 题', () => {
    const circum = choicePackById('builtin-math-grade-6-lower-circle-circumference')!;
    const area = choicePackById('builtin-math-grade-6-lower-circle-area')!;
    expect(circum.questions).toHaveLength(24);
    expect(area.questions).toHaveLength(24);
  });

  it('语文专项扩至 48 题（三档各 16 题），无 stem_char_leak 且解析与选项合规', () => {
    expect(CHINESE_PACK.questions).toHaveLength(48);
    expect(CHINESE_PACK.questions.filter(q => q.difficulty === 'basic')).toHaveLength(16);
    expect(CHINESE_PACK.questions.filter(q => q.difficulty === 'intermediate')).toHaveLength(16);
    expect(CHINESE_PACK.questions.filter(q => q.difficulty === 'challenge')).toHaveLength(16);

    const hanziChars = (text: string): Set<string> => {
      const set = new Set<string>();
      const matches = text.match(/[\u4e00-\u9fff]/g);
      if (matches) {
        for (let i = 0; i < matches.length; i++) set.add(matches[i]);
      }
      return set;
    };

    const stopChars = new Set(['的', '了', '在', '是', '中', '和', '与', '一', '不', '个', '什', '么', '哪', '最', '句', '词']);
    for (const q of CHINESE_PACK.questions) {
      expect(q.id).toMatch(/^zh-lang-\d+$/);
      expect(q.prompt.length).toBeLessThanOrEqual(48);
      expect(q.explanation?.trim()).toBeTruthy();
      const opts = [q.answer, ...q.distractors];
      expect(new Set(opts).size).toBe(4);
      for (const opt of opts) expect(opt.length).toBeLessThanOrEqual(20);

      // 新增题（zh-lang-25..48）严格校验无 stem_char_leak
      const numId = Number(q.id.replace('zh-lang-', ''));
      if (numId >= 25) {
        const stemChars = hanziChars(q.prompt);
        const sharedCount = (text: string) => {
          let count = 0;
          hanziChars(text).forEach(ch => {
            if (!stopChars.has(ch) && stemChars.has(ch)) count += 1;
          });
          return count;
        };
        const ansShared = sharedCount(q.answer);
        const maxDistShared = Math.max(...q.distractors.map(sharedCount));
        if (ansShared > 0) {
          expect(maxDistShared, `${q.id} 存在 stem_char_leak: ${q.prompt} -> ${q.answer}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('Q07 数学/语文专项元数据补齐完整（unit / gradeRange / skillId / packGroup）', () => {
    const specialPacks: ChoicePack[] = [MATH_PACK, ADD_SUB_PACK, MUL_DIV_PACK, CLOCK_PACK, CHINESE_PACK];
    for (const pack of specialPacks) {
      expect(pack.unit?.trim(), `${pack.id} unit`).toBeTruthy();
      expect(pack.gradeRange?.trim(), `${pack.id} gradeRange`).toBeTruthy();
      expect(pack.skillId?.trim(), `${pack.id} skillId`).toBeTruthy();
      expect(pack.packGroup, `${pack.id} packGroup`).toBe('special');
    }
  });

  it('全库 auditContent 校验：数学反算 0 mismatched / 0 unparsed，语文数学 0 重复语义与 0 ID 冲突', () => {
    const choicePacks: ChoicePack[] = [];
    const studyMetaByPackId = new Map<string, { grade: string; term?: string; topic?: string }>();
    for (const subject of Object.keys(CHOICE_PACKS) as ChoiceSubject[]) {
      const entry = CHOICE_PACKS[subject];
      for (const p of [entry.pack, ...(entry.additionalPacks || [])]) {
        choicePacks.push(p);
        const st = studyForPack(p.id);
        if (st) {
          studyMetaByPackId.set(p.id, {
            grade: st.grade.pack.name,
            term: st.term?.name,
            topic: st.topic?.name,
          });
        }
      }
    }

    const report = auditContent({
      choicePacks,
      englishLists: [],
      voiceClipKeys: new Set(),
      wordPicKeys: new Set(),
      studyMetaByPackId,
    });

    expect(report.mathReverse.total).toBeGreaterThanOrEqual(1437);
    expect(report.mathReverse.verified).toBe(report.mathReverse.total);
    expect(report.mathReverse.mismatched).toBe(0);
    expect(report.mathReverse.unparsed).toBe(0);
    expect(report.clockAudit.mismatched).toBe(0);
    expect(report.clockAudit.unparsed).toBe(0);
    expect(report.issueCounts.duplicate_choice_id || 0).toBe(0);
    expect(report.issueCounts.bare_numeric_choice_id || 0).toBe(0);

    const mathZhDups = report.issues.filter(
      i => i.kind === 'duplicate_semantic' && (i.subject === 'math' || i.subject === 'chinese'),
    );
    expect(mathZhDups).toEqual([]);

    const specialIds = new Set([MATH_PACK.id, ADD_SUB_PACK.id, MUL_DIV_PACK.id, CLOCK_PACK.id, CHINESE_PACK.id]);
    const specialSkillMissing = report.issues.filter(i => i.kind === 'missing_skill_tag' && specialIds.has(i.packId));
    expect(specialSkillMissing).toEqual([]);

    const chineseSpecialIssues = report.issues.filter(
      i => i.packId === CHINESE_PACK.id && i.severity !== 'info',
    );
    expect(chineseSpecialIssues).toEqual([]);
  });
});
