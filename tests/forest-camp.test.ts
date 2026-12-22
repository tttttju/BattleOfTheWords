import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  previousCampRuns, markAdultHelp, observationStep, CAMP_GAME, openTickets, sendParcel, bothRoutes, remainingCoins, payCoin, moveTicketGood, departTickets, campLetter,
  CAMP_LIMITS, GOODS, campHouses, signalWord, ORDERS, REASONS, advanceHint, campStage, chooseHouse, confirmChanged,
  createCampRun, currentGoal, currentHintDecision, depart, evaluateTransport, goLocation, hintLevel, placedGoods,
  inspectMailbox, inspectPhoto, inspectPlate, inspectTelescope, installGood, maxHintLevel, missingGoods,
  needsReason, parseCampRun, placeGoods, recapLines, reasonReviewLine, recallGoods,
  resetParts, selectBoxPart, sendReply, setDevice, startCommission, startRouteRetry, submitReason,
  lampCards, testLamp, toggleChanged, trialRun, slotsOf,
  campPlayerKey, campSaveKey, campKeepsakeKey, saveCampRun, loadCampRun, restartCampRun, saveCampKeepsake, loadCampKeepsakes,
} from '../src/core/modes/forest-camp';
import { saveCurrentUser } from '../src/core/platform/user';
import { removeKey } from '../src/core/platform/kv';
import type { CampRun, DeviceId, GoodsId, OrderId, PartId } from '../src/core/modes/forest-camp';

function locatedRun(fault: PartId = 'battery'): CampRun {
  const run = createCampRun({ fault });
  inspectMailbox(run);
  inspectPlate(run);
  inspectTelescope(run);
  chooseHouse(run, 'luhua');
  expect(sendReply(run).ok).toBe(true);
  expect(run.located).toBe(true);
  return run;
}

function repairedRun(fault: PartId = 'battery'): CampRun {
  const run = locatedRun(fault);
  installGood(run, fault);
  const t = testLamp(run);
  expect(t.lit).toBe(true);
  expect(selectBoxPart(run, fault).ok).toBe(true);
  expect(run.boxPart).toBe(fault);
  return run;
}

function clearLoad(run: CampRun): void {
  // 切换设备一次会清空装载并把篮子恢复为两只空篮
  if (run.transport.device === 'boat') setDevice(run, 'basket');
  else setDevice(run, 'boat');
}

function loadBoat(run: CampRun, goods: GoodsId[]): void {
  clearLoad(run);
  setDevice(run, 'boat');
  expect(placedGoods(run)).toHaveLength(0);
  goods.forEach((g) => expect(placeGoods(run, g)).toBe(true));
}

function loadBaskets(run: CampRun, trips: GoodsId[][]): void {
  clearLoad(run);
  setDevice(run, 'basket');
  expect(placedGoods(run)).toHaveLength(0);
  trips.forEach((trip, i) => trip.forEach((g) => expect(placeGoods(run, g, i)).toBe(true)));
}

function countBasketPartitions(goods: readonly GoodsId[]): number {
  let count = 0;
  const groups: GoodsId[][] = [];
  const walk = (i: number) => {
    if (i === goods.length) {
      if (!groups.length) return;
      if (groups.length > 2) return;
      for (let k = 0; k < groups.length; k++) if (slotsOf(groups[k]) > CAMP_LIMITS.basketSlots) return;
      count++;
      return;
    }
    const g = goods[i];
    for (let k = 0; k < groups.length; k++) {
      groups[k].push(g);
      walk(i + 1);
      groups[k].pop();
    }
    if (groups.length < 2) {
      groups.push([g]);
      walk(i + 1);
      groups.pop();
    }
  };
  walk(0);
  return count;
}

function solutionCount(order: OrderId): number {
  const goods = ORDERS[order].goods;
  const boat = slotsOf(goods) <= CAMP_LIMITS.boatSlots ? 1 : 0;
  return boat + countBasketPartitions(goods);
}

describe('星火探索 · 消失的森林营地配置', () => {
  it('三座屋的方位与灯号各留一个陷阱，只有芦花屋同时符合两个条件', () => {
    for (const count of [2, 3] as const) {
      const houses = campHouses(count);
      expect(houses.filter(h => !h.left && h.count === count).map(h => h.id)).toEqual(['luhua']);
      expect(houses[0].count).toBe(count);
      expect(houses[1].top).toBe(count === 2);
      expect(houses[2].top).toBe(count === 3);
    }
  });

  it('三张运单在容量与货物齐全下分别有 2、1、1 种解', () => {
    expect(solutionCount('main')).toBe(2);
    expect(solutionCount('flag')).toBe(1);
    expect(solutionCount('frame')).toBe(1);
  });

  it('前五处场景开场可进，湖心营地定位后才开放', () => {
    const run = createCampRun();
    expect(goLocation(run, 'lookout')).toBe(true);
    expect(goLocation(run, 'island')).toBe(false);
    expect(run.location).toBe('lookout');
    const located = locatedRun();
    expect(goLocation(located, 'island')).toBe(true);
    expect(located.location).toBe('island');
  });
});

describe('任务一 · 哪一盏灯是芽的？', () => {
  it('昨天的合影不占线索卡，缺信或灯号不记录判断', () => {
    const run = createCampRun();
    inspectPhoto(run);
    chooseHouse(run, 'luhua');
    inspectPlate(run);
    expect(sendReply(run).code).toBe('incomplete');
    expect(run.firstReply).toBeNull();
    inspectMailbox(run);
    expect(sendReply(run).cards).toEqual(['note', 'signal']);
  });

  it('松果屋错在左边，风铃屋错在灯号', () => {
    const run = createCampRun();
    inspectMailbox(run); inspectPlate(run);
    chooseHouse(run, 'songguo');
    const west = sendReply(run);
    expect(west.code).toBe('west');
    expect(west.ok).toBe(false);
    expect(west.message).toContain('松果屋在白塔左边');

    chooseHouse(run, 'fengling');
    const signal = sendReply(run);
    expect(signal.code).toBe('signal');
    expect(signal.message).toContain('再数数风铃屋');
    expect(run.located).toBe(false);
  });

  it('两大证据寄到芦花屋才收到维修单，首次完整回信保留第一次判断', () => {
    const run = createCampRun();
    inspectMailbox(run); inspectPlate(run); inspectTelescope(run);
    // 第一封完整发出的信选错屋
    chooseHouse(run, 'songguo');
    const first = sendReply(run);
    expect(first.ok).toBe(false);
    run.usedSignalGuide = true;
    run.heardSignal = true;
    expect(run.firstReply && run.firstReply.house).toBe('songguo');
    expect(run.firstReply && run.firstReply.ok).toBe(false);

    chooseHouse(run, 'luhua');
    const second = sendReply(run);
    expect(second.ok).toBe(true);
    expect(second.message).toContain('芦花屋');
    expect(second.message).toContain('维修单');
    const restored = parseCampRun(JSON.stringify(run))!.run;
    expect(restored.firstReply).toMatchObject({ usedSignalGuide: false, heardSignal: false });
    expect(restored.lastReply).toMatchObject({ usedSignalGuide: true, heardSignal: true });
    expect(run.located).toBe(true);
    expect(run.firstReply && run.firstReply.house).toBe('songguo');
    expect(run.lastReply && run.lastReply.ok).toBe(true);
    expect(currentGoal(run)).toContain('零件');
  });

  it('不选屋或卡不够时不发信，也不写首次判断', () => {
    const run = createCampRun();
    inspectMailbox(run);
    expect(sendReply(run).code).toBe('incomplete');
    expect(run.firstReply).toBeNull();
  });
});

describe('任务二 · 试出该带的零件', () => {
  for (const fault of ['battery', 'bulb'] as const) {
    it(fault + ' 故障下，灭灯后直接装另一件并复测，读档保留首次选择和提示', () => {
      const run = locatedRun(fault);
      const other = fault === 'battery' ? 'bulb' : 'battery';
      expect(lampCards(run)).toHaveLength(1);
      installGood(run, other);
      expect(testLamp(run).lit).toBe(false);
      advanceHint(run, 'lamp');
      const resumed = parseCampRun(JSON.stringify(run))!.run;
      expect(selectBoxPart(resumed, fault).ok).toBe(true);
      expect(resumed.parts[fault]).toBe('good');
      expect(resumed.parts[other]).toBe('old');
      expect(resumed.lampTests.map(t => [t.source, t.lit])).toEqual([['test', false], ['box', true]]);
      expect(lampCards(resumed).map(t => t.lit)).toEqual([false, false, true]);
      resetParts(resumed);
      testLamp(resumed);
      expect(selectBoxPart(resumed, other).code).toBe('already');
      const saved = parseCampRun(JSON.stringify(resumed))!.run;
      expect(saved).toMatchObject({ fault, boxPart: fault, firstVerify: fault, firstVerifyHint: 1 });
      expect(saved.lampTests).toHaveLength(2);
    });
  }

  it('重复试灯只展示一张同组合图卡，错选后再看提示不覆盖首次记录', () => {
    const run = locatedRun();
    installGood(run, 'battery');
    testLamp(run);
    testLamp(run);
    expect(lampCards(run)).toHaveLength(2);
    expect(selectBoxPart(run, 'bulb').ok).toBe(false);
    expect(run.parts).toEqual({ battery: 'old', bulb: 'good' });
    advanceHint(run, 'lamp');
    expect(selectBoxPart(run, 'battery').ok).toBe(true);
    expect(run.firstVerifyHint).toBe(0);
    expect(run.firstVerify).toBe('bulb');
    expect(run.lampTests).toHaveLength(4);
    expect(lampCards(run)).toHaveLength(3);
  });

  it('旧档已封盒时恢复正确组合，不伪造复测和提示', () => {
    const run = repairedRun();
    const legacy = { ...run, parts: { battery: 'old', bulb: 'good' }, firstVerifyHint: undefined,
      lampTests: [{ battery: 'old', bulb: 'good', lit: false }] };
    const saved = parseCampRun(JSON.stringify(legacy))!.run;
    expect(saved.parts).toEqual({ battery: 'good', bulb: 'old' });
    expect(saved.firstVerifyHint).toBeNull();
    expect(saved.lampTests).toHaveLength(1);
  });

  it('没定位不能试灯，没换件试灯不能装箱', () => {
    const run = createCampRun();
    expect(installGood(run, 'battery')).toBe(false);
    expect(selectBoxPart(run, 'battery').code).toBe('need-location');
    const located = locatedRun();
    expect(selectBoxPart(located, 'battery').code).toBe('need-test');
    // 只试两件旧件不算替换试验
    expect(testLamp(located).replacement).toBe(false);
    expect(selectBoxPart(located, 'battery').code).toBe('need-test');
  });

  it('旧电池坏：好电池＋旧灯泡亮，好灯泡＋旧电池灭；换件会把另一件放回旧件', () => {
    const run = locatedRun('battery');
    installGood(run, 'battery');
    expect(run.parts).toEqual({ battery: 'good', bulb: 'old' });
    installGood(run, 'bulb');
    expect(run.parts).toEqual({ battery: 'old', bulb: 'good' });
    expect(testLamp(run).lit).toBe(false);
    expect(run.testedReplacement).toBe(true);
    installGood(run, 'battery');
    expect(testLamp(run).lit).toBe(true);
    resetParts(run);
    expect(run.parts).toEqual({ battery: 'old', bulb: 'old' });
  });

  it('旧灯泡坏：好灯泡＋旧电池亮，电池验货会留下灭灯记录', () => {
    const run = locatedRun('bulb');
    installGood(run, 'battery');
    expect(testLamp(run).lit).toBe(false);
    const wrong = selectBoxPart(run, 'battery');
    expect(wrong.ok).toBe(false);
    expect(wrong.code).toBe('wrong');
    expect(wrong.message).toContain('灯还是黑的');
    expect(run.firstVerify).toBe('battery');
    expect(run.lampTests).toHaveLength(2);
    expect(run.boxPart).toBeNull();

    installGood(run, 'bulb');
    expect(testLamp(run).lit).toBe(true);
    const ok = selectBoxPart(run, 'bulb');
    expect(ok.ok).toBe(true);
    expect(run.boxPart).toBe('bulb');
    expect(run.firstVerify).toBe('battery');
    expect(campStage(run)).toBe('repaired');
    // 已经封箱后不能继续换件或改箱
    expect(installGood(run, 'battery')).toBe(false);
    expect(selectBoxPart(run, 'battery').code).toBe('already');
  });

  it('先换灯泡不亮也能直接推断电池坏并封箱', () => {
    const run = locatedRun('battery');
    installGood(run, 'bulb');
    expect(testLamp(run).lit).toBe(false);
    expect(run.testedReplacement).toBe(true);
    const ok = selectBoxPart(run, 'battery');
    expect(ok.ok).toBe(true);
    expect(run.firstVerify).toBe('battery');
  });
});

describe('任务三 · 三件货怎么装', () => {
  it('小船一船 7 格成功；缺一件时提示缺货且不记成功', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade']);
    const miss = trialRun(run);
    expect(miss.status).toBe('missing');
    expect(miss.missing).toEqual(['box']);
    expect(miss.message).toContain('桌上还剩零件盒');
    placeGoods(run, 'box');
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(ok.totalSlots).toBe(7);
    expect(ok.message).toContain('顺利靠岸');
    expect(run.transport.mainDelivered).toBe(false);
  });

  it('吊篮两篮分别 3 和 2＋2，交换也算对', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(ok.formula).toBe('3，2＋2＝4');

    loadBaskets(run, [['shade', 'box'], ['stand']]);
    expect(evaluateTransport(run).status).toBe('success');

  });

  it('吊篮同篮灯座＋零件盒停在 4 格超 1 格，2＋2 恰好满载可以', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand', 'box'], ['shade']]);
    const over = evaluateTransport(run);
    expect(over.status).toBe('overload');
    expect(over.basketIndex).toBe(0);
    expect(over.overloadSlots).toBe(1);
    expect(over.message).toContain('3＋2＝5');
    expect(over.message).toContain('超了 1 格');

    loadBaskets(run, [['shade', 'box'], ['stand']]);
    const exact = evaluateTransport(run);
    expect(exact.status).toBe('success');
  });

  it('固定双篮，不能放到第三篮或重复发货', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    expect(placeGoods(run, 'stand', 0)).toBe(false);
    run.transport.baskets[0].push('box');
    expect(depart(run).ok).toBe(false);
    clearLoad(run);
    setDevice(run, 'basket');
    expect(placeGoods(run, 'stand', 2)).toBe(false);
  });

  it('首次完整方案取第一次装齐后按试跑或出发的快照，之后不再覆盖', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    const first = trialRun(run);
    expect(first.ok).toBe(true);
    expect(run.transport.firstPlanMain).not.toBeNull();
    expect(run.transport.firstPlanMain && run.transport.firstPlanMain.device).toBe('boat');

    loadBaskets(run, [['stand'], ['shade', 'box']]);
    trialRun(run);
    expect(run.transport.firstPlanMain && run.transport.firstPlanMain.device).toBe('boat');
    expect(run.transport.firstPlanMain && run.transport.firstPlanMain.result.ok).toBe(true);
  });

  it('切换设备会把货物放回桌上，但保留上一次试跑图', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    trialRun(run);
    expect(run.transport.trialBoat && run.transport.trialBoat.ok).toBe(true);
    setDevice(run, 'basket');
    expect(run.transport.boat).toEqual([]);
    expect(missingGoods(run)).toHaveLength(3);
    expect(run.transport.trialBoat && run.transport.trialBoat.ok).toBe(true);
    setDevice(run, 'boat');
    expect(run.transport.boat).toEqual([]);
  });

  it('试跑不改进度，出发成功才点亮塔灯；重复点出发只结算一次', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    expect(trialRun(run).ok).toBe(true);
    expect(run.transport.mainDelivered).toBe(false);
    expect(campStage(run)).toBe('repaired');

    const one = depart(run);
    expect(one.ok).toBe(true);
    expect(one.alreadyDone).toBeUndefined();
    expect(run.transport.mainDelivered).toBe(true);
    expect(run.transport.mainRoute).toBe('boat');
    expect(campStage(run)).toBe('delivered');

    const two = depart(run);
    expect(two.ok).toBe(true);
    expect(two.alreadyDone).toBe(true);
  });

  it('出发失败不改进度，失败结果也会留在试跑图里', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand', 'box'], ['shade']]);
    const res = depart(run);
    expect(res.ok).toBe(false);
    expect(res.status).toBe('overload');
    expect(run.transport.mainDelivered).toBe(false);
    expect(run.transport.trialBasket && run.transport.trialBasket.status).toBe('overload');
  });

  it('旧版已送达的记录保留路线并清除旧单位的试跑', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    const restored = parseCampRun(JSON.stringify({ ...run, version: 1 }))!;
    expect(restored.run.transport.mainDelivered).toBe(true);
    expect(restored.run.transport.mainRoute).toBe('boat');
    expect(restored.run.transport.trialBoat).toBeNull();
    expect(restored.run.transport.baskets).toEqual([[], []]);
  });
});

describe('新委托 · 还能照上次那样送吗？', () => {
  it('上次小船成功：新运单三件原货加 1 格旗，船超载 1 格，两篮 3＋1 与 2＋2 可以', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    expect(startCommission(run)).toBe(true);
    expect(run.transport.order).toBe('flag');
    expect(ORDERS.flag.goods).toEqual(['stand', 'shade', 'box', 'flag']);
    expect(startCommission(run)).toBe(false);

    submitReason(run, 'basket4');
    loadBoat(run, ['stand', 'shade', 'box', 'flag']);
    const boat = trialRun(run);
    expect(boat.status).toBe('overload');
    expect(boat.totalSlots).toBe(8);
    expect(boat.overloadSlots).toBe(1);

    setDevice(run, 'basket');
    placeGoods(run, 'stand', 0); placeGoods(run, 'flag', 0);
    placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(ok.formula).toBe('3＋1＝4，2＋2＝4');
    const done = depart(run);
    expect(done.ok).toBe(true);
    expect(run.transport.commissionDone).toBe(true);
    expect(campStage(run)).toBe('commission-done');
  });

  it('上次吊篮成功：新运单是连体大灯 5 格，任何篮子都放不下，小船 5＋2 可以', () => {
    const run = repairedRun('bulb');
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    expect(depart(run).ok).toBe(true);
    expect(run.transport.mainRoute).toBe('basket');
    expect(startCommission(run)).toBe(true);
    expect(run.transport.order).toBe('frame');
    expect(ORDERS.frame.goods).toEqual(['frame', 'box']);
    expect(GOODS.frame.slots).toBe(5);
    expect(GOODS.frame.note).toContain('整件运');

    placeGoods(run, 'frame', 0); placeGoods(run, 'box', 1);
    const basket = evaluateTransport(run);
    expect(basket.status).toBe('overload');
    expect(basket.basketIndex).toBe(0);
    expect(basket.overloadSlots).toBe(1);

    submitReason(run, 'basket4');
    setDevice(run, 'boat');
    placeGoods(run, 'frame'); placeGoods(run, 'box');
    const boat = trialRun(run);
    expect(boat.status).toBe('success');
  });

  it('新委托首次完整装货后，试跑和出发前都要先贴「我考虑了」的牌', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    startCommission(run);
    setDevice(run, 'basket');
    placeGoods(run, 'stand', 0); placeGoods(run, 'flag', 0);
    placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    expect(needsReason(run)).toBe(true);
    const blocked = trialRun(run);
    expect(blocked.status).toBe('need-reason');
    expect(depart(run).status).toBe('need-reason');
    expect(run.transport.firstPlanNew).toBeNull();
    expect(run.transport.firstReason).toBeNull();

    submitReason(run, 'basket4');
    expect(run.transport.firstReason).toBe('basket4');
    expect(needsReason(run)).toBe(false);
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(run.transport.firstPlanNew && run.transport.firstPlanNew.result.ok).toBe(true);

    // 换牌可以，但第一次贴的牌保留
    submitReason(run, 'whole');
    expect(run.transport.reason).toBe('whole');
    expect(run.transport.firstReason).toBe('basket4');
  });

  it('哪件货变了可多选，首次确认的标记不再覆盖', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    startCommission(run);
    toggleChanged(run, 'flag');
    toggleChanged(run, 'shade');
    confirmChanged(run);
    expect(run.transport.firstChanged).toEqual(['flag', 'shade']);
    toggleChanged(run, 'flag');
    confirmChanged(run);
    expect(run.transport.changed).toEqual(['shade']);
    expect(run.transport.firstChanged).toEqual(['flag', 'shade']);
  });

  it('再试另一条路使用原三件货副本，首次通关路线与新委托保持绑定', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    startCommission(run);
    expect(run.transport.order).toBe('flag');
    expect(startRouteRetry(run)).toBe(true);
    expect(run.transport.order).toBe('main');
    expect(run.transport.device).toBe('basket');
    expect(run.transport.mainRoute).toBe('boat');
    expect(missingGoods(run)).toEqual(['stand', 'shade', 'box']);
    // 重试路线送到后不改主线绑定
    placeGoods(run, 'stand', 0); placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    const done = depart(run);
    expect(done.ok).toBe(true);
    expect(done.alreadyDone).toBe(true);
    expect(run.transport.mainRoute).toBe('boat');
    expect(run.transport.order).toBe('main');
    // 新委托仍按第一次小船路线给出加旗运单
    expect(run.transport.commissionStarted).toBe(true);
  });
});

describe('X09 · 回信背面的选玩', () => {
  function completed() {
    const run = repairedRun();
    loadBoat(run, ORDERS.main.goods);
    depart(run);
    expect(openTickets(run)).toBe(false);
    expect(sendParcel(run, 'left')).toBe(false);
    startCommission(run);
    loadBaskets(run, [['stand', 'flag'], ['shade', 'box']]);
    submitReason(run, 'boat7');
    expect(depart(run).ok).toBe(true);
    return run;
  }

  it('四格包可放任一空篮，两只篮只算一种工具，保留首次顺序', () => {
    const run = completed();
    expect(sendParcel(run, 'right')).toBe(true);
    expect(sendParcel(run, 'right')).toBe(false);
    expect(sendParcel(run, 'left')).toBe(true);
    expect(bothRoutes(run.extra)).toBe(false);
    run.extra.prompted = true;
    expect(sendParcel(run, 'boat')).toBe(true);
    const saved = parseCampRun(JSON.stringify(run))!.run;
    expect(saved.extra.routes).toEqual(['right', 'left', 'boat']);
    expect(bothRoutes(saved.extra)).toBe(true);
    expect(saved.extra.bothBeforePrompt).toBe(false);
    const other = completed();
    sendParcel(other, 'boat');
    sendParcel(other, 'left');
    expect(other.extra.bothBeforePrompt).toBe(true);
  });

  it('六枚币分两组，未买票、漏装和超格均不能发货，改装后只结算一次', () => {
    const run = completed();
    const story = JSON.stringify(run.transport);
    expect(openTickets(run)).toBe(true);
    expect(remainingCoins(run.extra)).toBeLessThan(CAMP_GAME.boat);
    expect(moveTicketGood(run.extra, 'box', 0)).toBe(false);
    for (let i = 0; i < CAMP_GAME.fare; i++) expect(payCoin(run.extra, 0)).toBe(true);
    expect(payCoin(run.extra, 0)).toBe(false);
    expect(departTickets(run.extra)).toContain('票');
    moveTicketGood(run.extra, 'box', 0);
    const resumed = parseCampRun(JSON.stringify(run))!.run;
    const e = resumed.extra;
    expect(e.loads).toEqual([['box'], []]);
    expect(e.coins).toEqual([3, 0]);
    for (let i = 0; i < CAMP_GAME.fare; i++) payCoin(e, 1);
    expect(remainingCoins(e)).toBe(0);
    expect(departTickets(e)).toContain('三件');
    expect(moveTicketGood(e, 'flag', 1)).toBe(false);
    moveTicketGood(e, 'stand', 0);
    moveTicketGood(e, 'shade', 1);
    expect(departTickets(e)).toContain('超过');
    moveTicketGood(e, 'box', 1);
    expect(departTickets(e)).toBe('');
    expect(e.ticketDone).toBe(true);
    departTickets(e);
    expect(e.attempts).toBe(4);
    expect(moveTicketGood(e, 'box', 0)).toBe(false);
    expect(JSON.stringify(resumed.transport)).toBe(story);
    expect(parseCampRun(JSON.stringify(resumed))!.run.extra).toEqual(e);
  });

  it('旧档没有选玩也保留通关，坏币数、重复货物不能伪造胜利', () => {
    const run = completed();
    const legacy = parseCampRun(JSON.stringify({ ...run, extra: undefined }))!.run;
    expect(campStage(legacy)).toBe('commission-done');
    expect(legacy.extra.ticketsOpened).toBe(false);
    const raw = { ...run, extra: { ticketsOpened: true, coins: [99, -1], loads: [['box'], ['box']], ticketDone: true } };
    expect(parseCampRun(JSON.stringify(raw))!.run.extra).toMatchObject({ coins: [0, 0], loads: [[], []], ticketDone: false });
  });

  it('吊篮送达收到风铃，重试另一条路不改变回信', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    depart(run);
    expect(campLetter(run.transport)).toContain('风铃');
    startCommission(run);
    loadBoat(run, ORDERS.frame.goods);
    submitReason(run, 'basket4');
    depart(run);
    startRouteRetry(run);
    expect(campLetter(run.transport)).toContain('连体大灯');
    expect(campLetter(run.transport)).toContain('风铃');
  });
});

describe('回信复盘、提示与存档恢复', () => {
  it('复盘按实际记录生成：先验错零件、首次路线、新委托各有一句', () => {
    const run = locatedRun('battery');
    installGood(run, 'battery');
    expect(testLamp(run).lit).toBe(true);
    // 先验灯泡错一次，再验电池成功
    const wrong = selectBoxPart(run, 'bulb');
    expect(wrong.ok).toBe(false);
    expect(selectBoxPart(run, 'battery').ok).toBe(true);
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    expect(recapLines(run)).toEqual([
      '你用便条和灯号找到了芽。',
      '试过装灯泡灯不亮，换上电池，塔灯亮了。',
      '第一船装了 7 格。',
    ]);
    startCommission(run);
    submitReason(run, 'boat7');
    setDevice(run, 'basket');
    placeGoods(run, 'stand', 0); placeGoods(run, 'flag', 0);
    placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    depart(run);
    expect(recapLines(run)).toEqual([
      '你用便条和灯号找到了芽。',
      '试过装灯泡灯不亮，换上电池，塔灯亮了。',
      '第一船装了 7 格。',
      '多一面旗后，你用两篮送到了。',
    ]);
    expect(reasonReviewLine(run)).toContain(REASONS.boat7.label);
    expect(reasonReviewLine(run)).toContain('超 1 格');
  });

  it('吊篮主线加连体大灯新委托的复盘与理由对照', () => {
    const run = repairedRun('bulb');
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    depart(run);
    startCommission(run);
    submitReason(run, 'basket4');
    setDevice(run, 'boat');
    placeGoods(run, 'frame'); placeGoods(run, 'box');
    depart(run);
    const lines = recapLines(run);
    expect(lines).toContain('换上灯泡，塔灯亮了。');
    expect(lines).toContain('两篮同时出发，把三件货送到。');
    expect(lines).toContain('换成连体大灯后，改坐小船送到了。');
    expect(reasonReviewLine(run)).toContain('连体大灯 5 格');
  });

  it('提示逐级展开、最高三级，换任务后指向对应决策', () => {
    const run = createCampRun();
    expect(currentHintDecision(run)).toBe('team');
    expect(hintLevel(run, 'team')).toBe(0);
    expect(advanceHint(run, 'team')).toBe(1);
    expect(advanceHint(run, 'team')).toBe(2);
    expect(advanceHint(run, 'team')).toBe(3);
    expect(advanceHint(run, 'team')).toBe(3);
    expect(maxHintLevel(run)).toBe(3);

    const loc = locatedRun();
    expect(currentHintDecision(loc)).toBe('lamp');
    const rep = repairedRun();
    expect(currentHintDecision(rep)).toBe('firstDelivery');
    loadBoat(rep, ['stand', 'shade', 'box']); depart(rep); startCommission(rep);
    expect(currentHintDecision(rep)).toBe('flag');
  });

  it('JSON 往返保留进度、提示、首次记录与运输分组', () => {
    const run = repairedRun('bulb');
    advanceHint(run, 'team');
    advanceHint(run, 'team');
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    trialRun(run);
    const restored = parseCampRun(JSON.stringify(run));
    expect(restored).not.toBeNull();
    expect(restored!.repaired).toBe(false);
    const r = restored!.run;
    expect(r.fault).toBe('bulb');
    expect(r.located).toBe(true);
    expect(r.boxPart).toBe('bulb');
    expect(r.hints.team).toBe(2);
    expect(r.transport.baskets).toEqual([['stand'], ['shade', 'box']]);
    expect(r.transport.trialBasket && r.transport.trialBasket.status).toBe('success');
    expect(r.firstReply && r.firstReply.ok).toBe(true);
  });

  it('损坏的存档返回空；任务依赖不一致时退回最近可验证节点并告知', () => {
    expect(parseCampRun(null)).toBeNull();
    expect(parseCampRun('{')).toBeNull();
    expect(parseCampRun(JSON.stringify({ version: 999 }))).toBeNull();

    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    const raw = JSON.parse(JSON.stringify(run));
    raw.located = false;
    raw.firstReply = null;
    raw.boxPart = null;
    raw.mainDelivered = false;
    raw.transport.mainDelivered = false;
    raw.transport.mainRoute = null;
    raw.transport.commissionStarted = true;
    const fixed = parseCampRun(JSON.stringify(raw));
    expect(fixed).not.toBeNull();
    expect(fixed!.repaired).toBe(true);
    expect(fixed!.run.transport.commissionStarted).toBe(false);
    expect(fixed!.run.transport.order).toBe('main');
    expect(fixed!.run.located).toBe(false);
    expect(fixed!.run.boxPart).toBeNull();
    expect(fixed!.run.transport.mainDelivered).toBe(false);
  });

  it('重复或越界的货物会被清理，未知货物不会进入装载', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    const raw = JSON.parse(JSON.stringify(run));
    raw.transport.boat = ['stand', 'stand', 'bogus', 'shade', 'box'];
    raw.transport.baskets = [['flag']];
    const fixed = parseCampRun(JSON.stringify(raw));
    expect(fixed).not.toBeNull();
    expect(fixed!.repaired).toBe(true);
    expect(fixed!.run.transport.boat).toEqual(['stand', 'shade', 'box']);
    expect(fixed!.run.transport.baskets).toEqual([[], []]);
  });
});

describe('星火探索 · 分玩家存档与回信纪念（X04）', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });
  afterEach(() => { vi.unstubAllGlobals(); removeKey('wordarena.user.v1'); });

  it('X10 阅读支持与思路提示分开，保留首次发信的提示级别', () => {
    const run = createCampRun();
    const step = run.observations.team;
    step.pictures++;
    sendReply(run);
    expect(step.submissions).toBe(0);
    inspectMailbox(run);
    inspectPlate(run);
    chooseHouse(run, 'songguo');
    sendReply(run);
    advanceHint(run, 'team');
    chooseHouse(run, 'luhua');
    sendReply(run);
    expect(step).toMatchObject({ submissions: 2, firstHint: 0, pictures: 1 });
    expect(observationStep(run)).toBe('lamp');
    expect(run.firstReply?.house).toBe('songguo');
  });

  it('X10 家长标记互斥、按玩家归档，重玩清零且只留三次', () => {
    const run = createCampRun();
    const step = run.observations.team;
    markAdultHelp(step, 'none');
    markAdultHelp(step, 'read');
    markAdultHelp(step, 'guide');
    expect(step.adult).toEqual(['read', 'guide']);
    step.ms = 4200;
    saveCampRun(run, '甲');
    expect(restartCampRun('甲').observations.team.adult).toEqual([]);
    expect(previousCampRuns('甲')[0].observations.team).toEqual(step);
    expect(previousCampRuns('乙')).toEqual([]);
    for (let i = 0; i < 4; i++) restartCampRun('甲');
    expect(previousCampRuns('甲')).toHaveLength(3);
  });

  it('X10 旧档或异常观察值不推断成独立完成', () => {
    const run = createCampRun();
    for (const observations of [undefined, { team: { firstHint: 7, ms: -1, adult: ['bad'] } }]) {
      const saved = parseCampRun(JSON.stringify({ ...run, observations }));
      expect(saved?.run.observations.team).toEqual(run.observations.team);
    }
  });

  it('重玩切换英语灯号，续玩保留布局和阅读帮助，旧存档默认 two', () => {
    expect(signalWord(restartCampRun('小林'))).toBe('two');
    const run = restartCampRun('小林');
    expect(inspectPlate(run)).toContain('three');
    run.usedSignalGuide = true;
    run.heardSignal = true;
    saveCampRun(run, '小林');
    expect(loadCampRun('小林')!.run).toMatchObject({ signalCount: 3, usedSignalGuide: true, heardSignal: true });
    expect(restartCampRun('小林')).toMatchObject({ signalCount: 2, usedSignalGuide: false, heardSignal: false });
    expect(parseCampRun(JSON.stringify({ ...run, signalCount: undefined }))!.run.signalCount).toBe(2);
  });

  it('首次读取旧档，后续写入单独的新版档案，试用包仍能读取原进度', () => {
    const key = 'wordarena.forestcamp.v1.小林';
    const legacy = JSON.stringify({ ...repairedRun(), version: 1 });
    store.set(key, legacy);
    const migrated = loadCampRun('小林')!;
    expect(migrated.run.boxPart).toBe('battery');
    expect(migrated.repaired).toBe(true);
    saveCampRun(migrated.run, '小林');
    expect(store.get(key)).toBe(legacy);
    expect(loadCampRun('小林')!.repaired).toBe(false);
  });

  it('不同玩家各有独立进度，游客使用共用档案', () => {
    expect(saveCurrentUser('小北', false)).not.toBeNull();
    const north = locatedRun('bulb');
    goLocation(north, 'lookout');
    expect(saveCampRun(north)).toBe(true);
    expect(campSaveKey()).toBe('wordarena.forestcamp.v2.小北');
    expect(loadCampRun()!.run.fault).toBe('bulb');
    expect(loadCampRun()!.run.location).toBe('lookout');

    saveCurrentUser('小南', false);
    expect(campPlayerKey()).toBe('小南');
    expect(loadCampRun()).toBeNull();
    const south = createCampRun({ fault: 'battery', now: 3000 });
    goLocation(south, 'shed');
    expect(saveCampRun(south)).toBe(true);

    saveCurrentUser('小北', false);
    expect(loadCampRun()!.run.location).toBe('lookout');
    expect(loadCampRun()!.run.fault).toBe('bulb');

    saveCurrentUser('', true);
    expect(campPlayerKey()).toBe('_guest');
    expect(loadCampRun()).toBeNull();
    const guest = createCampRun({ fault: 'battery', now: 4000 });
    expect(saveCampRun(guest)).toBe(true);
    expect(loadCampRun()!.run.location).toBeNull();
    expect(campKeepsakeKey()).toBe('wordarena.forestcamp.keepsake.v2._guest');
  });

  it('发货成功才写营地回信纪念，重开换另一种故障并保留纪念', () => {
    saveCurrentUser('小北', false);
    const run = repairedRun('battery');
    run.createdAt = 1000;
    expect(saveCampKeepsake(run)).toBe(false);
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    expect(saveCampRun(run)).toBe(true);
    expect(saveCampKeepsake(run)).toBe(true);
    let keeps = loadCampKeepsakes();
    expect(keeps).toHaveLength(1);
    expect(keeps[0].lines).toContain('第一船装了 7 格。');
    expect(keeps[0].commissionDone).toBe(false);
    expect(keeps[0].letter).toContain('塔灯亮了');

    // 同一次尝试完成新委托：更新同一条纪念，不重复新增
    startCommission(run);
    loadBaskets(run, [['stand', 'flag'], ['shade', 'box']]);
    submitReason(run, 'boat7');
    depart(run);
    saveCampRun(run);
    saveCampKeepsake(run);
    keeps = loadCampKeepsakes();
    expect(keeps).toHaveLength(1);
    expect(keeps[0].commissionDone).toBe(true);
    expect(keeps[0].lines.join('')).toContain('多一面旗后，你用两篮送到了。');
    expect(keeps[0].letter).toContain('路标旗');

    // 通关后重开：改用灯泡故障，既有通关纪念保留
    const next = restartCampRun();
    expect(next.fault).toBe('bulb');
    expect(next.transport.mainDelivered).toBe(false);
    expect(loadCampRun()!.run.fault).toBe('bulb');
    expect(loadCampKeepsakes()).toHaveLength(1);
    expect(loadCampKeepsakes()[0].runId).toBe(1000);
  });

  it('重开未通关的尝试沿用原故障，切换玩家不串纪念', () => {
    saveCurrentUser('小北', false);
    const run = locatedRun('bulb');
    run.createdAt = 2000;
    expect(saveCampRun(run)).toBe(true);
    const next = restartCampRun();
    expect(next.fault).toBe('bulb');
    expect(next.located).toBe(false);
    saveCurrentUser('小南', false);
    expect(loadCampRun()).toBeNull();
    expect(loadCampKeepsakes()).toEqual([]);
  });
});
