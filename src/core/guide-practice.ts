import { SAMPLE_LISTS } from '../data/samples';
import { createCoopBattle } from './coop';
import { createBattle } from './engine';
import { DEFAULT_CONFIG, type PlayerId } from './types';

// 只运行独立的练习引擎，不挂接正式局的计时、档案、战绩和结算。
// 练习中时间冻结，选错时给一次提示，选对才送入引擎。
export function createPractice(mode: 'duel' | 'coop') {
  const words = SAMPLE_LISTS.find(list => list.id === 'builtin-animals')!.words.slice(0, 4);
  const config = { ...DEFAULT_CONFIG, timePerQuestion: 0, feedbackMs: 0 };
  const duel = mode === 'duel' ? createBattle(words, config) : null;
  const coop = mode === 'coop' ? createCoopBattle(words, config, Math.random, 3) : null;
  const battle = duel ?? coop!;
  battle.start(0);
  let side: PlayerId = 'p1';
  let done = false;
  let hint = false;
  let damage = 0;

  function state() {
    const ready = !!duel?.state.players.p1.superReady;
    const player = battle.state.players[side];
    return {
      side, ready, done, hint, damage,
      progress: coop ? coop.state.hitsLanded : duel!.state.players.p1.charge,
      target: coop ? coop.state.targetHits : config.superCharge,
      question: done || ready ? null : player.question,
    };
  }
  function answer(id: number, index: number) {
    const q = state().question;
    if (!q || q.id !== id) return;
    hint = q.answerIndex !== index;
    if (hint) return;
    battle.answer(side, index, 0);
    battle.update(0);
    if (coop) {
      side = 'p2';
      done = coop.state.outcome === 'cleared';
    }
  }
  function release() {
    if (!duel || !state().ready) return;
    const before = duel.state.players.p2.hp;
    duel.releaseSuper('p1', 0);
    damage = before - duel.state.players.p2.hp;
    done = true;
  }
  return { state, answer, release };
}
