import { beforeEach, expect, it } from 'vitest';
import { actionCounts, finishTrial, loadTrial, newTrial, participant, saveTrial, trialBattle } from '../src/core/modes/trial';
import { removeKey, writeKey } from '../src/core/platform/kv';
import { lastGame, rememberGame } from '../src/core/battle/last-game';
import { loadSettings } from '../src/core/platform/storage';
import { createBattle } from '../src/core/battle/engine';
import { createCoopBattle } from '../src/core/battle/coop';

beforeEach(() => {
  removeKey('wordarena.trial.v1');
  removeKey('wordarena.last-game.v1');
});

it('试玩前两局固定角色，第三局换边，第四局沿用选角，未观察保持空白', () => {
  const group = newTrial();
  group.chars = { p1: 'volt', p2: 'chime' };
  saveTrial(group);
  for (let i = 0; i < 4; i++) {
    const g = loadTrial()!;
    const p = trialBattle(g)!;
    expect(p.names.p1).toBe(i < 2 ? '1号' : '2号');
    expect(p.names.p2).toBe(i < 2 ? '2号' : '1号');
    expect(p.chars.p1).toBe(i < 2 ? 'blaze' : 'volt');
    expect(Boolean(p.config.heroes)).toBe(i === 1 || i === 2);
    expect(p.config.boostMultiplier).toBe(i === 1 || i === 2 ? 1.5 : 1);
    expect(p.config.dragon).toBe(i === 3 ? 'short' : undefined);
    const summary = i === 3 ? createCoopBattle(p.words,p.config).summary() : createBattle(p.words,p.config).summary();
    const counts = actionCounts();
    counts.p1.burst = 1;
    finishTrial(p,summary,counts);
    finishTrial(p,summary,counts);
    expect(loadTrial()!.rounds).toHaveLength(i + 1);
    expect(loadTrial()!.rounds[i].sides.p2.actions.burst).toBe(0);
  }
  const end = loadTrial()!;
  expect(trialBattle(end)).toBeNull();
  expect(end.ratings).toEqual({p1:[0,0,0],p2:[0,0,0]});
  expect(end.rounds[3].sides.p1.participant).toBe(participant(3,'p1'));
});

it('切组后旧局不得覆盖新记录，异常记录可恢复', () => {
  const g = newTrial();
  saveTrial(g);
  const p = trialBattle(g)!;
  const next = newTrial();
  next.started = g.started + 1000;
  saveTrial(next);
  finishTrial(p,createBattle(p.words,p.config).summary(),actionCounts());
  expect(loadTrial()).toEqual(next);
  writeKey('wordarena.trial.v1', JSON.stringify({...next, rounds:[{}]}));
  expect(loadTrial()).toBeNull();
  writeKey('wordarena.trial.v1','{');
  expect(loadTrial()).toBeNull();
});

it('一键再玩只记上次开局快照，不跟随草稿和试玩修改', () => {
  expect(lastGame()).toBeNull();
  const settings = loadSettings();
  settings.subject = 'english';
  settings.lastListId = 'builtin-animals';
  settings.playMode = 'coop';
  settings.dragonMode = 'long';
  rememberGame(settings);
  settings.dragonMode = 'short';
  saveTrial(newTrial());
  expect(lastGame()?.dragonMode).toBe('long');
  settings.subject = 'math';
  settings.choicePackIds = { math:'pack-1' };
  rememberGame(settings);
  expect(lastGame()?.choicePackIds?.math).toBe('pack-1');
  settings.config.maxHp = -1;
  rememberGame(settings);
  expect(lastGame()).toBeNull();
  writeKey('wordarena.last-game.v1','invalid');
  expect(lastGame()).toBeNull();
});
