import { describe, expect, it } from 'vitest';
import { ACTION_KEYS, ANSWER_KEYS, resolveShortcut } from '../src/core/shortcuts';
import { LESSONS } from '../src/core/guide';

describe('战斗快捷键', () => {
  it('双方答题、技能和跳过键位互不重叠', () => {
    const keys = [
      ...ANSWER_KEYS.p1,
      ...Object.values(ACTION_KEYS.p1),
      ...ANSWER_KEYS.p2,
      ...Object.values(ACTION_KEYS.p2),
    ].map((key) => key.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('保留原有答题、大招、强化与守护键位', () => {
    ANSWER_KEYS.p1.forEach((key, index) => expect(resolveShortcut(key, true)).toEqual({ player: 'p1', action: 'answer', index }));
    ANSWER_KEYS.p2.forEach((key, index) => expect(resolveShortcut(key, true)).toEqual({ player: 'p2', action: 'answer', index }));
    expect(resolveShortcut('w', true)).toEqual({ player: 'p1', action: 'super' });
    expect(resolveShortcut('q', true)).toEqual({ player: 'p1', action: 'boost' });
    expect(resolveShortcut('e', true)).toEqual({ player: 'p1', action: 'ward' });
    expect(resolveShortcut('p', true)).toEqual({ player: 'p2', action: 'super' });
    expect(resolveShortcut('o', true)).toEqual({ player: 'p2', action: 'boost' });
    expect(resolveShortcut('i', true)).toEqual({ player: 'p2', action: 'ward' });
  });

  it('P1 按 R、P2 按 U 跳过，大小写均可', () => {
    expect(ACTION_KEYS.p1.skip).toBe('R');
    expect(ACTION_KEYS.p2.skip).toBe('U');
    expect(resolveShortcut('r', true)).toEqual({ player: 'p1', action: 'skip' });
    expect(resolveShortcut('R', true)).toEqual({ player: 'p1', action: 'skip' });
    expect(resolveShortcut('u', true)).toEqual({ player: 'p2', action: 'skip' });
    expect(resolveShortcut('U', true)).toEqual({ player: 'p2', action: 'skip' });
  });

  it('P2 由 AI 接管或单人闯关时忽略右侧键位，左侧跳过仍可用', () => {
    for (const key of [...ANSWER_KEYS.p2, ...Object.values(ACTION_KEYS.p2)]) {
      expect(resolveShortcut(key, false)).toBeNull();
    }
    expect(resolveShortcut('r', false)).toEqual({ player: 'p1', action: 'skip' });
    expect(resolveShortcut('f', false)).toEqual({ player: 'p1', action: 'answer', index: 3 });
  });

  it('未绑定的按键不触发动作', () => {
    for (const key of ['g', 'h', 't', 'enter', 'shift']) expect(resolveShortcut(key, true)).toBeNull();
  });

  it('新手指引写明双方的跳过快捷键', () => {
    const duel = LESSONS.duel.steps.join('');
    expect(duel).toContain(ANSWER_KEYS.p1.join('/') + ' 答题、' + ACTION_KEYS.p1.skip + ' 跳过');
    expect(duel).toContain(ANSWER_KEYS.p2.join('/') + ' 答题、' + ACTION_KEYS.p2.skip + ' 跳过');
    const coop = LESSONS.coop.steps.join('');
    expect(coop).toContain('左边按 ' + ACTION_KEYS.p1.skip + '、右边按 ' + ACTION_KEYS.p2.skip + ' 跳过');
  });
});