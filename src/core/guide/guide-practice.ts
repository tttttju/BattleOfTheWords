import { MAX_LEVEL } from '../progression/collection';
import { applyAnswer, defaultMasteryStore, ensureProfile, starState } from '../learning/mastery';
import type { BattleEvent, BattleQuestion } from '../types';
import { SAMPLE_LISTS } from '../../data/samples';
import { createCoopBattle, FUSION_COST, FUSION_HITS } from '../battle/coop';
import { createBattle } from '../battle/engine';
import { DEFAULT_CONFIG, type PlayerId } from '../types';
import { CAMP_LIMITS, CAMP_GAME, EVIDENCE } from '../modes/forest-camp';
import { BLESSING_BY_ID, type BlessingId } from '../modes/spark-run';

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

// 认识钟表练习：认短针 → 认长针 → 分针走一大格是 5 分钟。
export type ClockPracticeStep = 'short' | 'long' | 'big-tick' | 'done';
export type ClockHandId = 'hour' | 'minute' | 'second';

export function createClockPractice() {
  let step: ClockPracticeStep = 'short';
  const goal = () => step === 'short' ? '第一步：哪根是短针？'
    : step === 'long' ? '第二步：哪根是长针？'
      : step === 'big-tick' ? '第三步：分针走一大格是多少分钟？'
        : '三步都学会了！';
  function pickShort(hand: ClockHandId): boolean {
    if (step !== 'short' || hand !== 'hour') return false;
    step = 'long';
    return true;
  }
  function pickLong(hand: ClockHandId): boolean {
    if (step !== 'long' || hand !== 'minute') return false;
    step = 'big-tick';
    return true;
  }
  function pickBigTick(minutes: number): boolean {
    if (step !== 'big-tick' || minutes !== 5) return false;
    step = 'done';
    return true;
  }
  return {
    state: () => ({ step, goal: goal(), done: step === 'done' }),
    pickShort,
    pickLong,
    pickBigTick,
    reset() { step = 'short'; },
  };
}

export function nextPracticeLevel(level: number) {
  return level >= MAX_LEVEL ? 1 : level + 1;
}

/** 星火奇遇迷你练习：翻牌选 1 张祝福 → 选第 2 关岔路（营地升级 ★2 / 宝箱怪），绝不写入正式存档。 */
export const SPARK_PRACTICE_CARDS: readonly BlessingId[] = ['cocoon_crit', 'chain_bolt', 'cotton_guard'];

export type SparkPracticeStep = 'pick' | 'fork' | 'done';

export function createSparkRunPractice() {
  let step: SparkPracticeStep = 'pick';
  let picked: BlessingId | null = null;
  let tier: 1 | 2 = 1;
  let fork: 'camp' | 'chest' | null = null;

  function pickBlessing(id: BlessingId): boolean {
    if (step !== 'pick' || SPARK_PRACTICE_CARDS.indexOf(id) < 0) return false;
    picked = id;
    tier = 1;
    step = 'fork';
    return true;
  }

  function pickFork(choice: 'camp' | 'chest'): boolean {
    if (step !== 'fork') return false;
    fork = choice;
    if (choice === 'camp') tier = 2;
    step = 'done';
    return true;
  }

  function state() {
    const def = picked ? BLESSING_BY_ID[picked] : null;
    const goal = step === 'pick'
      ? '第一步：点一张星火祝福卡，带进下一关！'
      : step === 'fork'
        ? `已拿到「${def?.name || ''}」！第二步：选第 2 关岔路`
        : fork === 'camp'
          ? `营地补给完成！「${def?.name || ''}」已进化为金色 ★2！`
          : `宝箱怪挑战成功！带着「${def?.name || ''}」多拿 1 个星火宝箱！`;
    return { step, picked, tier, fork, goal, done: step === 'done' };
  }

  function reset() {
    step = 'pick';
    picked = null;
    tier = 1;
    fork = null;
  }

  return { state, pickBlessing, pickFork, reset };
}


// 探索故事练习：用 1 格和 2 格两个包，独立演练点物、重读、换件、撤回和试跑。
export type StoryPracticeGoodId = 'small' | 'big';
export const STORY_PRACTICE_GOODS: readonly { id: StoryPracticeGoodId; name: string; slots: number }[] = [
  { id: 'small', name: '小包', slots: 1 },
  { id: 'big', name: '大包', slots: 2 },
];

export type StoryPracticeStep = 'mailbox' | 'reread' | 'signal' | 'swap' | 'pack' | 'load' | 'done';

export function createStoryPractice() {
  let noteOpen = false;
  let reads = 0;
  let matched = false;
  let packed = false;
  let coins = 0;
  let battery: 'old' | 'good' = 'old';
  let selected: StoryPracticeGoodId | null = null;
  let loaded: StoryPracticeGoodId[] = [];
  let recalled = false;
  let result: string | null = null;

  const goodOf = (id: StoryPracticeGoodId) => STORY_PRACTICE_GOODS.find((g) => g.id === id)!;
  const totalSlots = () => loaded.reduce((n, id) => n + goodOf(id).slots, 0);
  const step = (): StoryPracticeStep => {
    if (result) return 'done';
    if (!noteOpen) return 'mailbox';
    if (!reads) return 'reread';
    if (!matched) return 'signal';
    if (!packed && battery === 'old') return 'swap';
    if (!packed) return 'pack';
    return 'load';
  };
  const canTrial = () => !result && loaded.length === STORY_PRACTICE_GOODS.length && recalled;
  function goal(): string {
    const st = step();
    if (st === 'mailbox') return '点一下邮筒，取出芽的便条。';
    if (st === 'reread') return '再读一遍便条，确认他们搬去了哪里。';
    if (st === 'signal') return '灯号是 two，选出一样多的圆点。';
    if (st === 'swap') return '把旧电池换成好电池，看看检修灯。';
    if (st === 'pack') return '只有一件坏了。换好电池后灯还灭着，该带什么？';
    if (st === 'done') return '七步都练会了！';
    if (!recalled) {
      if (loaded.length < STORY_PRACTICE_GOODS.length) return '点一件货物，再点小船把它装上。';
      return '两件都装上了。点船上的大包，练习撤回。';
    }
    if (loaded.length < STORY_PRACTICE_GOODS.length) return '再把拿回的包装上小船。';
    return '点「试跑」，看看小船装不装得下。';
  }
  function state() {
    return {
      step: step(),
      goal: goal(),
      noteOpen,
      noteText: noteOpen ? EVIDENCE.note.text : '',
      reads,
      battery,
      lampLit: packed,
      coins, ticket: coins === CAMP_GAME.fare,
      selected,
      loaded: loaded.slice(),
      table: STORY_PRACTICE_GOODS.filter((g) => loaded.indexOf(g.id) < 0).map((g) => g.id),
      totalSlots: totalSlots(),
      recalled,
      canTrial: canTrial(),
      result,
    };
  }
  function openMailbox(): boolean {
    if (noteOpen) return false;
    noteOpen = true;
    return true;
  }
  function rereadNote(): boolean {
    if (!noteOpen) return false;
    reads++;
    return true;
  }
  function matchSignal(count: number): boolean {
    if (step() !== 'signal' || count !== 2) return false;
    matched = true;
    return true;
  }
  function swapBattery(): boolean {
    if (step() !== 'swap') return false;
    battery = 'good';
    return true;
  }
  function packPart(part: 'battery' | 'bulb'): boolean {
    if (step() !== 'pack' || part !== 'bulb') return false;
    packed = true;
    battery = 'old';
    return true;
  }
  function selectGood(id: StoryPracticeGoodId): boolean {
    if (step() !== 'load') return false;
    if (loaded.indexOf(id) >= 0 || !STORY_PRACTICE_GOODS.some((g) => g.id === id)) return false;
    selected = selected === id ? null : id;
    return true;
  }
  function loadSelected(): boolean {
    if (step() !== 'load' || !selected || loaded.indexOf(selected) >= 0) return false;
    loaded.push(selected);
    selected = null;
    return true;
  }
  function recallGood(id: StoryPracticeGoodId): boolean {
    if (result) return false;
    const i = loaded.indexOf(id);
    if (i < 0) return false;
    loaded.splice(i, 1);
    recalled = true;
    return true;
  }
  function trialRun(): { ok: boolean; message: string } {
    if (result) return { ok: true, message: result };
    if (!canTrial()) return { ok: false, message: '先把两件货装上，再撤回一次大包，才能试跑。' };
    const total = totalSlots();
    const formula = STORY_PRACTICE_GOODS.map((g) => g.slots).join('＋') + '＝' + total + ' 格';
    result = '试跑成功！' + formula + '，小船最多装 ' + CAMP_LIMITS.boatSlots + ' 格。';
    return { ok: true, message: result };
  }
  function practiceTicket(): boolean {
    if (!result || coins >= CAMP_GAME.fare) return false;
    coins++;
    return true;
  }
  return { state, practiceTicket, openMailbox, rereadNote, matchSignal, swapBattery, packPart, selectGood, loadSelected, recallGood, trialRun };
}
