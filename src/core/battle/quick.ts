import { characterFor } from '../../characters';
import { CAMBRIDGE_LEVELS, cambridgeLevelToWordList, cambridgeTopicToWordList } from '../../data/cambridge';
import { choicePackById, choicePackFor, isBuiltinChoicePack, studyForPack } from '../../data/choice-packs';
import { ENGLISH_GRADE_LISTS } from '../../data/english-grades';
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
  type BattleConfig,
  type BattleParams,
  type CharacterId,
  type ChoicePack,
  type ChoiceSubject,
  type Settings,
  type WordList,
} from '../types';
import { mergeWordLists, validateForBattle } from '../questions/wordlist';

function allEnglishLists(): Map<string, WordList> {
  const map = new Map<string, WordList>();
  const add = (list: WordList) => {
    if (!map.has(list.id)) map.set(list.id, list);
  };
  for (let i = 0; i < SAMPLE_LISTS.length; i++) add(SAMPLE_LISTS[i]);
  for (let i = 0; i < ENGLISH_GRADE_LISTS.length; i++) add(ENGLISH_GRADE_LISTS[i]);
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
  if (!id) return null;
  let found = choicePackById(id);
  if (!found) {
    const custom = loadCustomChoicePacks();
    for (let i = 0; i < custom.length; i++) {
      if (custom[i].id === id && custom[i].subject === subject) {
        found = custom[i];
        break;
      }
    }
  }
  if (!found || !found.questions.length) return null;
  if (isBuiltinChoicePack(found) && !studyForPack(found.id)?.term) {
    const difficulty = settings.choiceDifficulties?.[subject] || 'intermediate';
    const filtered = choicePackFor(subject, difficulty, found.id);
    if (filtered && filtered.questions.length) return { pack: filtered, difficulty };
  }
  return { pack: found };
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

  // 尝试沿用非英语学科
  if (useSaved && src.subject && src.subject !== 'english' && CHOICE_SUBJECTS.includes(src.subject)) {
    const resolved = resolveChoicePack(src.subject, src);
    if (resolved) {
      return {
        listId: resolved.pack.id,
        listName: resolved.pack.name,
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
  }

  // 英语词表
  let listId: string;
  let listName: string;
  let words = defaultEnglishList().words;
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
      listId = picked.length === 1 ? picked[0].id : 'merged:' + JSON.stringify(picked.map((l) => l.id));
      listName = picked.length === 1 ? picked[0].name : picked[0].name + '等 ' + picked.length + ' 份词表';
      words = merged;
    } else {
      const def = defaultEnglishList();
      listId = def.id;
      listName = def.name;
      words = def.words;
    }
  } else {
    const def = defaultEnglishList();
    listId = def.id;
    listName = def.name;
    words = def.words;
  }

  return {
    listId,
    listName,
    words,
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
