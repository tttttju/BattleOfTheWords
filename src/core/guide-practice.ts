import { MAX_LEVEL } from './collection';
import { applyAnswer, defaultMasteryStore, ensureProfile, starState } from './mastery';
import type { BattleEvent, BattleQuestion } from './types';
import { SAMPLE_LISTS } from '../data/samples';
import { createCoopBattle, FUSION_COST, FUSION_HITS } from './coop';
import { createBattle } from './engine';
import { DEFAULT_CONFIG, type PlayerId } from './types';

// 只运行独立的练习引擎，不挂接正式局的计时、档案、战绩和结算。
// 练习中时间冻结，选错时给一次提示，选对才送入引擎。
export function createPractice(mode: 'duel' | 'coop') {
  const words = SAMPLE_LISTS.find(list => list.id === 'builtin-animals')!.words.slice(0, 4);
  // 练习没有时限，也不触发决胜时刻，避免停留过久后示范伤害翻倍。
  const config = { ...DEFAULT_CONFIG, timePerQuestion: 0, feedbackMs: 0, suddenDeathSec: 0 };
  const duel = mode === 'duel' ? createBattle(words, config) : null;
  const coop = mode === 'coop' ? createCoopBattle(words, config, Math.random, 3) : null;
  const battle = duel ?? coop!;
  battle.start(0);
  let side: PlayerId = 'p1';
  let done = false;
  let hint = false;
  let damage = 0;

  function state() {
    const player = battle.state.players[side];
    return {
      side, done, hint, damage, streak: duel?.state.players.p1.combo ?? 0,
      progress: coop ? coop.state.hitsLanded : (done ? config.superCharge : duel!.state.players.p1.charge),
      target: coop ? coop.state.targetHits : config.superCharge,
      question: done ? null : player.question,
    };
  }
  function answer(id: number, index: number) {
    const q = state().question;
    if (!q || q.id !== id) return;
    hint = q.answerIndex !== index;
    if (hint) return;
    if (coop) {
      coop.answer(side, index, 0);
      coop.update(0);
      side = 'p2';
      done = coop.state.outcome === 'cleared';
      return;
    }
    // 经典规则能量满后自动放大招：答对最后一题时，update 会返回 super 事件。
    const events: BattleEvent[] = [...duel!.answer(side, index, 0), ...duel!.update(0)];
    const released = events.find((e): e is Extract<BattleEvent, { type: 'super' }> => e.type === 'super');
    if (released) {
      damage = released.damage;
      done = true;
    }
  }
  return { state, answer };
}

// 从一次模拟失误开始。调用真实的纠错规则，但只操作临时档案。
export function createStarPractice() {
  const profile = ensureProfile(defaultMasteryStore(), '');
  const q: BattleQuestion = { id: 1, mode: 'en2zh', word: { en: 'bridge', zh: '桥' },
    prompt: 'bridge', options: ['树', '桥', '船', '路'], answerIndex: 1 };
  const { item } = applyAnswer(profile, q, false, Date.now());
  function answer(index: number) {
    if (starState(item) === 'dim') applyAnswer(profile, q, index === q.answerIndex, Date.now());
    return starState(item);
  }
  return { q, answer, item };
}

// 先用练习题攒够合体能量，孩子只需要试按两个手印。
export function fusionPractice() {
  const words = SAMPLE_LISTS.find(list => list.id === 'builtin-animals')!.words.slice(0, 4);
  const game = createCoopBattle(words, { ...DEFAULT_CONFIG, feedbackMs: 0, timePerQuestion: 0 },
    Math.random, FUSION_COST * 3 + FUSION_HITS);
  game.start(0);
  for (let n = 0; n < FUSION_COST; n++) {
    for (const side of ['p1', 'p2'] as const) {
      game.answer(side, game.state.players[side].question!.answerIndex, 0);
      game.update(0);
    }
  }
  return game;
}

export function nextPracticeLevel(level: number) {
  return level >= MAX_LEVEL ? 1 : level + 1;
}
