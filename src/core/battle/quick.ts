import { characterFor } from '../../characters';
import { CAMBRIDGE_LEVELS, cambridgeLevelToWordList, cambridgeTopicToWordList } from '../../data/cambridge';
import { choicePackById, choicePackFor, isBuiltinChoicePack, studyForPack } from '../../data/choice-packs';
import { ENGLISH_GRADE_LISTS, ENGLISH_STUDY_GRADES, englishStudyForList } from '../../data/english-grades';
import { SAMPLE_LISTS } from '../../data/samples';
import { AI_PROFILES, adaptiveAiFromProfile } from './ai';
import { profileKey } from '../progression/collection';
import { expedition } from '../modes/forest';
import { available } from '../progression/guardians';
import { lastGame } from './last-game';
import { loadMastery } from '../learning/mastery';
import { loadCustomChoicePacks, loadLists } from '../platform/storage';
import { getUnlockProfile } from '../progression/unlocks';
import { loadCurrentUser, userProfileName } from '../platform/user';
import {
  CHOICE_SUBJECTS,
  DEFAULT_CONFIG,
  HP_PRESETS,
  SUBJECT_LABELS,
  type BattleConfig,
  type BattleParams,
  type CharacterId,
  type ChoicePack,
  type ChoiceSubject,
  type Settings,
  type Subject,
  type WordEntry,
  type WordList,
} from '../types';
import { selectedPack } from '../questions/study';
import { mergeWordLists, validateForBattle } from '../questions/wordlist';

export interface QuickBattlePreview {
  subject: Subject;
  subjectLabel: string;
  packLabel: string;
  /** 短标题，如「数学 · 10以内加法」「英语 · 一年级」 */
  title: string;
  /** 首页一键开打副标题，如「AI · 数学 10以内加法」「双人 · 语文 拼音声调」 */
  subtitle: string;
}

function allEnglishLists(): Map<string, WordList> {
  const map = new Map<string, WordList>();
  const add = (list: WordList) => {
    if (!map.has(list.id)) map.set(list.id, list);
  };
  for (let i = 0; i < SAMPLE_LISTS.length; i++) add(SAMPLE_LISTS[i]);
  for (let i = 0; i < ENGLISH_GRADE_LISTS.length; i++) add(ENGLISH_GRADE_LISTS[i]);
  for (let i = 0; i < ENGLISH_STUDY_GRADES.length; i++) {
    const grade = ENGLISH_STUDY_GRADES[i];
    add(grade.list);
    for (let t = 0; t < grade.terms.length; t++) {
      const term = grade.terms[t];
      add(term.list);
      for (let j = 0; j < term.topics.length; j++) add(term.topics[j].list);
    }
  }
  for (let i = 0; i < CAMBRIDGE_LEVELS.length; i++) {
    const lv = CAMBRIDGE_LEVELS[i];
    add(cambridgeLevelToWordList(lv, false));
    add(cambridgeLevelToWordList(lv, true));
    for (let j = 0; j < lv.topics.length; j++) {
      add(cambridgeTopicToWordList(lv, lv.topics[j], false));
    }
  }
  const custom = loadLists();
  for (let i = 0; i < custom.length; i++) add(custom[i]);
  return map;
}

function defaultEnglishList(): WordList {
  return ENGLISH_GRADE_LISTS[0] || SAMPLE_LISTS[0];
}

function resolveChoicePack(subject: ChoiceSubject, settings: Settings): {
  pack: ChoicePack;
  difficulty?: BattleParams['choiceDifficulty'];
} | null {
  const id = settings.choicePackIds?.[subject];
  let found = id ? choicePackById(id) : null;
  if (id && !found) {
    const custom = loadCustomChoicePacks();
    for (let i = 0; i < custom.length; i++) {
      if (custom[i].id === id && custom[i].subject === subject) {
        found = custom[i];
        break;
      }
    }
  }
  if (!found || found.subject !== subject || !found.questions.length) {
    found = selectedPack(subject);
  }
  if (!found || !found.questions.length) return null;
  if (isBuiltinChoicePack(found) && !studyForPack(found.id)?.term) {
    const difficulty = settings.choiceDifficulties?.[subject] || 'intermediate';
    const filtered = choicePackFor(subject, difficulty, found.id);
    if (filtered && filtered.questions.length) return { pack: filtered, difficulty };
  }
  return { pack: found };
}

function compactLabel(raw: string, maxUnits = 8): string {
  const text = raw.trim().replace(/\s+/g, ' ');
  let units = 0;
  let cut = text.length;
  let overflow = false;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    const w = code <= 0x7f ? 0.55 : 1;
    if (units + w > maxUnits) {
      overflow = true;
      break;
    }
    units += w;
    cut = i + 1;
  }
  if (!overflow) return text;
  // 留出省略号宽度，保证 1920×1080 按钮内单行不溢出
  let trimmed = '';
  let used = 0;
  const limit = Math.max(2, maxUnits - 0.85);
  for (let i = 0; i < cut; i++) {
    const ch = text[i];
    const w = ch.charCodeAt(0) <= 0x7f ? 0.55 : 1;
    if (used + w > limit) break;
    trimmed += ch;
    used += w;
  }
  return (trimmed.trim() || text.slice(0, 1)) + '…';
}

function shortChoicePackLabel(pack: ChoicePack): string {
  const study = studyForPack(pack.id);
  if (study?.topic) return compactLabel(study.topic.name, 8);
  const sep = pack.name.indexOf(' · ');
  const base = sep >= 0 ? pack.name.slice(sep + 3) : pack.name;
  return compactLabel(base || pack.name, 8);
}

function shortWordListLabel(list: WordList): string {
  const study = englishStudyForList(list.id);
  if (study?.topic) return compactLabel(study.topic.name, 8);
  let name = list.name.trim();
  if (name.indexOf(' 整册综合') >= 0) {
    name = name.replace(' 整册综合', '综合');
  } else if (name.indexOf(' · ') >= 0) {
    name = name.replace(' · ', ' ');
  }
  return compactLabel(name, 8);
}

type ResolvedQuickSource =
  | {
      subject: ChoiceSubject;
      listId: string;
      listName: string;
      pack: ChoicePack;
      difficulty?: BattleParams['choiceDifficulty'];
      shortPackLabel: string;
    }
  | {
      subject: 'english';
      listId: string;
      listName: string;
      words: WordEntry[];
      shortPackLabel: string;
    };

function resolveQuickSource(settings: Settings, saved: Settings | null): ResolvedQuickSource {
  const useSaved = Boolean(saved);
  const src = saved || settings;

  // 尝试沿用非英语学科
  if (useSaved && src.subject && src.subject !== 'english' && CHOICE_SUBJECTS.includes(src.subject)) {
    const resolved = resolveChoicePack(src.subject, src);
    if (resolved) {
      return {
        subject: src.subject,
        listId: resolved.pack.id,
        listName: resolved.pack.name,
        pack: resolved.pack,
        difficulty: resolved.difficulty,
        shortPackLabel: shortChoicePackLabel(resolved.pack),
      };
    }
  }

  // 英语词表
  if (useSaved) {
    const byId = allEnglishLists();
    const ids = src.selectedListIds && src.selectedListIds.length ? src.selectedListIds : [src.lastListId];
    const picked: WordList[] = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      const found = id ? byId.get(id) : undefined;
      if (found) picked.push(found);
    }
    const merged = picked.length > 1 ? mergeWordLists(picked) : picked[0]?.words || [];
    if (picked.length > 0 && !validateForBattle(merged)) {
      const listId = picked.length === 1 ? picked[0].id : 'merged:' + JSON.stringify(picked.map((l) => l.id));
      const listName = picked.length === 1 ? picked[0].name : picked[0].name + '等 ' + picked.length + ' 份词表';
      const shortPackLabel = picked.length === 1
        ? shortWordListLabel(picked[0])
        : `${compactLabel(shortWordListLabel(picked[0]), 5)}等${picked.length}份`;
      return { subject: 'english', listId, listName, words: merged, shortPackLabel };
    }
  }

  const def = defaultEnglishList();
  return {
    subject: 'english',
    listId: def.id,
    listName: def.name,
    words: def.words,
    shortPackLabel: shortWordListLabel(def),
  };
}

/**
 * 首页一键开打副标题预览（纯函数，与 quickBattle 解析逻辑共享同一题源判定）：
 * - 返回短标题（如「数学 · 10以内加法」「英语 · 一年级」）和单行副标题（如「AI · 数学 10以内加法」「双人 · 语文 拼音声调」）。
 */
export function quickBattlePreview(
  settings: Settings,
  players: 1 | 2,
  saved: Settings | null = lastGame(),
): QuickBattlePreview {
  const resolved = resolveQuickSource(settings, saved);
  const subjectLabel = SUBJECT_LABELS[resolved.subject] || '英语';
  const packLabel = resolved.shortPackLabel;
  const title = `${subjectLabel} · ${packLabel}`;
  const modeTag = players === 1 ? 'AI' : '双人';
  const subtitle = `${modeTag} · ${subjectLabel} ${packLabel}`;
  return {
    subject: resolved.subject,
    subjectLabel,
    packLabel,
    title,
    subtitle,
  };
}

function resolveHero(id: CharacterId | undefined, fallback: CharacterId): CharacterId {
  if (!id) return fallback;
  const def = characterFor(id);
  return def.id === id ? id : fallback;
}

function suddenDeathForHp(hp: number): number {
  for (let i = 0; i < HP_PRESETS.length; i++) {
    if (HP_PRESETS[i].hp === hp) return HP_PRESETS[i].suddenDeathSec;
  }
  return DEFAULT_CONFIG.suddenDeathSec ?? 120;
}

/**
 * 首页一键快速开局：
 * - 有可用上次配置时，沿用其学科、词表/题包与角色；若资源已失效则自动回退到默认一年级词表。
 * - 首次无记录时，使用默认快速局（英语一年级、焰对霜、短局 3000 血、每题不限时）。
 * - players === 1 按当前玩家近 7 天正确率自适应匹配 AI（样本不足回退中档）；players === 2 为双人同屏对战。
 */
export function quickBattle(
  settings: Settings,
  players: 1 | 2,
  saved: Settings | null = lastGame(),
  now = Date.now(),
): BattleParams {
  const useSaved = Boolean(saved);
  const src = saved || settings;
  const p1Char = useSaved ? resolveHero(src.chars?.p1, 'blaze') : 'blaze';
  const p2Char = useSaved ? resolveHero(src.chars?.p2, 'frost') : 'frost';

  const baseConfig: BattleConfig = useSaved
    ? {
        ...DEFAULT_CONFIG,
        ...src.config,
        damageLadder: (src.config.damageLadder || DEFAULT_CONFIG.damageLadder).slice(),
        suddenDeathSec: suddenDeathForHp(src.config.maxHp || DEFAULT_CONFIG.maxHp),
      }
    : {
        ...DEFAULT_CONFIG,
        damageLadder: DEFAULT_CONFIG.damageLadder.slice(),
        mode: 'en2zh',
        maxHp: 3000,
        suddenDeathSec: suddenDeathForHp(3000),
        timePerQuestion: 0,
      };

  // 如果上次是听音题但本机无语音支持风险，保持 en2zh 或原模式（离线内置词表均有音频，直接沿用）
  if (baseConfig.mode === 'pic2en') {
    baseConfig.mode = 'en2zh';
  }

  const p1Name = (src.names?.p1 || '').trim();
  const profileKey = p1Name || (() => {
    const cur = loadCurrentUser();
    return cur ? userProfileName(cur) : '';
  })();
  const ai = players === 1 ? adaptiveAiFromProfile(loadMastery().players[profileKey], now) : null;
  const p2Name = ai ? AI_PROFILES[ai].label : (src.names?.p2 || '').trim();
  const fairPlay = players === 2 && Boolean(src.fairPlay);

  const resolved = resolveQuickSource(settings, saved);
  if (resolved.subject !== 'english') {
    return {
      listId: resolved.listId,
      listName: resolved.listName,
      words: [],
      choicePack: resolved.pack,
      choiceDifficulty: resolved.difficulty,
      config: baseConfig,
      chars: { p1: p1Char, p2: p2Char },
      names: { p1: p1Name, p2: p2Name },
      ai,
      playMode: 'duel',
      fairPlay,
      quick: true,
    };
  }

  return {
    listId: resolved.listId,
    listName: resolved.listName,
    words: resolved.words,
    config: baseConfig,
    chars: { p1: p1Char, p2: p2Char },
    names: { p1: p1Name, p2: p2Name },
    ai,
    playMode: 'duel',
    fairPlay,
    quick: true,
  };
}

/**
 * 星火远征地图一键「直接出发」：沿用当前学科、题包/词表与已解锁角色，按合作远征规则生成开战参数。
 */
export function quickForestBattle(settings: Settings, level: number, solo: boolean): BattleParams {
  const base = quickBattle(settings, 2, settings);
  const ai = solo ? null : (settings.ai || null);
  const names = { p1: base.names.p1, p2: ai ? AI_PROFILES[ai].label : base.names.p2 };
  const chars = { ...base.chars };
  const seats = { names, ai };
  for (const side of ['p1', 'p2'] as const) {
    if (side === 'p2' && solo) continue;
    const glory = getUnlockProfile(profileKey(seats, side)).glory.total;
    if (!available(chars[side], glory)) {
      chars[side] = side === 'p1' ? 'blaze' : 'frost';
    }
  }
  const params: BattleParams = {
    ...base,
    chars,
    names,
    ai,
    quick: undefined,
    config: {
      ...base.config,
      timePerQuestion: 0,
    },
  };
  return expedition(params, level, solo);
}
