import { guardian } from '../progression/guardians';
import { rosterNames } from '../battle/roster';
import { ENGLISH_GRADE_LISTS } from '../../data/english-grades';
import { SAMPLE_LISTS } from '../../data/samples';
import { COOP_TARGET_HITS_DEFAULT, normalizeCoopTargetHits } from '../battle/coop';
import { isDefaultShortcuts, normalizeShortcuts } from './shortcuts';
import { normalizeBgmTracks } from '../../audio/bgm-options';
import { CHOICE_SUBJECTS, DEFAULT_CONFIG, type CharacterId, type ChoiceDifficulty, type ChoiceEntry, type ChoiceVisualSpec, type ClockMeta, type ChoicePack, type Settings, type WordList } from '../types';

const KEY_LISTS = 'wordarena.lists.v1';
const KEY_SETTINGS = 'wordarena.settings.v1';
const KEY_CHOICE_PACKS = 'wordarena.choicepacks.v1';

const memStore: Record<string, string> = {};

function isCharId(v: unknown): v is CharacterId {
  return (
    v === 'blaze' || v === 'frost' || v === 'volt' || v === 'titan' ||
    v === 'sprout' || v === 'nova' || v === 'tide' || v === 'breeze' ||
    v === 'dune' || v === 'ink' || v === 'chime' || v === 'luna' ||
    v === 'wukong' || v === 'bajie' || v === 'wujing' || v === 'bailong' ||
    v === 'tieshan' || v === 'bullking' || v === 'erlang' || v === 'nezha' || v === 'jingwei' || v === 'kui' || v === 'luwu' || v === 'bifang' ||
    v === 'dijiang' || v === 'bo' || v === 'huan' || v === 'luoyu' || !!guardian(v) ||
    v === 'pet-p1' || v === 'pet-p2'
  );
}

function migrateLegacyPresetChar(charId: CharacterId, slot: 'pet-p1' | 'pet-p2'): CharacterId {
  if (charId !== slot) return charId;
  const preset = readKey('wordarena.preset.' + slot);
  if (preset === 'dune' || preset === 'ink' || preset === 'chime' || preset === 'luna') {
    return preset;
  }
  return charId;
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
      autoSuper: DEFAULT_CONFIG.autoSuper,
      superDamage: DEFAULT_CONFIG.superDamage,
      shields: DEFAULT_CONFIG.shields,
      feedbackMs: DEFAULT_CONFIG.feedbackMs,
      mode: DEFAULT_CONFIG.mode,
      victimChargeEvery: DEFAULT_CONFIG.victimChargeEvery,
      redHpRatio: DEFAULT_CONFIG.redHpRatio,
      redSuperDamage: DEFAULT_CONFIG.redSuperDamage,
      boostMultiplier: DEFAULT_CONFIG.boostMultiplier,
      boostQuestions: DEFAULT_CONFIG.boostQuestions,
      suddenDeathSec: DEFAULT_CONFIG.suddenDeathSec,
      suddenMultiplier: DEFAULT_CONFIG.suddenMultiplier,
    },
    coopTargetHits: COOP_TARGET_HITS_DEFAULT,
    fairPlay: true,
    advancedRules: false,
    lastListId: null,
    chars: { p1: 'blaze', p2: 'frost' },
    names: { p1: '', p2: '' },
    theme: 'night',
    soundStyle: 'arcade',
    lowFx: false,
    renderMode: 'auto',
    ai: null,
    muted: false,
    charVoice: true,
    bgm: true,
    nightQuiet: false,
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
    ...(list.listGroup ? { listGroup: list.listGroup } : {}),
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
          item.grade === '小学' || item.grade === '初中' || item.grade === '高中' || item.grade === '拓展' || item.grade === '其他'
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
  if (v === '小学' || v === '初中' || v === '高中' || v === '拓展' || v === '其他') return v;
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

function parseDifficulty(value: unknown): ChoiceDifficulty | undefined {
  if (value === 'basic' || value === 'intermediate' || value === 'challenge') return value;
  return undefined;
}

export function loadSettings(): Settings {
  return parseSettings(readKey(KEY_SETTINGS));
}

export function parseSettings(raw: string | null): Settings {
  const d = defaultSettings();
  if (!raw) return d;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return d;
    const subject = p.subject === 'english' ? 'english' : CHOICE_SUBJECTS.find(item => item === p.subject);
    if (subject) d.subject = subject;
    for (const item of CHOICE_SUBJECTS) {
      const saved = parseDifficulty(p.choiceDifficulties?.[item]);
      const difficulty = saved || (item === 'math' ? parseDifficulty(p.mathDifficulty) : undefined);
      if (difficulty) {
        if (!d.choiceDifficulties) d.choiceDifficulties = {};
        d.choiceDifficulties[item] = difficulty;
      }
    }
    if (p.choicePackIds && typeof p.choicePackIds === 'object') {
      const nextIds: Partial<Record<(typeof CHOICE_SUBJECTS)[number], string>> = {};
      for (const item of CHOICE_SUBJECTS) {
        const id = p.choicePackIds[item];
        if (typeof id === 'string' && id) nextIds[item] = id;
      }
      if (Object.keys(nextIds).length) d.choicePackIds = nextIds;
    }
    if (
      p.theme === 'academy' || p.theme === 'sunset' ||
      p.theme === 'aurora' || p.theme === 'abyss' || p.theme === 'scroll' || p.theme === 'cosmos'
    ) d.theme = p.theme;
    if (p.soundStyle === 'arcade' || p.soundStyle === 'playful' || p.soundStyle === 'quiet') {
      d.soundStyle = p.soundStyle;
    }
    if (typeof p.lowFx === 'boolean') d.lowFx = p.lowFx;
    if (p.renderMode === '2d' || p.renderMode === '3d' || p.renderMode === 'auto') d.renderMode = p.renderMode;
    if (p.ai === 'easy' || p.ai === 'normal' || p.ai === 'hard' || p.ai === null) {
      d.ai = p.ai;
    }
    if (p.playMode === 'duel' || p.playMode === 'coop') d.playMode = p.playMode;
    if (d.playMode === 'coop' && (p.dragonMode === 'short' || p.dragonMode === 'long')) d.dragonMode = p.dragonMode;
    d.coopTargetHits = normalizeCoopTargetHits(p.coopTargetHits);
    d.fairPlay = typeof p.fairPlay === 'boolean' ? p.fairPlay : true;
    if (typeof p.advancedRules === 'boolean') d.advancedRules = p.advancedRules;
    if (typeof p.muted === 'boolean') d.muted = p.muted;
    if (typeof p.bgm === 'boolean') d.bgm = p.bgm;
    if (typeof p.nightQuiet === 'boolean') d.nightQuiet = p.nightQuiet;
    const tracks = normalizeBgmTracks(p.bgmTracks);
    if (Object.keys(tracks).length) d.bgmTracks = tracks;
    if (typeof p.charVoice === 'boolean') d.charVoice = p.charVoice;
    if (typeof p.autoReadPrompt === 'boolean') d.autoReadPrompt = p.autoReadPrompt;
    if (p.lastListId === null || typeof p.lastListId === 'string') d.lastListId = p.lastListId;
    if (Array.isArray(p.selectedListIds)) {
      d.selectedListIds = p.selectedListIds.filter((id: unknown) => typeof id === 'string');
    }
    if (p.shortcuts && typeof p.shortcuts === 'object') {
      const normalized = normalizeShortcuts(p.shortcuts);
      if (!isDefaultShortcuts(normalized)) d.shortcuts = normalized;
    }
    if (p.names && typeof p.names === 'object') {
      if (typeof p.names.p1 === 'string') d.names.p1 = p.names.p1;
      if (typeof p.names.p2 === 'string') d.names.p2 = p.names.p2;
    }
    if (p.chars && typeof p.chars === 'object') {
      const c1 = isCharId(p.chars.p1) ? p.chars.p1 : 'blaze';
      const c2 = isCharId(p.chars.p2) ? p.chars.p2 : 'frost';
      d.chars.p1 = migrateLegacyPresetChar(c1, 'pet-p1');
      d.chars.p2 = migrateLegacyPresetChar(c2, 'pet-p2');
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
      // 充能门槛与自动释放属于版本规则，不沿用旧存档里的数值（旧版为 3 题手动释放）。
      if (typeof c.superDamage === 'number') d.config.superDamage = c.superDamage;
      if (typeof c.shields === 'number') d.config.shields = c.shields;
      if (typeof c.feedbackMs === 'number') d.config.feedbackMs = c.feedbackMs;
      if (c.mode === 'en2zh' || c.mode === 'zh2en' || c.mode === 'mixed' || c.mode === 'listen' || c.mode === 'pic2en') d.config.mode = c.mode;
      if (typeof c.victimChargeEvery === 'number' && c.victimChargeEvery >= 0 && c.victimChargeEvery <= 6) {
        d.config.victimChargeEvery = Math.floor(c.victimChargeEvery);
      }
      if (typeof c.redHpRatio === 'number' && c.redHpRatio >= 0 && c.redHpRatio <= 1) {
        d.config.redHpRatio = c.redHpRatio;
      }
      if (typeof c.redSuperDamage === 'number' && c.redSuperDamage > 0) d.config.redSuperDamage = c.redSuperDamage;
      if (typeof c.boostMultiplier === 'number' && c.boostMultiplier >= 1 && c.boostMultiplier <= 3) {
        d.config.boostMultiplier = c.boostMultiplier;
      }
      if (typeof c.boostQuestions === 'number' && c.boostQuestions >= 0 && c.boostQuestions <= 10) {
        d.config.boostQuestions = Math.floor(c.boostQuestions);
      }
      if (typeof c.suddenDeathSec === 'number' && c.suddenDeathSec >= 0 && c.suddenDeathSec <= 900) {
        d.config.suddenDeathSec = Math.floor(c.suddenDeathSec);
      }
      if (typeof c.suddenMultiplier === 'number' && c.suddenMultiplier >= 1 && c.suddenMultiplier <= 4) {
        d.config.suddenMultiplier = c.suddenMultiplier;
      }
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
  const builtin = SAMPLE_LISTS.map(cloneList).concat(ENGLISH_GRADE_LISTS.map(cloneList));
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
    return { added: 0, skipped: 0, error: '这份词表文件格式不对，请确认是从星火学院导出的词表文件' };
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

// ---------------------------------------------------------------------
// 自建题包
// ---------------------------------------------------------------------

function isChoiceSubject(value: unknown): value is ChoicePack['subject'] {
  return CHOICE_SUBJECTS.indexOf(value as ChoicePack['subject']) >= 0;
}

function cloneChoiceEntry(entry: ChoiceEntry): ChoiceEntry {
  return {
    id: entry.id,
    difficulty: entry.difficulty,
    prompt: entry.prompt,
    answer: entry.answer,
    distractors: [entry.distractors[0], entry.distractors[1], entry.distractors[2]],
    ...(entry.explanation ? { explanation: entry.explanation } : {}),
    ...(entry.clock ? { clock: cloneClockMeta(entry.clock) } : {}),
    ...(entry.visual ? { visual: cloneVisualSpec(entry.visual) } : {}),
    ...(entry.skillId ? { skillId: entry.skillId } : {}),
  };
}

function cloneVisualSpec(spec: ChoiceVisualSpec): ChoiceVisualSpec {
  if (spec.kind === 'number-line') {
    return {
      kind: 'number-line',
      min: spec.min,
      max: spec.max,
      step: spec.step,
      ...(spec.marks ? { marks: spec.marks.slice() } : {}),
      ...(spec.hiddenValue !== undefined ? { hiddenValue: spec.hiddenValue } : {}),
      ...(spec.markerAt !== undefined ? { markerAt: spec.markerAt } : {}),
      ...(spec.jumps ? { jumps: spec.jumps.map((j) => ({ from: j.from, to: j.to, ...(j.label ? { label: j.label } : {}) })) } : {}),
      ...(spec.caption ? { caption: spec.caption } : {}),
    };
  }
  if (spec.kind === 'fraction-grid') {
    return {
      kind: 'fraction-grid',
      shape: spec.shape,
      total: spec.total,
      shaded: spec.shaded,
      ...(spec.rows !== undefined ? { rows: spec.rows } : {}),
      ...(spec.cols !== undefined ? { cols: spec.cols } : {}),
      ...(spec.cells ? { cells: spec.cells.map((c) => [c[0], c[1]] as const) } : {}),
      ...(spec.heights ? { heights: spec.heights.map((row) => row.slice()) } : {}),
      ...(spec.highlightPerimeter ? { highlightPerimeter: true } : {}),
      ...(spec.caption ? { caption: spec.caption } : {}),
    };
  }
  if (spec.kind === 'bar-chart') {
    return {
      kind: 'bar-chart',
      ...(spec.title ? { title: spec.title } : {}),
      ...(spec.unit ? { unit: spec.unit } : {}),
      max: spec.max,
      ...(spec.step !== undefined ? { step: spec.step } : {}),
      bars: spec.bars.map((b) => ({ label: b.label, value: b.value })),
    };
  }
  return {
    kind: 'money-price',
    items: spec.items.map((it) => ({ label: it.label, jiao: it.jiao, ...(it.count !== undefined ? { count: it.count } : {}) })),
    ...(spec.paidJiao !== undefined ? { paidJiao: spec.paidJiao } : {}),
    ...(spec.caption ? { caption: spec.caption } : {}),
  };
}

function validVisualSpec(raw: any): ChoiceVisualSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  if (raw.kind === 'number-line') {
    if (typeof raw.min !== 'number' || typeof raw.max !== 'number' || typeof raw.step !== 'number' || raw.step <= 0 || raw.max <= raw.min) {
      return undefined;
    }
    return cloneVisualSpec(raw as ChoiceVisualSpec);
  }
  if (raw.kind === 'fraction-grid') {
    if (raw.shape !== 'circle' && raw.shape !== 'bar' && raw.shape !== 'grid' && raw.shape !== 'cubes') return undefined;
    if (!Number.isInteger(raw.total) || raw.total <= 0 || !Number.isInteger(raw.shaded) || raw.shaded < 0) return undefined;
    return cloneVisualSpec(raw as ChoiceVisualSpec);
  }
  if (raw.kind === 'bar-chart') {
    if (typeof raw.max !== 'number' || raw.max <= 0 || !Array.isArray(raw.bars) || raw.bars.length === 0) return undefined;
    for (const b of raw.bars) {
      if (!b || typeof b.label !== 'string' || typeof b.value !== 'number' || b.value < 0) return undefined;
    }
    return cloneVisualSpec(raw as ChoiceVisualSpec);
  }
  if (raw.kind === 'money-price') {
    if (!Array.isArray(raw.items) || raw.items.length === 0) return undefined;
    for (const it of raw.items) {
      if (!it || typeof it.label !== 'string' || typeof it.jiao !== 'number' || it.jiao < 0) return undefined;
    }
    return cloneVisualSpec(raw as ChoiceVisualSpec);
  }
  return undefined;
}

function cloneClockSpec(face: ClockMeta['faces'][number]) {
  return {
    hour: face.hour,
    minute: face.minute,
    ...(face.second !== undefined ? { second: face.second } : {}),
    ...(face.caption ? { caption: face.caption } : {}),
    ...(face.minuteTicks ? { minuteTicks: true } : {}),
    ...(face.snapHour ? { snapHour: true } : {}),
  };
}

/** 只保留结构合法的钟面数据；表单自建/损坏数据里的任意 clock 一律丢弃。 */
function cloneClockMeta(meta: ClockMeta): ClockMeta {
  let optionFaces: Record<string, ClockMeta['faces'][number]> | undefined;
  if (meta.optionFaces) {
    optionFaces = {};
    for (const key of Object.keys(meta.optionFaces)) {
      optionFaces[key] = cloneClockSpec(meta.optionFaces[key]);
    }
  }
  return {
    skill: meta.skill,
    faces: meta.faces.map(cloneClockSpec),
    kinds: [meta.kinds[0], meta.kinds[1], meta.kinds[2]],
    ...(optionFaces ? { optionFaces } : {}),
  };
}

function validClockSpec(face: any): ClockMeta['faces'][number] | undefined {
  if (!face || typeof face !== 'object') return undefined;
  if (!Number.isInteger(face.hour) || face.hour < 1 || face.hour > 12) return undefined;
  if (!Number.isInteger(face.minute) || face.minute < 0 || face.minute > 59) return undefined;
  if (face.second !== undefined && (!Number.isInteger(face.second) || face.second < 0 || face.second > 59)) return undefined;
  if (face.caption !== undefined && typeof face.caption !== 'string') return undefined;
  return cloneClockSpec(face);
}

function validClockMeta(raw: any): ClockMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  if (typeof raw.skill !== 'string' || !raw.skill) return undefined;
  if (!Array.isArray(raw.faces) || raw.faces.length > 2) return undefined;
  const faces = [];
  for (const face of raw.faces) {
    const valid = validClockSpec(face);
    if (!valid) return undefined;
    faces.push(valid);
  }
  let optionFaces: Record<string, ClockMeta['faces'][number]> | undefined;
  if (raw.optionFaces !== undefined) {
    if (!raw.optionFaces || typeof raw.optionFaces !== 'object' || Array.isArray(raw.optionFaces)) return undefined;
    const keys = Object.keys(raw.optionFaces);
    if (keys.length !== 4) return undefined;
    optionFaces = {};
    for (const key of keys) {
      const valid = validClockSpec(raw.optionFaces[key]);
      if (!valid) return undefined;
      optionFaces[key] = valid;
    }
  }
  if (faces.length === 0 && !optionFaces) return undefined;
  if (!Array.isArray(raw.kinds) || raw.kinds.length !== 3) return undefined;
  if (!raw.kinds.every((kind: unknown) => typeof kind === 'string' && kind.length > 0)) return undefined;
  return {
    skill: raw.skill,
    faces,
    kinds: [raw.kinds[0], raw.kinds[1], raw.kinds[2]],
    ...(optionFaces ? { optionFaces } : {}),
  };
}

function cloneChoicePack(pack: ChoicePack): ChoicePack {
  return {
    id: pack.id,
    subject: pack.subject,
    name: pack.name,
    grade: pack.grade,
    unit: pack.unit || '',
    questions: pack.questions.map(cloneChoiceEntry),
    builtin: false,
    createdAt: pack.createdAt || Date.now(),
    updatedAt: pack.updatedAt || Date.now(),
  };
}

function normalizeChoiceEntry(item: any): ChoiceEntry | null {
  if (!item || typeof item !== 'object') return null;
  // 自建/损坏数据里的 clock / visual 字段必须结构完整，否则整题丢弃（图形题只由内置专题或错题包生成）。
  let clock: ClockMeta | undefined;
  if ('clock' in item || 'Clock' in item) {
    clock = validClockMeta(item.clock);
    if (!clock) return null;
  }
  let visual: ChoiceVisualSpec | undefined;
  if ('visual' in item || 'Visual' in item) {
    visual = validVisualSpec(item.visual);
    if (!visual) return null;
  }
  if (typeof item.id !== 'string' || !item.id) return null;
  if (item.difficulty !== 'basic' && item.difficulty !== 'intermediate' && item.difficulty !== 'challenge') return null;
  if (typeof item.prompt !== 'string' || !item.prompt.trim()) return null;
  if (typeof item.answer !== 'string' || !item.answer.trim()) return null;
  if (!Array.isArray(item.distractors) || item.distractors.length !== 3) return null;
  const distractors: string[] = [];
  for (let i = 0; i < 3; i++) {
    if (typeof item.distractors[i] !== 'string' || !item.distractors[i].trim()) return null;
    distractors.push(item.distractors[i]);
  }
  if (new Set([item.answer, ...distractors]).size !== 4) return null;
  return {
    id: item.id,
    difficulty: item.difficulty,
    prompt: item.prompt,
    answer: item.answer,
    distractors: [distractors[0], distractors[1], distractors[2]],
    ...(typeof item.explanation === 'string' && item.explanation ? { explanation: item.explanation } : {}),
    ...(clock ? { clock: cloneClockMeta(clock) } : {}),
    ...(visual ? { visual: cloneVisualSpec(visual) } : {}),
    ...(typeof item.skillId === 'string' && item.skillId ? { skillId: item.skillId } : {}),
  };
}

function normalizeChoicePack(item: any, now: number): ChoicePack | null {
  if (!item || typeof item !== 'object') return null;
  if (typeof item.id !== 'string' || !item.id || item.id.indexOf('builtin-') === 0) return null;
  if (typeof item.name !== 'string' || !item.name.trim()) return null;
  if (!isChoiceSubject(item.subject)) return null;
  if (!Array.isArray(item.questions)) return null;
  const questions: ChoiceEntry[] = [];
  for (let i = 0; i < item.questions.length; i++) {
    const entry = normalizeChoiceEntry(item.questions[i]);
    if (entry) questions.push(entry);
  }
  if (!questions.length) return null;
  return {
    id: item.id,
    subject: item.subject,
    name: item.name,
    grade: validGrade(item.grade),
    unit: typeof item.unit === 'string' ? item.unit : '',
    questions,
    builtin: false,
    createdAt: typeof item.createdAt === 'number' ? item.createdAt : now,
    updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : now,
  };
}

export function loadCustomChoicePacks(): ChoicePack[] {
  const raw = readKey(KEY_CHOICE_PACKS);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    const out: ChoicePack[] = [];
    for (let i = 0; i < parsed.length; i++) {
      const pack = normalizeChoicePack(parsed[i], now);
      if (pack) out.push(pack);
    }
    out.sort(function (a, b) {
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return out;
  } catch {
    return [];
  }
}

function persistChoicePacks(packs: ChoicePack[]): void {
  writeKey(KEY_CHOICE_PACKS, JSON.stringify(packs));
}

export function getCustomChoicePack(id: string): ChoicePack | null {
  const packs = loadCustomChoicePacks();
  for (let i = 0; i < packs.length; i++) {
    if (packs[i].id === id) return packs[i];
  }
  return null;
}

export function saveChoicePack(pack: ChoicePack): void {
  if (pack.builtin || pack.id.indexOf('builtin-') === 0) return;
  const packs = loadCustomChoicePacks();
  const now = Date.now();
  const saved: ChoicePack = { ...cloneChoicePack(pack), updatedAt: now };
  let found = false;
  for (let i = 0; i < packs.length; i++) {
    if (packs[i].id === saved.id) {
      packs[i] = saved;
      found = true;
      break;
    }
  }
  if (!found) packs.push(saved);
  persistChoicePacks(packs);
}

export function deleteChoicePack(id: string): void {
  if (id.indexOf('builtin-') === 0) return;
  persistChoicePacks(loadCustomChoicePacks().filter(function (pack) {
    return pack.id !== id;
  }));
}
