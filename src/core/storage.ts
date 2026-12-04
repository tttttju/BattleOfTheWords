import { rosterNames } from './roster';
import { SAMPLE_LISTS } from '../data/samples';
import { DEFAULT_CONFIG, type CharacterId, type Settings, type WordList } from './types';

const KEY_LISTS = 'wordarena.lists.v1';
const KEY_SETTINGS = 'wordarena.settings.v1';

const memStore: Record<string, string> = {};

function isCharId(v: unknown): v is CharacterId {
  return v === 'blaze' || v === 'frost' || v === 'volt' || v === 'titan' || v === 'sprout' || v === 'nova' || v === 'pet-p1' || v === 'pet-p2';
}

function readKey(key: string): string | null {
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.getItem === 'function') {
      return ls.getItem(key);
    }
  } catch {
    return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
  }
  return Object.prototype.hasOwnProperty.call(memStore, key) ? memStore[key] : null;
}

function writeKey(key: string, value: string): void {
  memStore[key] = value;
  try {
    const ls = (globalThis as any).localStorage;
    if (ls && typeof ls.setItem === 'function') {
      ls.setItem(key, value);
    }
  } catch {
    // 隐私模式 / file:// 写失败时退回内存
  }
}

function defaultSettings(): Settings {
  return {
    config: {
      maxHp: DEFAULT_CONFIG.maxHp,
      timePerQuestion: DEFAULT_CONFIG.timePerQuestion,
      damageLadder: DEFAULT_CONFIG.damageLadder.slice(),
      wrongHeal: DEFAULT_CONFIG.wrongHeal,
      superCharge: DEFAULT_CONFIG.superCharge,
      superDamage: DEFAULT_CONFIG.superDamage,
      shields: DEFAULT_CONFIG.shields,
      feedbackMs: DEFAULT_CONFIG.feedbackMs,
      mode: DEFAULT_CONFIG.mode,
    },
    lastListId: null,
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '', p2: '' },
    theme: 'night',
    soundStyle: 'arcade',
    ai: null,
    muted: false,
    bgm: true,
  };
}

function isBuiltinId(id: string): boolean {
  return id.indexOf('builtin-') === 0;
}

function cloneList(list: WordList): WordList {
  return {
    id: list.id,
    name: list.name,
    grade: list.grade,
    unit: list.unit,
    builtin: list.builtin,
    createdAt: list.createdAt,
    updatedAt: list.updatedAt,
    words: list.words.map(function (w) {
      return { en: w.en, zh: w.zh };
    }),
  };
}

function loadUserLists(): WordList[] {
  const raw = readKey(KEY_LISTS);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const out: WordList[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id !== 'string' || typeof item.name !== 'string') continue;
      if (!Array.isArray(item.words)) continue;
      out.push({
        id: item.id,
        name: item.name,
        grade:
          item.grade === '小学' || item.grade === '初中' || item.grade === '高中' || item.grade === '其他'
            ? item.grade
            : '其他',
        unit: typeof item.unit === 'string' ? item.unit : '',
        words: item.words
          .filter(function (w: any) {
            return w && typeof w.en === 'string' && typeof w.zh === 'string';
          })
          .map(function (w: any) {
            return { en: w.en, zh: w.zh };
          }),
        builtin: false,
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : 0,
      });
    }
    return out;
  } catch {
    return [];
  }
}

function persistUserLists(lists: WordList[]): void {
  writeKey(KEY_LISTS, JSON.stringify(lists));
}

function newListId(existing: Set<string>): string {
  let id = '';
  do {
    id = 'wl-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  } while (existing.has(id));
  return id;
}

function validGrade(v: unknown): WordList['grade'] {
  if (v === '小学' || v === '初中' || v === '高中' || v === '其他') return v;
  return '其他';
}

function normalizeImported(item: any, existing: Set<string>, now: number): WordList | null {
  if (!item || typeof item !== 'object') return null;
  if (typeof item.name !== 'string' || item.name.trim() === '') return null;
  if (!Array.isArray(item.words)) return null;
  const words: WordList['words'] = [];
  for (let i = 0; i < item.words.length; i++) {
    const w = item.words[i];
    if (!w || typeof w.en !== 'string' || typeof w.zh !== 'string') return null;
    if (w.en.trim() === '' || w.zh.trim() === '') return null;
    words.push({ en: w.en, zh: w.zh });
  }
  let id = typeof item.id === 'string' && item.id.trim() !== '' ? item.id : newListId(existing);
  if (existing.has(id)) id = newListId(existing);
  return {
    id,
    name: item.name,
    grade: validGrade(item.grade),
    unit: typeof item.unit === 'string' ? item.unit : '',
    words,
    builtin: false,
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
    updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
  };
}

export function loadSettings(): Settings {
  const d = defaultSettings();
  const raw = readKey(KEY_SETTINGS);
  if (!raw) return d;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return d;
    if (p.theme === 'academy') d.theme = 'academy';
    if (p.soundStyle === 'arcade' || p.soundStyle === 'playful' || p.soundStyle === 'quiet') {
      d.soundStyle = p.soundStyle;
    }
    if (p.ai === 'easy' || p.ai === 'normal' || p.ai === 'hard' || p.ai === null) {
      d.ai = p.ai;
    }
    if (typeof p.muted === 'boolean') d.muted = p.muted;
    if (typeof p.bgm === 'boolean') d.bgm = p.bgm;
    if (p.lastListId === null || typeof p.lastListId === 'string') d.lastListId = p.lastListId;
    if (Array.isArray(p.selectedListIds)) {
      d.selectedListIds = p.selectedListIds.filter((id: unknown) => typeof id === 'string');
    }
    if (p.names && typeof p.names === 'object') {
      if (typeof p.names.p1 === 'string') d.names.p1 = p.names.p1;
      if (typeof p.names.p2 === 'string') d.names.p2 = p.names.p2;
    }
    if (p.chars && typeof p.chars === 'object') {
      d.chars.p1 = isCharId(p.chars.p1) ? p.chars.p1 : 'blaze';
      d.chars.p2 = isCharId(p.chars.p2) ? p.chars.p2 : 'frost';
    }
    if (p.config && typeof p.config === 'object') {
      const c = p.config;
      if (typeof c.maxHp === 'number') d.config.maxHp = c.maxHp;
      if (typeof c.timePerQuestion === 'number') d.config.timePerQuestion = c.timePerQuestion;
      if (c.timePerQuestionByPlayer && typeof c.timePerQuestionByPlayer === 'object') {
        const bp = c.timePerQuestionByPlayer;
        const nextByPlayer: Partial<Record<'p1' | 'p2', number>> = {};
        if (typeof bp.p1 === 'number' && bp.p1 >= 0) nextByPlayer.p1 = bp.p1;
        if (typeof bp.p2 === 'number' && bp.p2 >= 0) nextByPlayer.p2 = bp.p2;
        if (nextByPlayer.p1 !== undefined || nextByPlayer.p2 !== undefined) {
          d.config.timePerQuestionByPlayer = nextByPlayer;
        }
      }
      if (Array.isArray(c.damageLadder) && c.damageLadder.length > 0) {
        const ladder: number[] = [];
        for (let i = 0; i < c.damageLadder.length; i++) {
          if (typeof c.damageLadder[i] === 'number') ladder.push(c.damageLadder[i]);
        }
        if (ladder.length > 0) d.config.damageLadder = ladder;
      }
      if (typeof c.wrongHeal === 'number') d.config.wrongHeal = c.wrongHeal;
      if (typeof c.superCharge === 'number') d.config.superCharge = c.superCharge;
      if (typeof c.superDamage === 'number') d.config.superDamage = c.superDamage;
      if (typeof c.shields === 'number') d.config.shields = c.shields;
      if (typeof c.feedbackMs === 'number') d.config.feedbackMs = c.feedbackMs;
      if (c.mode === 'en2zh' || c.mode === 'zh2en' || c.mode === 'mixed' || c.mode === 'listen') d.config.mode = c.mode;
    }
    return d;
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s: Settings): void {
  try {
    writeKey(KEY_SETTINGS, JSON.stringify(s));
  } catch {
    // ignore
  }
}

export function loadLists(): WordList[] {
  const builtin = SAMPLE_LISTS.map(cloneList);
  const users = loadUserLists().slice();
  users.sort(function (a, b) {
    return b.updatedAt - a.updatedAt;
  });
  return builtin.concat(users);
}

export function getList(id: string): WordList | null {
  const all = loadLists();
  for (let i = 0; i < all.length; i++) {
    if (all[i].id === id) return all[i];
  }
  return null;
}

export function saveList(list: WordList): void {
  if (list.builtin || isBuiltinId(list.id)) return;
  const users = loadUserLists();
  const now = Date.now();
  const saved = cloneList(list);
  saved.builtin = false;
  saved.updatedAt = now;
  if (!saved.id) {
    const ids = new Set(loadLists().map(function (l) { return l.id; }));
    saved.id = newListId(ids);
  }
  let found = false;
  for (let i = 0; i < users.length; i++) {
    if (users[i].id === saved.id) {
      users[i] = saved;
      found = true;
      break;
    }
  }
  if (!found) users.push(saved);
  persistUserLists(users);
}

export function deleteList(id: string): void {
  if (isBuiltinId(id)) return;
  const users = loadUserLists().filter(function (l) {
    return l.id !== id;
  });
  persistUserLists(users);
}

export function exportListsJson(lists: WordList[]): string {
  const exported = lists.map(function (l) {
    const c = cloneList(l);
    c.builtin = false;
    return c;
  });
  return JSON.stringify({
    app: 'word-arena',
    version: 1,
    exportedAt: Date.now(),
    lists: exported,
  });
}

export function importListsJson(
  json: string,
): { added: number; skipped: number; error: string | null } {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { added: 0, skipped: 0, error: '词表数据不是有效的 JSON' };
  }
  let items: unknown[];
  if (Array.isArray(data)) {
    items = data;
  } else if (data && typeof data === 'object' && Array.isArray((data as any).lists)) {
    items = (data as any).lists;
  } else {
    return { added: 0, skipped: 0, error: '词表数据格式不对' };
  }

  const existing = new Set(
    loadLists().map(function (l) {
      return l.id;
    }),
  );
  const users = loadUserLists();
  let added = 0;
  let skipped = 0;
  const now = Date.now();
  for (let i = 0; i < items.length; i++) {
    const list = normalizeImported(items[i], existing, now);
    if (!list) {
      skipped += 1;
      continue;
    }
    existing.add(list.id);
    users.push(list);
    added += 1;
  }
  persistUserLists(users);
  return { added, skipped, error: null };
}

export function loadRoster(): string[] {
  return rosterNames(readKey('wordarena.roster.v1') || '');
}

export function saveRoster(text: string): string[] {
  const names = rosterNames(text);
  writeKey('wordarena.roster.v1', names.join('\n'));
  return names;
}
