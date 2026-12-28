import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fusionPractice } from '../src/core/guide/guide-practice';
import { FUSION_COST, FUSION_HITS } from '../src/core/battle/coop';
import { COSTUMES, COSTUME_STEP, fusionMove, canWear, PARTY_EVERY } from '../src/core/progression/festival';
import { LESSONS } from '../src/core/guide/guide';
import { equipUnlockItem, getUnlockProfile } from '../src/core/progression/unlocks';

describe('幻兽合体', () => {
  it('先后按下，两侧各算一次，暂停不能消耗', () => {
    const game = fusionPractice();
    expect(game.state.fusionCharge).toBe(FUSION_COST);
    game.joinHands('p2', 1);
    expect(game.joinHands('p2', 2)).toEqual([]);
    game.pause(3);
    expect(game.joinHands('p1', 4)).toEqual([]);
    game.resume(5);
    expect(game.joinHands('p1', 6).filter(e => e.type === 'hit')).toHaveLength(FUSION_HITS);
    expect(game.state.outcome).toBe('cleared');
    expect(game.state.fusionCharge).toBe(0);
    expect(game.joinHands('p1', 7)).toEqual([]);
  });
  it('最后一击封顶，倒地和远征不能合体', () => {
    const game = fusionPractice();
    game.state.config.forest = 0;
    expect(game.fusionReady()).toBe(false);
    delete game.state.config.forest;
    game.state.players.p2.phase = 'down';
    expect(game.fusionReady()).toBe(false);
    game.state.players.p2.phase = 'answering';
    game.state.targetHits = game.state.hitsLanded + 1;
    game.joinHands('p1', 1);
    game.joinHands('p2', 2);
    expect(game.state.hitsLanded).toBe(game.state.targetHits);
  });
  it('换边保留技能，各系列热门组合均有专属合击，其他组合有通用技能', () => {
    expect(fusionMove('frost','blaze')).toEqual(fusionMove('blaze','frost'));
    expect(fusionMove('tide','volt').name).toBe('雷霆海啸');
    expect(fusionMove('bajie','wukong').name).toBe('金箍钉耙');
    expect(fusionMove('vermilion','azure').name).toBe('龙凤呈祥');
    expect(fusionMove('qilin','pixiu').name).toBe('瑞兽呈祥');
    expect(fusionMove('pearl','otter').name).toBe('浪花珍珠');
    expect(fusionMove('ink','ink').name).toBe('双星闪耀');
  });
  it('装扮按答对数解锁并保留穿脱状态', () => {
    COSTUMES.forEach((_, i) => {
      expect(canWear(i,i*COSTUME_STEP)).toBe(true);
      expect(canWear(i,i*COSTUME_STEP-1)).toBe(false);
    });
    const key = 'costume-test';
    expect(equipUnlockItem(key,'costume','1')).toBe(false);
    expect(equipUnlockItem(key,'costume','0')).toBe(true);
    expect(getUnlockProfile(key).equipped.costume).toBe(0);
    expect(equipUnlockItem(key,'costume',undefined)).toBe(true);
    expect(getUnlockProfile(key).equipped.costume).toBeUndefined();
  });
  it('指引包含合体、欢乐模式与装扮', () => {
    expect(LESSONS.coop.steps[0]).toContain('合击 ' + FUSION_COST + ' 次');
    expect(JSON.stringify(LESSONS.setup.cards)).toContain(PARTY_EVERY + ' 题');
    expect(JSON.stringify(LESSONS.collection.cards)).toContain(COSTUME_STEP + ' 题');
  });
  it('七套装扮全部采用独立矢量绘制，不含原生 Emoji 字符装扮', () => {
    const festivalCss = readFileSync(resolve('src/styles/festival.css'), 'utf8');
    const festivalUi = readFileSync(resolve('src/ui/common/festival.ts'), 'utf8');
    expect(festivalCss.length).toBeGreaterThan(100);
    expect(festivalCss).not.toContain("content: '☠'");
    expect(festivalCss).not.toContain('.ft-suit-2::before');
    expect(festivalCss).not.toContain('.ft-suit-4::before');
    expect(festivalCss).toContain('.ft-headwear-on .look-fx-royal-crown');
    expect(festivalUi).toContain('costumeSvg');
    expect(festivalUi).toContain('isHeadCostume');
  });
});
