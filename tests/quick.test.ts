import { describe, expect, it } from 'vitest';
import { AI_PROFILES } from '../src/core/ai';
import { quickBattle } from '../src/core/quick';
import { parseSettings } from '../src/core/storage';
import { ENGLISH_GRADE_LISTS } from '../src/data/english-grades';
import { choicePacksForSubject } from '../src/data/choice-packs';

describe('快速开局 quickBattle（F02）', () => {
  const base = parseSettings(null);

  it('无上次配置时默认英语一年级、焰对霜、短局不限时', () => {
    const solo = quickBattle(base, 1, null);
    expect(solo.quick).toBe(true);
    expect(solo.playMode).toBe('duel');
    expect(solo.listId).toBe(ENGLISH_GRADE_LISTS[0].id);
    expect(solo.chars).toEqual({ p1: 'blaze', p2: 'frost' });
    expect(solo.config.maxHp).toBe(3000);
    expect(solo.config.timePerQuestion).toBe(0);
    expect(solo.ai).toBe('normal');
    expect(solo.names.p2).toBe(AI_PROFILES.normal.label);
    expect(solo.fairPlay).toBe(false);

    const duo = quickBattle(base, 2, null);
    expect(duo.ai).toBeNull();
    expect(duo.quick).toBe(true);
  });

  it('有上次配置时沿用学科、题包与角色，按人数切换 AI', () => {
    const mathPack = choicePacksForSubject('math')[0];
    const saved = {
      ...base,
      subject: 'math' as const,
      choicePackIds: { ...base.choicePackIds, math: mathPack.id },
      chars: { p1: 'volt' as const, p2: 'luna' as const },
      names: { p1: '小明', p2: '妈妈' },
      fairPlay: true,
    };
    const duo = quickBattle(base, 2, saved);
    expect(duo.choicePack?.id).toBe(mathPack.id);
    expect(duo.chars).toEqual({ p1: 'volt', p2: 'luna' });
    expect(duo.names).toEqual({ p1: '小明', p2: '妈妈' });
    expect(duo.ai).toBeNull();
    expect(duo.fairPlay).toBe(true);

    const solo = quickBattle(base, 1, saved);
    expect(solo.choicePack?.id).toBe(mathPack.id);
    expect(solo.ai).toBe('normal');
    expect(solo.names.p2).toBe(AI_PROFILES.normal.label);
    expect(solo.fairPlay).toBe(false);
  });

  it('上次配置题库失效时自动回退到默认一年级词表不报错', () => {
    const broken = {
      ...base,
      subject: 'english' as const,
      lastListId: 'non-existent-list-id',
      selectedListIds: ['non-existent-list-id'],
    };
    const res = quickBattle(base, 1, broken);
    expect(res.listId).toBe(ENGLISH_GRADE_LISTS[0].id);
    expect(res.words.length).toBeGreaterThanOrEqual(4);
  });
});
