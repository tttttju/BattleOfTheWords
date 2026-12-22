import { describe, expect, it } from 'vitest';
import {
  ACTION_KEYS,
  ANSWER_KEYS,
  DEFAULT_SHORTCUTS,
  isDefaultShortcuts,
  normalizeShortcuts,
  resolveShortcut,
  updateShortcutBinding,
} from '../src/core/platform/shortcuts';
import { LESSONS } from '../src/core/guide/guide';
import { parseSettings } from '../src/core/platform/storage';

describe('战斗快捷键', () => {
  it('双方全部 20 个默认键位互不重叠且左右镜像对称', () => {
    const codes = [
      ...DEFAULT_SHORTCUTS.p1.answers,
      DEFAULT_SHORTCUTS.p1.super,
      DEFAULT_SHORTCUTS.p1.boost,
      DEFAULT_SHORTCUTS.p1.ward,
      DEFAULT_SHORTCUTS.p1.speak,
      DEFAULT_SHORTCUTS.p1.fusion,
      DEFAULT_SHORTCUTS.p1.skip,
      ...DEFAULT_SHORTCUTS.p2.answers,
      DEFAULT_SHORTCUTS.p2.super,
      DEFAULT_SHORTCUTS.p2.boost,
      DEFAULT_SHORTCUTS.p2.ward,
      DEFAULT_SHORTCUTS.p2.speak,
      DEFAULT_SHORTCUTS.p2.fusion,
      DEFAULT_SHORTCUTS.p2.skip,
    ];
    expect(codes).toHaveLength(20);
    expect(new Set(codes).size).toBe(20);
    expect(ACTION_KEYS.p1).toEqual({ super: 'Q', boost: 'W', ward: 'E', speak: 'R', fusion: 'C', skip: 'V' });
    expect(ACTION_KEYS.p2).toEqual({ super: 'P', boost: 'O', ward: 'I', speak: 'U', fusion: 'M', skip: 'N' });
  });

  it('双人模式下正确解析答题、技能、朗读、合体与跳过键位', () => {
    ANSWER_KEYS.p1.forEach((key, index) => expect(resolveShortcut(key, true)).toEqual({ player: 'p1', action: 'answer', index }));
    ANSWER_KEYS.p2.forEach((key, index) => expect(resolveShortcut(key, true)).toEqual({ player: 'p2', action: 'answer', index }));
    expect(resolveShortcut('q', true)).toEqual({ player: 'p1', action: 'super' });
    expect(resolveShortcut('w', true)).toEqual({ player: 'p1', action: 'boost' });
    expect(resolveShortcut('e', true)).toEqual({ player: 'p1', action: 'ward' });
    expect(resolveShortcut('r', true)).toEqual({ player: 'p1', action: 'speak' });
    expect(resolveShortcut('c', true)).toEqual({ player: 'p1', action: 'fusion' });
    expect(resolveShortcut('v', true)).toEqual({ player: 'p1', action: 'skip' });
    expect(resolveShortcut('p', true)).toEqual({ player: 'p2', action: 'super' });
    expect(resolveShortcut('o', true)).toEqual({ player: 'p2', action: 'boost' });
    expect(resolveShortcut('i', true)).toEqual({ player: 'p2', action: 'ward' });
    expect(resolveShortcut('u', true)).toEqual({ player: 'p2', action: 'speak' });
    expect(resolveShortcut('m', true)).toEqual({ player: 'p2', action: 'fusion' });
    expect(resolveShortcut('n', true)).toEqual({ player: 'p2', action: 'skip' });
  });

  it('按物理键码 e.code 匹配，免疫中文输入法全角符号与 Process 事件', () => {
    expect(resolveShortcut({ code: 'Semicolon', key: '；' }, true)).toEqual({ player: 'p2', action: 'answer', index: 3 });
    expect(resolveShortcut({ code: 'KeyA', key: 'Process' }, true)).toEqual({ player: 'p1', action: 'answer', index: 0 });
    expect(resolveShortcut({ code: 'Semicolon', key: ':' }, true)).toEqual({ player: 'p2', action: 'answer', index: 3 });
    expect(resolveShortcut('；', true)).toEqual({ player: 'p2', action: 'answer', index: 3 });
  });

  it('P2 由 AI 接管或单人闯关时忽略右侧技能键，并允许数字 1-4 与右手答题键替 P1 答题', () => {
    for (const key of Object.values(ACTION_KEYS.p2)) {
      expect(resolveShortcut(key, false)).toBeNull();
    }
    expect(resolveShortcut('v', false)).toEqual({ player: 'p1', action: 'skip' });
    expect(resolveShortcut('f', false)).toEqual({ player: 'p1', action: 'answer', index: 3 });
    expect(resolveShortcut({ code: 'Digit1', key: '1' }, false)).toEqual({ player: 'p1', action: 'answer', index: 0 });
    expect(resolveShortcut({ code: 'Digit4', key: '4' }, false)).toEqual({ player: 'p1', action: 'answer', index: 3 });
    expect(resolveShortcut({ code: 'KeyJ', key: 'j' }, false)).toEqual({ player: 'p1', action: 'answer', index: 0 });
    expect(resolveShortcut({ code: 'Semicolon', key: ';' }, false)).toEqual({ player: 'p1', action: 'answer', index: 3 });
  });

  it('未绑定的按键不触发动作', () => {
    for (const key of ['g', 'h', 't', 'y', 'enter', 'shift', ' ']) {
      expect(resolveShortcut(key, true)).toBeNull();
    }
  });

  it('支持自定义改键、冲突自动互换，并拦截保留键', () => {
    const blockedEsc = updateShortcutBinding(DEFAULT_SHORTCUTS, { player: 'p1', kind: 'skip' }, 'Escape');
    expect(blockedEsc.ok).toBe(false);
    const blockedSpace = updateShortcutBinding(DEFAULT_SHORTCUTS, { player: 'p1', kind: 'skip' }, 'Space');
    expect(blockedSpace.ok).toBe(false);

    // 改到空闲键
    const freeRes = updateShortcutBinding(DEFAULT_SHORTCUTS, { player: 'p1', kind: 'skip' }, 'KeyX');
    expect(freeRes.ok).toBe(true);
    if (!freeRes.ok) return;
    expect(freeRes.swapped).toBeUndefined();
    expect(freeRes.config.p1.skip).toBe('KeyX');
    expect(isDefaultShortcuts(freeRes.config)).toBe(false);
    expect(resolveShortcut({ code: 'KeyX' }, true, freeRes.config)).toEqual({ player: 'p1', action: 'skip' });
    expect(resolveShortcut({ code: 'KeyV' }, true, freeRes.config)).toBeNull();

    // 改到已占用键时自动互换
    const swapRes = updateShortcutBinding(DEFAULT_SHORTCUTS, { player: 'p1', kind: 'super' }, 'KeyW');
    expect(swapRes.ok).toBe(true);
    if (!swapRes.ok) return;
    expect(swapRes.swapped).toEqual({ player: 'p1', kind: 'boost' });
    expect(swapRes.config.p1.super).toBe('KeyW');
    expect(swapRes.config.p1.boost).toBe('KeyQ');
  });

  it('存档读写保留合法自定义键位，遇到坏数据或重复键自动修复', () => {
    const custom = updateShortcutBinding(DEFAULT_SHORTCUTS, { player: 'p1', kind: 'skip' }, 'KeyZ');
    expect(custom.ok).toBe(true);
    if (!custom.ok) return;
    const loaded = parseSettings(JSON.stringify({ shortcuts: custom.config }));
    expect(loaded.shortcuts?.p1.skip).toBe('KeyZ');

    // 默认键位不冗余保存
    const defLoaded = parseSettings(JSON.stringify({ shortcuts: DEFAULT_SHORTCUTS }));
    expect(defLoaded.shortcuts).toBeUndefined();

    // 重复或非法值会被规范化为 20 个互不重复的合法键码
    const repaired = normalizeShortcuts({
      p1: { answers: ['KeyA', 'KeyA', 'Space', 'KeyF'], skip: 'Escape' },
    });
    const allCodes = [
      ...repaired.p1.answers, repaired.p1.super, repaired.p1.boost, repaired.p1.ward, repaired.p1.speak, repaired.p1.fusion, repaired.p1.skip,
      ...repaired.p2.answers, repaired.p2.super, repaired.p2.boost, repaired.p2.ward, repaired.p2.speak, repaired.p2.fusion, repaired.p2.skip,
    ];
    expect(new Set(allCodes).size).toBe(20);
  });

  it('新手指引写明双方的答题、重听、技能、合体与跳过快捷键及改键入口', () => {
    const duel = LESSONS.duel.steps.join('');
    expect(duel).toContain(`${ANSWER_KEYS.p1.join('/')} 答题、${ACTION_KEYS.p1.speak} 重听、${ACTION_KEYS.p1.skip} 跳过`);
    expect(duel).toContain(`${ANSWER_KEYS.p2.join('/')} 答题、${ACTION_KEYS.p2.speak} 重听、${ACTION_KEYS.p2.skip} 跳过`);
    const coop = LESSONS.coop.steps.join('');
    expect(coop).toContain('左边按 ' + ACTION_KEYS.p1.skip + '、右边按 ' + ACTION_KEYS.p2.skip + ' 跳过');
    expect(coop).toContain(`${ACTION_KEYS.p1.super}/${ACTION_KEYS.p2.super}`);
    expect(coop).toContain(`${ACTION_KEYS.p1.fusion}/${ACTION_KEYS.p2.fusion}`);
    const adv = LESSONS.advanced.steps.join('');
    expect(adv).toContain(`${ACTION_KEYS.p1.super}/${ACTION_KEYS.p2.super}`);
    expect(adv).toContain(`${ACTION_KEYS.p1.boost}/${ACTION_KEYS.p2.boost}`);
    expect(adv).toContain(`${ACTION_KEYS.p1.ward}/${ACTION_KEYS.p2.ward}`);
    expect(JSON.stringify(LESSONS.teacher)).toContain('对战快捷键');
  });
});
