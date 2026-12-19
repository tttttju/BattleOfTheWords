import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAMP_LIMITS, GOODS, HOUSES, ORDERS, REASONS, addBasketTrip, advanceHint, campStage, chooseHouse, confirmChanged,
  createCampRun, currentGoal, currentHintDecision, depart, evaluateTransport, goLocation, hintLevel, placedGoods,
  inspectMailbox, inspectPhoto, inspectPlate, inspectTelescope, installGood, maxHintLevel, missingGoods,
  needsReason, parseCampRun, placeGoods, recapLines, reasonReviewLine, recallGoods, removeLastBasketTrip,
  resetParts, selectBoxPart, sendReply, setDevice, startCommission, startRouteRetry, submitReason,
  testLamp, toggleChanged, toggleReplyCard, trialRun, weightOf,
  campPlayerKey, campSaveKey, campKeepsakeKey, saveCampRun, loadCampRun, restartCampRun, saveCampKeepsake, loadCampKeepsakes,
} from '../src/core/forest-camp';
import { saveCurrentUser } from '../src/core/user';
import { removeKey } from '../src/core/kv';
import type { CampRun, DeviceId, GoodsId, OrderId, PartId } from '../src/core/forest-camp';

function locatedRun(fault: PartId = 'battery'): CampRun {
  const run = createCampRun({ fault });
  inspectMailbox(run);
  inspectPlate(run);
  inspectTelescope(run);
  chooseHouse(run, 'luhua');
  expect(toggleReplyCard(run, 'note').ok).toBe(true);
  expect(toggleReplyCard(run, 'signal').ok).toBe(true);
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
  // 切换设备一次会清空装载并把篮子恢复为一趟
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
  while (run.transport.baskets.length < trips.length) expect(addBasketTrip(run)).toBe(true);
  trips.forEach((trip, i) => trip.forEach((g) => expect(placeGoods(run, g, i)).toBe(true)));
}

function countBasketPartitions(goods: readonly GoodsId[]): number {
  let count = 0;
  const groups: GoodsId[][] = [];
  const walk = (i: number) => {
    if (i === goods.length) {
      if (!groups.length) return;
      if (groups.length > 2) return;
      for (let k = 0; k < groups.length; k++) if (weightOf(groups[k]) > CAMP_LIMITS.basketKg) return;
      const minutes = CAMP_LIMITS.basketOutMin * groups.length + CAMP_LIMITS.basketBackMin * (groups.length - 1);
      if (minutes <= CAMP_LIMITS.gateMin) count++;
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
  const boat = weightOf(goods) <= CAMP_LIMITS.boatKg ? 1 : 0;
  return boat + countBasketPartitions(goods);
}

describe('星火探索 · 消失的森林营地配置', () => {
  it('三座屋的方位与灯号各留一个陷阱，只有芦花屋同时符合两个条件', () => {
    expect(HOUSES.map((h) => h.name)).toEqual(['松果屋', '风铃屋', '芦花屋']);
    const songguo = HOUSES[0];
    const fengling = HOUSES[1];
    const luhua = HOUSES[2];
    expect(songguo.signal).toEqual(['short', 'short', 'long']);
    expect(songguo.position).toContain('西');
    expect(fengling.signal).toEqual(['long', 'short', 'short']);
    expect(luhua.signal).toEqual(['short', 'short', 'long']);
    expect(luhua.position).toContain('东南');
    const signalMatches = HOUSES.filter((h) => h.signal.join('') === luhua.signal.join(''));
    const eastMatches = HOUSES.filter((h) => h.relation !== '白塔西边');
    expect(signalMatches.map((h) => h.id)).toEqual(['songguo', 'luhua']);
    expect(eastMatches.map((h) => h.id)).toEqual(['fengling', 'luhua']);
  });

  it('三张运单在限重、用时与货物齐全下分别有 2、1、1 种解', () => {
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
  it('便条和灯号牌要到原地点点过才入册，回信只能贴两张卡', () => {
    const run = createCampRun();
    expect(toggleReplyCard(run, 'note').ok).toBe(false);
    expect(toggleReplyCard(run, 'note').message).toContain('旧营地');
    inspectMailbox(run);
    inspectPlate(run);
    inspectPhoto(run);
    expect(run.evidence).toEqual({ note: true, signal: true, photo: true });
    expect(toggleReplyCard(run, 'note').ok).toBe(true);
    expect(toggleReplyCard(run, 'signal').ok).toBe(true);
    const third = toggleReplyCard(run, 'photo');
    expect(third.ok).toBe(false);
    expect(third.message).toContain('只能贴两张');
    expect(run.replyCards).toEqual(['note', 'signal']);
    expect(toggleReplyCard(run, 'note').ok).toBe(true);
    expect(run.replyCards).toEqual(['signal']);
  });

  it('贴合影会被提醒「今天搬家了」，松果屋错在西边，风铃屋错在灯号', () => {
    const run = createCampRun();
    inspectMailbox(run); inspectPlate(run); inspectPhoto(run);
    chooseHouse(run, 'luhua');
    toggleReplyCard(run, 'note'); toggleReplyCard(run, 'photo');
    const photo = sendReply(run);
    expect(photo.code).toBe('photo');
    expect(photo.message).toContain('今天搬家了');

    toggleReplyCard(run, 'photo');
    toggleReplyCard(run, 'signal');
    chooseHouse(run, 'songguo');
    const west = sendReply(run);
    expect(west.code).toBe('west');
    expect(west.ok).toBe(false);
    expect(west.message).toContain('白塔在松果屋的右边');

    chooseHouse(run, 'fengling');
    const signal = sendReply(run);
    expect(signal.code).toBe('signal');
    expect(signal.message).toContain('长、短、短');
    expect(run.located).toBe(false);
  });

  it('两大证据寄到芦花屋才收到维修单，首次完整回信保留第一次判断', () => {
    const run = createCampRun();
    inspectMailbox(run); inspectPlate(run); inspectTelescope(run);
    // 第一封完整发出的信选错屋
    chooseHouse(run, 'songguo');
    toggleReplyCard(run, 'note'); toggleReplyCard(run, 'signal');
    const first = sendReply(run);
    expect(first.ok).toBe(false);
    expect(run.firstReply && run.firstReply.house).toBe('songguo');
    expect(run.firstReply && run.firstReply.ok).toBe(false);

    chooseHouse(run, 'luhua');
    const second = sendReply(run);
    expect(second.ok).toBe(true);
    expect(second.message).toContain('芦花屋');
    expect(second.message).toContain('维修单');
    expect(run.located).toBe(true);
    expect(run.firstReply && run.firstReply.house).toBe('songguo');
    expect(run.lastReply && run.lastReply.ok).toBe(true);
    expect(currentGoal(run)).toContain('零件');
  });

  it('不选屋或卡不够时不发信，也不写首次判断', () => {
    const run = createCampRun();
    inspectMailbox(run);
    toggleReplyCard(run, 'note');
    expect(sendReply(run).code).toBe('incomplete');
    expect(run.firstReply).toBeNull();
  });
});

describe('任务二 · 试出该带的零件', () => {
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

  it('旧电芯坏：好电芯＋旧灯泡亮，好灯泡＋旧电芯灭；换件会把另一件放回旧件', () => {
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

  it('旧灯泡坏：好灯泡＋旧电芯亮，电芯验货会留下灭灯记录', () => {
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

  it('先换灯泡不亮也能直接推断电芯坏并封箱', () => {
    const run = locatedRun('battery');
    installGood(run, 'bulb');
    expect(testLamp(run).lit).toBe(false);
    expect(run.testedReplacement).toBe(true);
    const ok = selectBoxPart(run, 'battery');
    expect(ok.ok).toBe(true);
    expect(run.firstVerify).toBe('battery');
  });
});

describe('任务三 · 雾合拢前怎么送到', () => {
  it('小船一船 9 千克 12 分钟成功；缺一件时提示缺货且不记成功', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade']);
    const miss = trialRun(run);
    expect(miss.status).toBe('missing');
    expect(miss.missing).toEqual(['box']);
    expect(miss.message).toContain('桌上还剩维修箱');
    placeGoods(run, 'box');
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(ok.minutes).toBe(12);
    expect(ok.totalKg).toBe(9);
    expect(ok.message).toContain('雾门在船后合上');
    expect(run.transport.mainDelivered).toBe(false);
  });

  it('索篮两篮分别 4 和 3＋2 用 10 分钟，交换趟次也算对；空趟自动跳过', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(ok.minutes).toBe(10);
    expect(ok.formula).toBe('4＋2＋4＝10');
    expect(ok.message).toContain('雾门还剩 2 分钟');

    loadBaskets(run, [['shade', 'box'], ['stand']]);
    expect(evaluateTransport(run).status).toBe('success');

    setDevice(run, 'basket');
    // 中间夹着空趟：自动跳过
    loadBaskets(run, [['stand'], [], ['shade', 'box'], []]);
    const skipped = evaluateTransport(run);
    expect(skipped.status).toBe('success');
    expect(skipped.minutes).toBe(10);
    expect(skipped.basketCount).toBe(2);
  });

  it('索篮同篮灯座＋维修箱停在 6 千克超 1 千克，3＋2 恰好满载可以', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand', 'box'], ['shade']]);
    const over = evaluateTransport(run);
    expect(over.status).toBe('overload');
    expect(over.tripIndex).toBe(0);
    expect(over.overloadKg).toBe(1);
    expect(over.message).toContain('秤停在 6');
    expect(over.message).toContain('超了 1 千克');

    loadBaskets(run, [['shade', 'box'], ['stand']]);
    const exact = evaluateTransport(run);
    expect(exact.status).toBe('success');
    expect(exact.minutes).toBe(10);
  });

  it('索篮三件各跑三趟：第 12 分钟第三趟还在岸边，算式 4＋2＋4＋2＋4＝16', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand'], ['shade'], ['box']]);
    const res = evaluateTransport(run);
    expect(res.status).toBe('timeout');
    expect(res.minutes).toBe(16);
    expect(res.formula).toBe('4＋2＋4＋2＋4＝16');
    expect(res.message).toContain('第 12 分钟');
    expect(res.message).toContain('还在岸边');
  });

  it('三篮各一件时仍可合并回两篮；两篮相撞超载时先提示超载', () => {
    const run = repairedRun();
    loadBaskets(run, [['stand'], ['shade'], ['box']]);
    expect(evaluateTransport(run).status).toBe('timeout');
    recallGoods(run, 'shade');
    placeGoods(run, 'shade', 0);
    expect(evaluateTransport(run).status).toBe('overload');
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

  it('索篮最多四趟，最后空趟可收回，有货的趟不能收', () => {
    const run = repairedRun();
    setDevice(run, 'basket');
    expect(addBasketTrip(run)).toBe(true);
    expect(addBasketTrip(run)).toBe(true);
    expect(addBasketTrip(run)).toBe(true);
    expect(addBasketTrip(run)).toBe(false);
    expect(run.transport.baskets).toHaveLength(4);
    expect(removeLastBasketTrip(run)).toBe(true);
    expect(run.transport.baskets).toHaveLength(3);
  });
});

describe('新委托 · 还能照上次那样送吗？', () => {
  it('上次小船成功：新运单三件原货加 1 千克旗，船超载 1 千克，两篮 4＋1 与 3＋2 可以', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    expect(startCommission(run)).toBe(true);
    expect(run.transport.order).toBe('flag');
    expect(ORDERS.flag.goods).toEqual(['stand', 'shade', 'box', 'flag']);
    expect(startCommission(run)).toBe(false);

    submitReason(run, 'basket5');
    loadBoat(run, ['stand', 'shade', 'box', 'flag']);
    const boat = trialRun(run);
    expect(boat.status).toBe('overload');
    expect(boat.totalKg).toBe(10);
    expect(boat.overloadKg).toBe(1);

    setDevice(run, 'basket');
    while (run.transport.baskets.length < 2) addBasketTrip(run);
    placeGoods(run, 'stand', 0); placeGoods(run, 'flag', 0);
    placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(ok.minutes).toBe(10);
    expect(ok.formula).toBe('4＋2＋4＝10');
    const done = depart(run);
    expect(done.ok).toBe(true);
    expect(run.transport.commissionDone).toBe(true);
    expect(campStage(run)).toBe('commission-done');
  });

  it('上次索篮成功：新运单是一体灯架 6 千克，任何篮子都放不下，小船 6＋2＋1 可以', () => {
    const run = repairedRun('bulb');
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    expect(depart(run).ok).toBe(true);
    expect(run.transport.mainRoute).toBe('basket');
    expect(startCommission(run)).toBe(true);
    expect(run.transport.order).toBe('frame');
    expect(ORDERS.frame.goods).toEqual(['frame', 'box', 'flag']);
    expect(GOODS.frame.kg).toBe(6);
    expect(GOODS.frame.note).toContain('整件运');

    while (run.transport.baskets.length < 3) addBasketTrip(run);
    placeGoods(run, 'frame', 0); placeGoods(run, 'box', 1); placeGoods(run, 'flag', 2);
    const basket = evaluateTransport(run);
    expect(basket.status).toBe('overload');
    expect(basket.tripIndex).toBe(0);
    expect(basket.overloadKg).toBe(1);

    submitReason(run, 'basket5');
    setDevice(run, 'boat');
    placeGoods(run, 'frame'); placeGoods(run, 'box'); placeGoods(run, 'flag');
    const boat = trialRun(run);
    expect(boat.status).toBe('success');
    expect(boat.minutes).toBe(12);
  });

  it('新委托首次完整装货后，试跑和出发前都要先贴「我考虑了」的牌', () => {
    const run = repairedRun();
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    startCommission(run);
    setDevice(run, 'basket');
    addBasketTrip(run);
    placeGoods(run, 'stand', 0); placeGoods(run, 'flag', 0);
    placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    expect(needsReason(run)).toBe(true);
    const blocked = trialRun(run);
    expect(blocked.status).toBe('need-reason');
    expect(depart(run).status).toBe('need-reason');
    expect(run.transport.firstPlanNew).toBeNull();
    expect(run.transport.firstReason).toBeNull();

    submitReason(run, 'basket5');
    expect(run.transport.firstReason).toBe('basket5');
    expect(needsReason(run)).toBe(false);
    const ok = trialRun(run);
    expect(ok.status).toBe('success');
    expect(run.transport.firstPlanNew && run.transport.firstPlanNew.result.ok).toBe(true);

    // 换牌可以，但第一次贴的牌保留
    submitReason(run, 'gate12');
    expect(run.transport.reason).toBe('gate12');
    expect(run.transport.firstReason).toBe('basket5');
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
    while (run.transport.baskets.length < 2) addBasketTrip(run);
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

describe('回信复盘、提示与存档恢复', () => {
  it('复盘按实际记录生成：先验错零件、首次路线、新委托各有一句', () => {
    const run = locatedRun('battery');
    installGood(run, 'battery');
    expect(testLamp(run).lit).toBe(true);
    // 先验灯泡错一次，再验电芯成功
    const wrong = selectBoxPart(run, 'bulb');
    expect(wrong.ok).toBe(false);
    expect(selectBoxPart(run, 'battery').ok).toBe(true);
    loadBoat(run, ['stand', 'shade', 'box']);
    depart(run);
    expect(recapLines(run)).toEqual([
      '你用便条和灯号找到了芽。',
      '试过装灯泡灯不亮，换上电芯，塔灯亮了。',
      '第一船装了 9 千克。',
    ]);
    startCommission(run);
    submitReason(run, 'boat9');
    setDevice(run, 'basket');
    addBasketTrip(run);
    placeGoods(run, 'stand', 0); placeGoods(run, 'flag', 0);
    placeGoods(run, 'shade', 1); placeGoods(run, 'box', 1);
    depart(run);
    expect(recapLines(run)).toEqual([
      '你用便条和灯号找到了芽。',
      '试过装灯泡灯不亮，换上电芯，塔灯亮了。',
      '第一船装了 9 千克。',
      '多一面旗后，你用两篮送到了。',
    ]);
    expect(reasonReviewLine(run)).toContain(REASONS.boat9.label);
    expect(reasonReviewLine(run)).toContain('超 1 千克');
  });

  it('索篮主线加一体灯架新委托的复盘与理由对照', () => {
    const run = repairedRun('bulb');
    loadBaskets(run, [['stand'], ['shade', 'box']]);
    depart(run);
    startCommission(run);
    submitReason(run, 'basket5');
    setDevice(run, 'boat');
    placeGoods(run, 'frame'); placeGoods(run, 'box'); placeGoods(run, 'flag');
    depart(run);
    const lines = recapLines(run);
    expect(lines).toContain('换上灯泡，塔灯亮了。');
    expect(lines).toContain('两篮用了 10 分钟，把三件货送到。');
    expect(lines).toContain('换成一体灯架后，改坐小船送到了。');
    expect(reasonReviewLine(run)).toContain('一体灯架 6 千克');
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
    expect(fixed!.run.transport.baskets).toEqual([[]]);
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

  it('不同玩家各有独立进度，游客使用共用档案', () => {
    expect(saveCurrentUser('小北', false)).not.toBeNull();
    const north = locatedRun('bulb');
    goLocation(north, 'lookout');
    expect(saveCampRun(north)).toBe(true);
    expect(campSaveKey()).toBe('wordarena.forestcamp.v1.小北');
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
    expect(campKeepsakeKey()).toBe('wordarena.forestcamp.keepsake.v1._guest');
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
    expect(keeps[0].lines).toContain('第一船装了 9 千克。');
    expect(keeps[0].commissionDone).toBe(false);
    expect(keeps[0].letter).toContain('塔灯亮了');

    // 同一次尝试完成新委托：更新同一条纪念，不重复新增
    startCommission(run);
    loadBaskets(run, [['stand', 'flag'], ['shade', 'box']]);
    submitReason(run, 'boat9');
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
