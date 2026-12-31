import type { PlayerId } from '../types';

export type ShortcutAction = 'super' | 'boost' | 'ward' | 'speak' | 'fusion' | 'skip';

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  'super', 'boost', 'ward', 'speak', 'fusion', 'skip',
];

export interface PlayerShortcuts {
  answers: [string, string, string, string];
  super: string;
  boost: string;
  ward: string;
  speak: string;
  fusion: string;
  skip: string;
}

export type ShortcutConfig = Record<PlayerId, PlayerShortcuts>;

export type ShortcutSlot =
  | { player: PlayerId; kind: 'answer'; index: 0 | 1 | 2 | 3 }
  | { player: PlayerId; kind: ShortcutAction };

export type BattleShortcut =
  | { player: PlayerId; action: 'answer'; index: number }
  | { player: PlayerId; action: ShortcutAction };

export type ShortcutInput = string | { code?: string; key?: string };

/**
 * 默认对战快捷键（存储物理键码 KeyboardEvent.code，免疫中文输入法与大小写）。
 * 左右完全镜像对称，且与屏幕技能按钮从外到内（爆发 → 强化 → 守护）的排列一致；
 * 跳过放在下排（V / N），与高频答题键拉开距离降低误触。
 */
export const DEFAULT_SHORTCUTS: ShortcutConfig = {
  p1: {
    answers: ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
    super: 'KeyQ',
    boost: 'KeyW',
    ward: 'KeyE',
    speak: 'KeyR',
    fusion: 'KeyC',
    skip: 'KeyV',
  },
  p2: {
    answers: ['KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
    super: 'KeyP',
    boost: 'KeyO',
    ward: 'KeyI',
    speak: 'KeyU',
    fusion: 'KeyM',
    skip: 'KeyN',
  },
};

const PUNCTUATION_LABELS: Record<string, string> = {
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Backslash: '\\',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
};

const KEY_TO_CODE_MAP: Record<string, string> = {
  ';': 'Semicolon', '；': 'Semicolon', ':': 'Semicolon', '：': 'Semicolon',
  "'": 'Quote', '"': 'Quote', '‘': 'Quote', '’': 'Quote',
  ',': 'Comma', '，': 'Comma', '<': 'Comma',
  '.': 'Period', '。': 'Period', '>': 'Period',
  '/': 'Slash', '、': 'Slash', '?': 'Slash', '？': 'Slash',
  '[': 'BracketLeft', '【': 'BracketLeft', '{': 'BracketLeft',
  ']': 'BracketRight', '】': 'BracketRight', '}': 'BracketRight',
  '-': 'Minus', '_': 'Minus',
  '=': 'Equal', '+': 'Equal',
  '`': 'Backquote', '~': 'Backquote', '·': 'Backquote',
  '\\': 'Backslash', '|': 'Backslash',
  arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
};

const SOLO_DIGIT_CODES: readonly string[] = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];

export function isBindableCode(code: unknown): boolean {
  if (typeof code !== 'string') return false;
  if (/^Key[A-Z]$/.test(code)) return true;
  if (/^Digit[0-9]$/.test(code)) return true;
  if (/^Numpad[0-9]$/.test(code)) return true;
  return Object.prototype.hasOwnProperty.call(PUNCTUATION_LABELS, code);
}

export function keyLabel(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return '小' + code.slice(6);
  if (Object.prototype.hasOwnProperty.call(PUNCTUATION_LABELS, code)) return PUNCTUATION_LABELS[code];
  return code;
}

export function keyToCode(key: string): string | null {
  if (!key) return null;
  if (isBindableCode(key)) return key;
  if (/^[a-zA-Z]$/.test(key)) return 'Key' + key.toUpperCase();
  if (/^[0-9]$/.test(key)) return 'Digit' + key;
  const lower = key.toLowerCase();
  if (Object.prototype.hasOwnProperty.call(KEY_TO_CODE_MAP, lower)) return KEY_TO_CODE_MAP[lower];
  if (Object.prototype.hasOwnProperty.call(KEY_TO_CODE_MAP, key)) return KEY_TO_CODE_MAP[key];
  return null;
}

export function cloneShortcuts(config: ShortcutConfig): ShortcutConfig {
  return {
    p1: {
      answers: [config.p1.answers[0], config.p1.answers[1], config.p1.answers[2], config.p1.answers[3]],
      super: config.p1.super,
      boost: config.p1.boost,
      ward: config.p1.ward,
      speak: config.p1.speak,
      fusion: config.p1.fusion,
      skip: config.p1.skip,
    },
    p2: {
      answers: [config.p2.answers[0], config.p2.answers[1], config.p2.answers[2], config.p2.answers[3]],
      super: config.p2.super,
      boost: config.p2.boost,
      ward: config.p2.ward,
      speak: config.p2.speak,
      fusion: config.p2.fusion,
      skip: config.p2.skip,
    },
  };
}

export function allSlots(): ShortcutSlot[] {
  const slots: ShortcutSlot[] = [];
  for (const player of ['p1', 'p2'] as const) {
    for (let i = 0; i < 4; i++) {
      slots.push({ player, kind: 'answer', index: i as 0 | 1 | 2 | 3 });
    }
    for (let i = 0; i < SHORTCUT_ACTIONS.length; i++) {
      slots.push({ player, kind: SHORTCUT_ACTIONS[i] });
    }
  }
  return slots;
}

export function getSlotCode(config: ShortcutConfig, slot: ShortcutSlot): string {
  return slot.kind === 'answer' ? config[slot.player].answers[slot.index] : config[slot.player][slot.kind];
}

function setSlotCode(config: ShortcutConfig, slot: ShortcutSlot, code: string): void {
  if (slot.kind === 'answer') config[slot.player].answers[slot.index] = code;
  else config[slot.player][slot.kind] = code;
}

const FALLBACK_POOL: readonly string[] = [
  'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyC', 'KeyV',
  'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyP', 'KeyO', 'KeyI', 'KeyU', 'KeyM', 'KeyN',
  'KeyZ', 'KeyX', 'KeyT', 'KeyY', 'KeyG', 'KeyH', 'KeyB', 'Comma', 'Period', 'Slash',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0',
];

/** 校验并补齐自定义快捷键配置：保证全部 20 个槽位均为合法键码且全局互不重复。 */
export function normalizeShortcuts(raw: unknown): ShortcutConfig {
  const result = cloneShortcuts(DEFAULT_SHORTCUTS);
  if (!raw || typeof raw !== 'object') return result;
  const src = raw as Record<string, any>;
  const slots = allSlots();
  const assigned = new Map<ShortcutSlot, string>();
  const used = new Set<string>();

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const side = src[slot.player];
    if (!side || typeof side !== 'object') continue;
    const rawVal = slot.kind === 'answer'
      ? (Array.isArray(side.answers) ? side.answers[slot.index] : undefined)
      : side[slot.kind];
    const code = typeof rawVal === 'string' ? (isBindableCode(rawVal) ? rawVal : keyToCode(rawVal)) : null;
    if (code && !used.has(code)) {
      assigned.set(slot, code);
      used.add(code);
    }
  }

  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const picked = assigned.get(slot);
    if (picked) {
      setSlotCode(result, slot, picked);
      continue;
    }
    const def = getSlotCode(DEFAULT_SHORTCUTS, slot);
    if (!used.has(def)) {
      setSlotCode(result, slot, def);
      used.add(def);
    } else {
      const free = FALLBACK_POOL.find((c) => !used.has(c)) || def;
      setSlotCode(result, slot, free);
      used.add(free);
    }
  }
  return result;
}

export function isDefaultShortcuts(config: ShortcutConfig): boolean {
  const slots = allSlots();
  for (let i = 0; i < slots.length; i++) {
    if (getSlotCode(config, slots[i]) !== getSlotCode(DEFAULT_SHORTCUTS, slots[i])) return false;
  }
  return true;
}

export function slotName(slot: ShortcutSlot): string {
  const who = slot.player === 'p1' ? 'P1' : 'P2';
  if (slot.kind === 'answer') return `${who} 选项 ${slot.index + 1}`;
  const map: Record<ShortcutAction, string> = {
    super: '大招 / 重击',
    boost: '强化',
    ward: '守护',
    speak: '朗读 / 重听',
    fusion: '击掌',
    skip: '跳过',
  };
  return `${who} ${map[slot.kind]}`;
}

export type RebindResult =
  | { ok: true; config: ShortcutConfig; swapped?: ShortcutSlot }
  | { ok: false; reason: string };

/** 修改单个槽位的键位；若新键已被另一槽位占用，自动互换两者的键位。 */
export function updateShortcutBinding(
  config: ShortcutConfig,
  slot: ShortcutSlot,
  newCode: string,
): RebindResult {
  if (newCode === 'Escape') return { ok: false, reason: 'Esc 固定用于暂停，不能改作他用' };
  if (newCode === 'Space') return { ok: false, reason: '空格键容易误触，不能改作他用' };
  if (!isBindableCode(newCode)) return { ok: false, reason: '请按字母、数字、方向键或常用标点键' };
  const next = cloneShortcuts(config);
  const oldCode = getSlotCode(next, slot);
  if (oldCode === newCode) return { ok: true, config: next };

  const slots = allSlots();
  let conflict: ShortcutSlot | undefined;
  for (let i = 0; i < slots.length; i++) {
    const other = slots[i];
    if (getSlotCode(next, other) === newCode) {
      conflict = other;
      break;
    }
  }
  setSlotCode(next, slot, newCode);
  if (conflict) setSlotCode(next, conflict, oldCode);
  return { ok: true, config: next, swapped: conflict };
}

export interface ShortcutLabelMap {
  answers: readonly [string, string, string, string];
  super: string;
  boost: string;
  ward: string;
  speak: string;
  fusion: string;
  skip: string;
}

export function getShortcutLabels(config: ShortcutConfig = DEFAULT_SHORTCUTS): Record<PlayerId, ShortcutLabelMap> {
  const mapSide = (side: PlayerShortcuts): ShortcutLabelMap => ({
    answers: [
      keyLabel(side.answers[0]),
      keyLabel(side.answers[1]),
      keyLabel(side.answers[2]),
      keyLabel(side.answers[3]),
    ],
    super: keyLabel(side.super),
    boost: keyLabel(side.boost),
    ward: keyLabel(side.ward),
    speak: keyLabel(side.speak),
    fusion: keyLabel(side.fusion),
    skip: keyLabel(side.skip),
  });
  return { p1: mapSide(config.p1), p2: mapSide(config.p2) };
}

const DEFAULT_LABELS = getShortcutLabels(DEFAULT_SHORTCUTS);

/** 默认显示键帽（供新手指引与兼容测试引用）。 */
export const ANSWER_KEYS: Record<PlayerId, readonly string[]> = {
  p1: DEFAULT_LABELS.p1.answers,
  p2: DEFAULT_LABELS.p2.answers,
};

export const ACTION_KEYS: Record<PlayerId, Record<ShortcutAction, string>> = {
  p1: {
    super: DEFAULT_LABELS.p1.super,
    boost: DEFAULT_LABELS.p1.boost,
    ward: DEFAULT_LABELS.p1.ward,
    speak: DEFAULT_LABELS.p1.speak,
    fusion: DEFAULT_LABELS.p1.fusion,
    skip: DEFAULT_LABELS.p1.skip,
  },
  p2: {
    super: DEFAULT_LABELS.p2.super,
    boost: DEFAULT_LABELS.p2.boost,
    ward: DEFAULT_LABELS.p2.ward,
    speak: DEFAULT_LABELS.p2.speak,
    fusion: DEFAULT_LABELS.p2.fusion,
    skip: DEFAULT_LABELS.p2.skip,
  },
};

function resolveCode(input: ShortcutInput): string | null {
  if (typeof input === 'string') return isBindableCode(input) ? input : keyToCode(input);
  if (input.code && isBindableCode(input.code)) return input.code;
  if (input.key) return keyToCode(input.key);
  return null;
}

function matchPlayer(code: string, player: PlayerId, side: PlayerShortcuts): BattleShortcut | null {
  const answer = side.answers.indexOf(code);
  if (answer >= 0) return { player, action: 'answer', index: answer };
  for (let i = 0; i < SHORTCUT_ACTIONS.length; i++) {
    const action = SHORTCUT_ACTIONS[i];
    if (side[action] === code) return { player, action };
  }
  return null;
}

/**
 * 把一次按键解析成对战动作。
 * - 优先按物理键码 e.code 匹配，中文输入法与大小写不影响；
 * - 单人闯关或 AI 陪练（p2Enabled = false）时：忽略 P2 技能键，同时允许数字键 1-4 与 P2 答题键替 P1 作答（不覆盖 P1 已绑定的键）。
 */
export function resolveShortcut(
  input: ShortcutInput,
  p2Enabled: boolean,
  config: ShortcutConfig = DEFAULT_SHORTCUTS,
): BattleShortcut | null {
  const code = resolveCode(input);
  if (!code) return null;

  const p1Hit = matchPlayer(code, 'p1', config.p1);
  if (p1Hit) return p1Hit;

  if (p2Enabled) {
    return matchPlayer(code, 'p2', config.p2);
  }

  // 单人 / 打 AI 模式：允许用数字 1-4 或右手 P2 答题键替 P1 答题，方便单手/右手玩家。
  const digitIdx = SOLO_DIGIT_CODES.indexOf(code);
  if (digitIdx >= 0) return { player: 'p1', action: 'answer', index: digitIdx };
  const p2AnswerIdx = config.p2.answers.indexOf(code);
  if (p2AnswerIdx >= 0) return { player: 'p1', action: 'answer', index: p2AnswerIdx };

  return null;
}
