import { describe, expect, it } from 'vitest';
import {
  CLOCK_ERROR_LABELS,
  CLOCK_GRADE_TOPICS,
  CLOCK_PACK,
  CLOCK_SKILL_LABELS,
  buildClockLevel,
} from '../src/data/clock-questions';
import { CHOICE_PACKS, choicePackById, choicePackFor } from '../src/data/choice-packs';
import { formatClockTime } from '../src/core/questions/clock';

const skillCounts = (entries: readonly { clock?: { skill: string } }[]) => {
  const out: Record<string, number> = {};
  for (const entry of entries) {
    const skill = entry.clock?.skill || 'missing';
    out[skill] = (out[skill] || 0) + 1;
  }
  return out;
};

describe('认识钟表题库（T03）', () => {
  it('专题包注册在数学专项包中，三档共 96 题（含 T06 看时间选钟面与 Q08 三上秒针读时），子技能数量与设计一致', () => {
    const math = CHOICE_PACKS.math;
    expect(math.additionalPacks?.map(pack => pack.id)).toContain('builtin-math-clock');
    expect(choicePackById('builtin-math-clock')).toBe(CLOCK_PACK);
    expect(CLOCK_PACK.questions).toHaveLength(96);
    expect(CLOCK_PACK.questions.filter(entry => entry.difficulty === 'basic')).toHaveLength(30);
    expect(CLOCK_PACK.questions.filter(entry => entry.difficulty === 'intermediate')).toHaveLength(30);
    expect(CLOCK_PACK.questions.filter(entry => entry.difficulty === 'challenge')).toHaveLength(36);
    for (const level of ['basic', 'intermediate', 'challenge'] as const) {
      const entries = CLOCK_PACK.questions.filter(entry => entry.difficulty === level);
      expect(entries.every(entry => Boolean(entry.clock))).toBe(true);
    }
    expect(skillCounts(CLOCK_PACK.questions.filter(entry => entry.difficulty === 'basic'))).toEqual({
      'read-hour': 8, 'read-half': 8, 'hand-identify': 8, 'pick-clock': 6,
    });
    expect(skillCounts(CLOCK_PACK.questions.filter(entry => entry.difficulty === 'intermediate'))).toEqual({
      'read-five': 10, 'read-minute': 8, 'hour-hand-shift': 6, 'pick-clock': 6,
    });
    expect(skillCounts(CLOCK_PACK.questions.filter(entry => entry.difficulty === 'challenge'))).toEqual({
      elapsed: 12, 'read-second': 6, 'minute-second': 6, ampm: 6, 'pick-clock': 6,
    });
  });

  it('一、二、三年级上册各挂一个钟表知识点，复用生成器换种子（三上含 6 道三针秒针题共 36 题）', () => {
    const g1 = choicePackById('builtin-math-grade-1-upper-clock-reading');
    const g2 = choicePackById('builtin-math-grade-2-upper-clock-time');
    const g3 = choicePackById('builtin-math-grade-3-upper-clock-elapsed');
    expect(g1?.name).toBe('一年级上册 · 认识钟表');
    expect(g2?.name).toBe('二年级上册 · 认识时间');
    expect(g3?.name).toBe('三年级上册 · 时分秒与经过时间');
    expect(g1?.questions).toHaveLength(30);
    expect(g2?.questions).toHaveLength(30);
    expect(g3?.questions).toHaveLength(36);
    expect(g1?.questions).toEqual(CLOCK_GRADE_TOPICS.grade1);
    expect(g2?.questions).toEqual(CLOCK_GRADE_TOPICS.grade2);
    expect(g3?.questions).toEqual(CLOCK_GRADE_TOPICS.grade3);
    // 按知识点开战时整包返回，不按难度筛选
    expect(choicePackFor('math', 'challenge', 'builtin-math-grade-1-upper-clock-reading')?.questions).toHaveLength(30);
    // 三上完整秒针题均带 second 字段且开启 60 小格
    const g3Sec = g3!.questions.filter(entry => entry.clock?.skill === 'read-second');
    expect(g3Sec).toHaveLength(6);
    for (const entry of g3Sec) {
      const face = entry.clock!.faces[0];
      expect(face.second).toBeGreaterThanOrEqual(0);
      expect(face.second).toBeLessThan(60);
      expect(face.minuteTicks).toBe(true);
      expect(entry.answer).toBe(formatClockTime(face.hour, face.minute, face.second));
    }
  });

  it('192 道钟表题 ID 全局唯一，错因码均有中文标签，解析齐全', () => {
    const all = [
      ...CLOCK_PACK.questions,
      ...CLOCK_GRADE_TOPICS.grade1,
      ...CLOCK_GRADE_TOPICS.grade2,
      ...CLOCK_GRADE_TOPICS.grade3,
    ];
    expect(all).toHaveLength(192);
    expect(new Set(all.map(entry => entry.id)).size).toBe(192);
    for (const entry of all) {
      expect(entry.clock, entry.id).toBeDefined();
      expect(Object.keys(CLOCK_SKILL_LABELS)).toContain(entry.clock!.skill);
      expect(entry.clock!.kinds).toHaveLength(3);
      for (const kind of entry.clock!.kinds) expect(CLOCK_ERROR_LABELS[kind], `${entry.id} ${kind}`).toBeTruthy();
      expect(entry.explanation?.trim(), entry.id).toBeTruthy();
      expect(new Set([entry.answer, ...entry.distractors]).size, entry.id).toBe(4);
    }
  });

  it('题面与设计示例一致：时针偏移练 55/5 分，经过时间用出发/到达双钟面', () => {
    const shift = CLOCK_PACK.questions.filter(entry => entry.clock?.skill === 'hour-hand-shift');
    expect(shift).toHaveLength(6);
    for (const entry of shift) {
      const face = entry.clock!.faces[0];
      expect([5, 55]).toContain(face.minute);
      expect(entry.answer).toBe(formatClockTime(face.hour, face.minute));
      expect(entry.clock!.kinds).toEqual(['hour-round', 'swap-hands', 'off-by-five']);
    }
    const elapsed = CLOCK_PACK.questions.filter(entry => entry.clock?.skill === 'elapsed');
    expect(elapsed).toHaveLength(12);
    for (const entry of elapsed) {
      expect(entry.clock!.faces).toHaveLength(2);
      expect(entry.clock!.faces[0].caption).toBe('出发');
      expect(entry.clock!.faces[1].caption).toBe('到达');
      const start = entry.clock!.faces[0].hour * 60 + entry.clock!.faces[0].minute;
      const end = entry.clock!.faces[1].hour * 60 + entry.clock!.faces[1].minute;
      expect(entry.answer).toBe(`${end - start}分钟`);
    }
    const textOnly = CLOCK_PACK.questions.filter(entry => entry.clock!.faces.length === 0 && !entry.clock!.optionFaces);
    expect(textOnly.every(entry => entry.clock!.faces.length === 0)).toBe(true);
    expect(textOnly.map(entry => entry.clock!.skill)).toContain('hand-identify');
    expect(textOnly.map(entry => entry.clock!.skill)).toContain('minute-second');
    expect(textOnly.map(entry => entry.clock!.skill)).toContain('ampm');
    expect(textOnly).toHaveLength(8 + 6 + 6);

    const pickClocks = CLOCK_PACK.questions.filter(entry => entry.clock?.skill === 'pick-clock');
    expect(pickClocks).toHaveLength(18);
    for (const entry of pickClocks) {
      expect(entry.clock!.faces).toHaveLength(0);
      expect(Object.keys(entry.clock!.optionFaces || {})).toHaveLength(4);
      expect(entry.clock!.optionFaces![entry.answer]).toBeDefined();
    }
  });

  it('换档生成器可独立产出 30/30/36 题，选项不重复且与题面数据一致', () => {
    for (const level of ['basic', 'intermediate', 'challenge'] as const) {
      const entries = buildClockLevel(level, { variant: 1, seed: 991, idPrefix: `probe-${level}-` });
      expect(entries).toHaveLength(level === 'challenge' ? 36 : 30);
      for (const entry of entries) {
        expect(new Set([entry.answer, ...entry.distractors]).size).toBe(4);
        expect(entry.clock?.skill).toBeTruthy();
      }
    }
  });
});