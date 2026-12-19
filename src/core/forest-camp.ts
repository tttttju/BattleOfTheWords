// 星火探索 · 第一关《消失的森林营地》规则层（X03 可玩样板）
// 所有题目与反馈都由这里的配置推导：定位回信 → 换件试灯 → 小船 / 索篮送货 → 新委托 → 复盘。
import { readKey, writeKey } from './kv';
import { loadCurrentUser, userProfileName } from './user';

export type CampLocationId = 'camp' | 'lookout' | 'shed' | 'dock' | 'cable' | 'island';
export type EvidenceId = 'note' | 'signal' | 'photo';
export type HouseId = 'songguo' | 'fengling' | 'luhua';
export type PartId = 'battery' | 'bulb';
export type GoodsId = 'stand' | 'shade' | 'box' | 'flag' | 'frame';
export type DeviceId = 'boat' | 'basket';
export type OrderId = 'main' | 'flag' | 'frame';
export type ReasonId = 'boat9' | 'basket5' | 'gate12';
export type HintDecision = 'team' | 'lamp' | 'firstDelivery' | 'flag' | 'frame';
export type CampStage = 'explore' | 'located' | 'repaired' | 'delivered' | 'commission-done';
export type SignalMark = 'short' | 'long';

export const CAMP_VERSION = 1;
export const CAMP_LIMITS = {
  boatKg: 9,
  basketKg: 5,
  gateMin: 12,
  basketOutMin: 4,
  basketBackMin: 2,
  maxTrips: 4,
};

export const CAMP_LOCATIONS: readonly { id: CampLocationId; name: string; blurb: string }[] = [
  { id: 'camp', name: '旧营地', blurb: '空帐篷、邮筒，还有一只总跟着人的松鼠。' },
  { id: 'lookout', name: '观景台', blurb: '白塔和三座小屋都在眼前，雾只遮住帐篷。' },
  { id: 'shed', name: '修理棚', blurb: '检修台、两件备用品和一只空维修箱。' },
  { id: 'dock', name: '芦苇码头', blurb: '一条小船系在木桩上，水线标尺贴着船舷。' },
  { id: 'cable', name: '松树索站', blurb: '空篮挂在老松树上，摇柄连着滑轮。' },
  { id: 'island', name: '湖心营地', blurb: '三座小屋和一座大塔灯，是芽他们现在住的地方。' },
];

export const EVIDENCE: Record<EvidenceId, { name: string; short: string; source: CampLocationId; text: string; back?: string }> = {
  note: {
    name: '队长便条', short: '便条', source: 'camp',
    text: '我们搬到湖上啦！在白塔东边。认准我们队的灯号。',
  },
  signal: {
    name: '灯号牌', short: '灯号牌', source: 'lookout',
    text: '芽的小队：短、短、长。',
  },
  photo: {
    name: '昨天的合影', short: '合影', source: 'camp',
    text: '营地里的合影，大家笑得很开心。',
    back: '昨天',
  },
};

export interface CampHouse {
  id: HouseId;
  name: string;
  /** 与白塔的位置关系 */
  relation: string;
  /** 方位说明，用于排查 */
  position: string;
  signal: SignalMark[];
}

export const HOUSES: readonly CampHouse[] = [
  { id: 'songguo', name: '松果屋', relation: '白塔西边', position: '西边，画面左侧', signal: ['short', 'short', 'long'] },
  { id: 'fengling', name: '风铃屋', relation: '白塔东北', position: '东北，画面右上', signal: ['long', 'short', 'short'] },
  { id: 'luhua', name: '芦花屋', relation: '白塔东南', position: '东南，画面右下', signal: ['short', 'short', 'long'] },
];
export const TARGET_HOUSE: HouseId = 'luhua';
export const PLATE_SIGNAL: SignalMark[] = ['short', 'short', 'long'];

export function houseById(id: HouseId): CampHouse {
  for (let i = 0; i < HOUSES.length; i++) if (HOUSES[i].id === id) return HOUSES[i];
  return HOUSES[2];
}

export function signalText(signal: readonly SignalMark[]): string {
  return signal.map((s) => (s === 'short' ? '短' : '长')).join('、');
}

export const PARTS: Record<PartId, { name: string; slot: string; goodName: string }> = {
  battery: { name: '电芯', slot: '电芯槽', goodName: '好电芯' },
  bulb: { name: '灯泡', slot: '灯泡座', goodName: '好灯泡' },
};

export const GOODS: Record<GoodsId, { name: string; kg: number; note?: string }> = {
  stand: { name: '灯座', kg: 4 },
  shade: { name: '灯罩', kg: 3 },
  box: { name: '维修箱', kg: 2 },
  flag: { name: '路标旗', kg: 1 },
  frame: { name: '一体灯架', kg: 6, note: '6 千克，整件运' },
};
export const GOODS_ORDER: readonly GoodsId[] = ['stand', 'shade', 'box', 'flag', 'frame'];

export const ORDERS: Record<OrderId, { title: string; goods: GoodsId[]; brief: string }> = {
  main: {
    title: '主线运单', goods: ['stand', 'shade', 'box'],
    brief: '把灯座、灯罩和维修箱送到湖心营地。',
  },
  flag: {
    title: '新委托 · 加一面旗', goods: ['stand', 'shade', 'box', 'flag'],
    brief: '原三件同规格备件，另加 1 千克路标旗。',
  },
  frame: {
    title: '新委托 · 一体灯架', goods: ['frame', 'box', 'flag'],
    brief: '灯座和灯罩改为一体灯架，另有维修箱和路标旗。',
  },
};

export const DEVICES: Record<DeviceId, { name: string; short: string; rule: string }> = {
  boat: { name: '小船', short: '小船舱', rule: '每船最多 9 千克 · 单程 12 分钟 · 只有一艘船' },
  basket: { name: '索篮', short: '索篮', rule: '每篮最多 5 千克 · 送去 4 分钟，空篮回来 2 分钟' },
};

export const REASONS: Record<ReasonId, { label: string }> = {
  boat9: { label: '船最多装 9 千克' },
  basket5: { label: '每篮最多装 5 千克' },
  gate12: { label: '雾门开 12 分钟' },
};
export const REASON_ORDER: readonly ReasonId[] = ['boat9', 'basket5', 'gate12'];

export const HINTS: Record<HintDecision, { name: string; levels: [string, string, string] }> = {
  team: {
    name: '找队伍',
    levels: [
      '去看看邮筒和望远镜。',
      '哪些屋子在白塔右边？它们怎么闪？',
      '把便条和灯号牌放一起，再看看芦花屋。',
    ],
  },
  lamp: {
    name: '试灯',
    levels: [
      '把一个旧件换成好件试试。',
      '哪个旧件换走以后灯亮了？',
      '点一下旧电芯的槽位换上好电芯，再点「试灯」。',
    ],
  },
  firstDelivery: {
    name: '首次送货',
    levels: [
      '两块牌子上的千克和分钟各管什么？',
      '有办法把较轻的两件放一起吗？',
      '标出灯罩和维修箱能装同一篮。',
    ],
  },
  flag: {
    name: '加送旗子',
    levels: [
      '数数这次多了什么。',
      '一船装得下吗？哪一篮还空 1 千克？',
      '把小旗放到灯座旁边试试。',
    ],
  },
  frame: {
    name: '一体灯架',
    levels: [
      '找出最重的那件。',
      '空篮只装灯架，能走吗？',
      '把灯架先放上船，再试着加入余下两件。',
    ],
  },
};
export const HINT_STEP_NAMES = ['看哪里', '比什么', '帮一步'] as const;

export interface ReplyAttempt {
  house: HouseId;
  cards: EvidenceId[];
  ok: boolean;
  code: 'ok' | 'photo' | 'west' | 'signal' | 'incomplete';
  message: string;
}

export interface LampTestRecord {
  battery: 'old' | 'good';
  bulb: 'old' | 'good';
  lit: boolean;
}

export type TransportStatus = 'missing' | 'overload' | 'timeout' | 'success' | 'need-reason';

export interface TransportResult {
  status: TransportStatus;
  ok: boolean;
  device: DeviceId;
  order: OrderId;
  totalKg: number;
  minutes: number | null;
  overloadKg: number;
  /** 超载发生在第几趟，从 0 开始；不适用为 -1 */
  tripIndex: number;
  basketCount: number;
  missing: GoodsId[];
  formula: string;
  message: string;
  alreadyDone?: boolean;
}

export interface PlanSnapshot {
  order: OrderId;
  device: DeviceId;
  boat: GoodsId[];
  baskets: GoodsId[][];
  result: TransportResult;
}

export interface CampTransport {
  order: OrderId;
  device: DeviceId;
  boat: GoodsId[];
  baskets: GoodsId[][];
  trialBoat: TransportResult | null;
  trialBasket: TransportResult | null;
  firstPlanMain: PlanSnapshot | null;
  firstPlanNew: PlanSnapshot | null;
  firstChanged: GoodsId[] | null;
  changed: GoodsId[];
  reason: ReasonId | null;
  firstReason: ReasonId | null;
  mainDelivered: boolean;
  mainRoute: DeviceId | null;
  commissionStarted: boolean;
  commissionDone: boolean;
}

export interface CampRun {
  version: number;
  fault: PartId;
  location: CampLocationId | null;
  visited: Record<CampLocationId, boolean>;
  found: {
    mailbox: boolean;
    photo: boolean;
    pinecone: boolean;
    telescope: boolean;
    plate: boolean;
    crankDemo: boolean;
  };
  evidence: Record<EvidenceId, boolean>;
  replyHouse: HouseId | null;
  replyCards: EvidenceId[];
  located: boolean;
  firstReply: ReplyAttempt | null;
  lastReply: ReplyAttempt | null;
  parts: Record<PartId, 'old' | 'good'>;
  lampTests: LampTestRecord[];
  testedReplacement: boolean;
  firstVerify: PartId | null;
  boxPart: PartId | null;
  transport: CampTransport;
  hints: Partial<Record<HintDecision, number>>;
  createdAt: number;
  updatedAt: number;
}

function emptyTransport(): CampTransport {
  return {
    order: 'main',
    device: 'boat',
    boat: [],
    baskets: [[]],
    trialBoat: null,
    trialBasket: null,
    firstPlanMain: null,
    firstPlanNew: null,
    firstChanged: null,
    changed: [],
    reason: null,
    firstReason: null,
    mainDelivered: false,
    mainRoute: null,
    commissionStarted: false,
    commissionDone: false,
  };
}

export function createCampRun(opts: { fault?: PartId; now?: number } = {}): CampRun {
  const now = opts.now || Date.now();
  return {
    version: CAMP_VERSION,
    fault: opts.fault === 'bulb' ? 'bulb' : 'battery',
    location: null,
    visited: { camp: false, lookout: false, shed: false, dock: false, cable: false, island: false },
    found: { mailbox: false, photo: false, pinecone: false, telescope: false, plate: false, crankDemo: false },
    evidence: { note: false, signal: false, photo: false },
    replyHouse: null,
    replyCards: [],
    located: false,
    firstReply: null,
    lastReply: null,
    parts: { battery: 'old', bulb: 'old' },
    lampTests: [],
    testedReplacement: false,
    firstVerify: null,
    boxPart: null,
    transport: emptyTransport(),
    hints: {},
    createdAt: now,
    updatedAt: now,
  };
}

export function campStage(run: CampRun): CampStage {
  if (run.transport.commissionDone) return 'commission-done';
  if (run.transport.mainDelivered) return 'delivered';
  if (run.boxPart) return 'repaired';
  if (run.located) return 'located';
  return 'explore';
}

export function currentGoal(run: CampRun): string {
  const stage = campStage(run);
  if (stage === 'explore') return '找到芽的小队：哪一盏灯是芽的？';
  if (stage === 'located') return '试出该带的零件';
  if (stage === 'repaired') return '雾合拢前，把三件货送到湖心营地';
  if (stage === 'delivered') {
    const t = run.transport;
    if (t.commissionStarted) return '新委托：' + ORDERS[t.order].title.replace('新委托 · ', '') + '，还能照上次那样送吗？';
    return '新委托：还能照上次那样送吗？';
  }
  return '塔灯亮了！回看你的回信';
}

export function currentHintDecision(run: CampRun): HintDecision {
  const stage = campStage(run);
  if (stage === 'explore') return 'team';
  if (stage === 'located') return 'lamp';
  if (stage === 'delivered') {
    if (run.transport.commissionStarted) return run.transport.order === 'frame' ? 'frame' : 'flag';
    return 'firstDelivery';
  }
  if (stage === 'repaired') {
    if (run.transport.commissionStarted) return run.transport.order === 'frame' ? 'frame' : 'flag';
    return 'firstDelivery';
  }
  return 'firstDelivery';
}

export function hintLevel(run: CampRun, decision: HintDecision): number {
  return run.hints[decision] || 0;
}

export function advanceHint(run: CampRun, decision: HintDecision): number {
  const cur = hintLevel(run, decision);
  const next = Math.min(3, Math.max(1, cur + 1));
  run.hints[decision] = next;
  return next;
}

export function maxHintLevel(run: CampRun): number {
  let max = 0;
  (Object.keys(run.hints) as HintDecision[]).forEach((k) => {
    const v = run.hints[k] || 0;
    if (v > max) max = v;
  });
  return max;
}

// ---------- 场景与调查 ----------

export function goLocation(run: CampRun, id: CampLocationId): boolean {
  if (id === 'island' && !run.located) return false;
  run.location = id;
  run.visited[id] = true;
  return true;
}

export function goMap(run: CampRun): void {
  run.location = null;
}

export function inspectMailbox(run: CampRun): string {
  run.found.mailbox = true;
  run.evidence.note = true;
  return EVIDENCE.note.text;
}

export function inspectPhoto(run: CampRun): string {
  run.found.photo = true;
  run.evidence.photo = true;
  return '合影背面写着：「' + (EVIDENCE.photo.back || '昨天') + '」。';
}

export function inspectPinecone(run: CampRun): string {
  run.found.pinecone = true;
  return '松鼠抱着松果，一下藏进了帽子里。';
}

export function inspectTelescope(run: CampRun): string {
  run.found.telescope = true;
  return '三座小屋的灯轮流闪：松果屋短短长，风铃屋长短短，芦花屋短短长。';
}

export function inspectPlate(run: CampRun): string {
  run.found.plate = true;
  run.evidence.signal = true;
  return '灯号牌：' + EVIDENCE.signal.text;
}

export function inspectCrank(run: CampRun): string {
  run.found.crankDemo = true;
  return '摇柄转一圈：空篮送去 4 分钟，空篮回来 2 分钟，一共 6 分钟。';
}

// ---------- 任务一 · 定位回信 ----------

export function chooseHouse(run: CampRun, id: HouseId): void {
  run.replyHouse = id;
}

export function toggleReplyCard(run: CampRun, id: EvidenceId): { ok: boolean; message: string } {
  if (!run.evidence[id]) {
    const source = CAMP_LOCATIONS.filter((l) => l.id === EVIDENCE[id].source)[0];
    return { ok: false, message: `还没有${EVIDENCE[id].name}。去${source ? source.name : '原来的地方'}找找。` };
  }
  const idx = run.replyCards.indexOf(id);
  if (idx >= 0) {
    run.replyCards.splice(idx, 1);
    return { ok: true, message: '把卡取了回来。' };
  }
  if (run.replyCards.length >= 2) {
    return { ok: false, message: '回信只能贴两张卡，先取下一张。' };
  }
  run.replyCards.push(id);
  return { ok: true, message: '贴在回信上：' + EVIDENCE[id].name + '。' };
}

export function replyCardSet(cards: readonly EvidenceId[]): string {
  return cards.slice().sort().join('+');
}

export function sendReply(run: CampRun): ReplyAttempt {
  const cards = run.replyCards.slice();
  const house = run.replyHouse;
  if (!house || cards.length !== 2) {
    return {
      house: house || 'luhua', cards, ok: false, code: 'incomplete',
      message: !house ? '先选一座屋，再从手记选两张卡。' : '从手记选两张卡贴到「给芽的回信」。',
    };
  }
  let code: ReplyAttempt['code'] = 'ok';
  let message = '';
  if (cards.indexOf('photo') >= 0) {
    code = 'photo';
    message = '合影翻面露出「昨天」。今天搬家了。还有今天的线索吗？';
  } else if (house === TARGET_HOUSE) {
    code = 'ok';
    message = '看到你的信啦！我们在芦花屋。塔灯灭了，回家的路都藏进雾里了。';
  } else if (house === 'songguo') {
    code = 'west';
    message = '镜头拉远：白塔在松果屋的右边，松果屋在白塔西边，不在东边。';
  } else {
    code = 'signal';
    message = '风铃屋的灯号重放：长、短、短，和灯号牌的短、短、长不一样。';
  }
  const attempt: ReplyAttempt = { house, cards, ok: code === 'ok', code, message };
  run.lastReply = attempt;
  if (!run.firstReply) run.firstReply = { ...attempt, cards: cards.slice() };
  if (attempt.ok) {
    run.located = true;
    message += ' 芽又附了一张维修单：我用小索篮送回了旧电芯和旧灯泡。只有一件坏了，帮我试试吧！';
    run.lastReply.message = message;
  }
  return run.lastReply;
}

// ---------- 任务二 · 换件试灯 ----------

export function installGood(run: CampRun, part: PartId): boolean {
  if (!run.located || run.boxPart) return false;
  run.parts = { battery: 'old', bulb: 'old' };
  run.parts[part] = 'good';
  return true;
}

export function resetParts(run: CampRun): void {
  run.parts = { battery: 'old', bulb: 'old' };
}

export function testLamp(run: CampRun): { lit: boolean; record: LampTestRecord; replacement: boolean } {
  const record: LampTestRecord = { battery: run.parts.battery, bulb: run.parts.bulb, lit: false };
  const replacement = run.parts.battery === 'good' || run.parts.bulb === 'good';
  const lit = (run.fault === 'battery' && run.parts.battery === 'good') || (run.fault === 'bulb' && run.parts.bulb === 'good');
  record.lit = lit;
  run.lampTests.push(record);
  if (replacement) run.testedReplacement = true;
  return { lit, record, replacement };
}

export function selectBoxPart(run: CampRun, part: PartId): { ok: boolean; code: 'ok' | 'need-location' | 'need-test' | 'wrong' | 'already'; message: string } {
  if (!run.located) return { ok: false, code: 'need-location', message: '等湖上的维修单。去观景台找找他们。' };
  if (run.boxPart) return { ok: true, code: 'already', message: '维修箱已经封好了，里面装着好' + PARTS[run.boxPart].name + '。' };
  if (!run.testedReplacement) return { ok: false, code: 'need-test', message: '先换一个好零件试试灯，再决定往箱子里装什么。' };
  if (!run.firstVerify) run.firstVerify = part;
  if (part !== run.fault) {
    // 验货：所选好件 + 另一件旧件复测，灯灭并留下一条试灯记录
    const record: LampTestRecord = { battery: 'old', bulb: 'old', lit: false };
    record[part] = 'good';
    run.lampTests.push(record);
    return { ok: false, code: 'wrong', message: '装这件，灯还是黑的。看看两次哪里不同？' };
  }
  run.boxPart = part;
  return { ok: true, code: 'ok', message: '封箱！维修箱里装着好' + PARTS[part].name + '。货架旁出现一张货单。' };
}

// ---------- 任务三 · 装载与运输 ----------

export function orderGoods(order: OrderId): readonly GoodsId[] {
  return ORDERS[order].goods;
}

export function weightOf(ids: readonly GoodsId[]): number {
  let sum = 0;
  for (let i = 0; i < ids.length; i++) sum += GOODS[ids[i]].kg;
  return sum;
}

export function placedGoods(run: CampRun): GoodsId[] {
  const t = run.transport;
  const out: GoodsId[] = t.boat.slice();
  for (let i = 0; i < t.baskets.length; i++) {
    for (let j = 0; j < t.baskets[i].length; j++) out.push(t.baskets[i][j]);
  }
  return out;
}

export function goodsPlace(run: CampRun, good: GoodsId): 'table' | 'boat' | number {
  const t = run.transport;
  if (t.boat.indexOf(good) >= 0) return 'boat';
  for (let i = 0; i < t.baskets.length; i++) {
    if (t.baskets[i].indexOf(good) >= 0) return i;
  }
  return 'table';
}

export function missingGoods(run: CampRun): GoodsId[] {
  const placed = placedGoods(run);
  return orderGoods(run.transport.order).filter((g) => placed.indexOf(g) < 0);
}

export function allLoaded(run: CampRun): boolean {
  return missingGoods(run).length === 0;
}

export function setDevice(run: CampRun, device: DeviceId): void {
  if (run.transport.device === device) return;
  run.transport.device = device;
  // 设备切换时货物回到桌上，保留上一次试跑图用于比较
  run.transport.boat = [];
  run.transport.baskets = [[]];
}

export function addBasketTrip(run: CampRun): boolean {
  if (run.transport.baskets.length >= CAMP_LIMITS.maxTrips) return false;
  run.transport.baskets.push([]);
  return true;
}

export function removeLastBasketTrip(run: CampRun): boolean {
  const t = run.transport;
  if (t.baskets.length <= 1) return false;
  if (t.baskets[t.baskets.length - 1].length > 0) return false;
  t.baskets.pop();
  return true;
}

export function placeGoods(run: CampRun, good: GoodsId, trip?: number): boolean {
  const t = run.transport;
  if (orderGoods(t.order).indexOf(good) < 0) return false;
  if (placedGoods(run).indexOf(good) >= 0) return false;
  if (t.device === 'boat') {
    t.boat.push(good);
    return true;
  }
  const idx = typeof trip === 'number' ? trip : 0;
  if (idx < 0 || idx >= t.baskets.length) return false;
  t.baskets[idx].push(good);
  return true;
}

export function recallGoods(run: CampRun, good: GoodsId): boolean {
  const t = run.transport;
  let i = t.boat.indexOf(good);
  if (i >= 0) {
    t.boat.splice(i, 1);
    return true;
  }
  for (i = 0; i < t.baskets.length; i++) {
    const j = t.baskets[i].indexOf(good);
    if (j >= 0) {
      t.baskets[i].splice(j, 1);
      return true;
    }
  }
  return false;
}

function basketFormula(n: number): string {
  if (n <= 0) return '0';
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) parts.push(String(CAMP_LIMITS.basketBackMin));
    parts.push(String(CAMP_LIMITS.basketOutMin));
  }
  const minutes = CAMP_LIMITS.basketOutMin * n + CAMP_LIMITS.basketBackMin * (n - 1);
  return parts.join('＋') + '＝' + minutes;
}

export function evaluateTransport(run: CampRun): TransportResult {
  const t = run.transport;
  const device = t.device;
  const order = t.order;
  const goods = orderGoods(order);
  const totalKg = weightOf(goods);
  const base: TransportResult = {
    status: 'missing', ok: false, device, order, totalKg,
    minutes: null, overloadKg: 0, tripIndex: -1, basketCount: 0,
    missing: [], formula: '', message: '',
  };
  const missing = missingGoods(run);
  if (missing.length > 0) {
    base.missing = missing;
    base.message = '桌上还剩' + GOODS[missing[0]].name + '。塔灯轮廓缺一块。';
    return base;
  }
  if (device === 'boat') {
    if (totalKg > CAMP_LIMITS.boatKg) {
      const over = totalKg - CAMP_LIMITS.boatKg;
      return {
        ...base, status: 'overload', overloadKg: over, missing: [],
        message: `小船最多装 ${CAMP_LIMITS.boatKg} 千克，这批货 ${totalKg} 千克，超了 ${over} 千克。浪花拍上船舷。`,
      };
    }
    return {
      ...base, status: 'success', ok: true, minutes: CAMP_LIMITS.gateMin, missing: [],
      message: `一船装 ${totalKg} 千克，${CAMP_LIMITS.gateMin} 分钟靠岸，雾门在船后合上。`,
    };
  }
  // 索篮：自动跳过空趟，按剩下顺序逐篮过秤
  const used = t.baskets.filter((b) => b.length > 0);
  for (let i = 0; i < t.baskets.length; i++) {
    if (t.baskets[i].length === 0) continue;
    const w = weightOf(t.baskets[i]);
    if (w > CAMP_LIMITS.basketKg) {
      return {
        ...base, status: 'overload', overloadKg: w - CAMP_LIMITS.basketKg, tripIndex: i,
        missing: [], message: `第 ${i + 1} 篮装了 ${w} 千克，秤停在 ${w}，超了 ${w - CAMP_LIMITS.basketKg} 千克。点任一件可以撤回。`,
      };
    }
  }
  const n = used.length;
  const minutes = CAMP_LIMITS.basketOutMin * n + CAMP_LIMITS.basketBackMin * (n - 1);
  const formula = basketFormula(n);
  if (minutes > CAMP_LIMITS.gateMin) {
    return {
      ...base, status: 'timeout', minutes, basketCount: n, formula, missing: [],
      message: `走到第 ${CAMP_LIMITS.gateMin} 分钟时，第 ${n} 趟还在岸边。${formula}，雾门只开 ${CAMP_LIMITS.gateMin} 分钟。`,
    };
  }
  return {
    ...base, status: 'success', ok: true, minutes, basketCount: n, formula, missing: [],
    message: n === 1
      ? `一篮 ${minutes} 分钟送到。`
      : `${n} 篮用了 ${minutes} 分钟送到，雾门还剩 ${CAMP_LIMITS.gateMin - minutes} 分钟。`,
  };
}

export function needsReason(run: CampRun): boolean {
  return run.transport.order !== 'main' && !run.transport.reason && allLoaded(run);
}

export function submitReason(run: CampRun, reason: ReasonId): void {
  if (run.transport.order === 'main') return;
  if (!run.transport.firstReason) run.transport.firstReason = reason;
  run.transport.reason = reason;
}

function cloneResult(r: TransportResult): TransportResult {
  return { ...r, missing: r.missing.slice() };
}

function snapshot(run: CampRun, result: TransportResult): PlanSnapshot {
  const t = run.transport;
  return {
    order: t.order,
    device: t.device,
    boat: t.boat.slice(),
    baskets: t.baskets.map((b) => b.slice()),
    result: cloneResult(result),
  };
}

function recordFirstPlan(run: CampRun, result: TransportResult): void {
  if (!allLoaded(run)) return;
  const t = run.transport;
  if (t.order === 'main') {
    if (!t.firstPlanMain) t.firstPlanMain = snapshot(run, result);
  } else if (!t.firstPlanNew) {
    t.firstPlanNew = snapshot(run, result);
  }
}

function needReasonResult(run: CampRun): TransportResult {
  const t = run.transport;
  return {
    status: 'need-reason', ok: false, device: t.device, order: t.order, totalKg: weightOf(orderGoods(t.order)),
    minutes: null, overloadKg: 0, tripIndex: -1, basketCount: 0, missing: [], formula: '',
    message: '先贴一张「我考虑了……」的牌，再试跑或出发。',
  };
}

export function trialRun(run: CampRun): TransportResult {
  if (needsReason(run)) return needReasonResult(run);
  const result = evaluateTransport(run);
  recordFirstPlan(run, result);
  if (run.transport.device === 'boat') run.transport.trialBoat = cloneResult(result);
  else run.transport.trialBasket = cloneResult(result);
  return result;
}

export function depart(run: CampRun): TransportResult {
  if (needsReason(run)) return needReasonResult(run);
  const result = evaluateTransport(run);
  recordFirstPlan(run, result);
  if (run.transport.device === 'boat') run.transport.trialBoat = cloneResult(result);
  else run.transport.trialBasket = cloneResult(result);
  if (!result.ok) return result;
  const t = run.transport;
  if (t.order === 'main') {
    if (!t.mainDelivered) {
      t.mainDelivered = true;
      t.mainRoute = t.device;
    } else {
      result.alreadyDone = true;
    }
  } else {
    if (!t.commissionDone) t.commissionDone = true;
    else result.alreadyDone = true;
  }
  return result;
}

export function startCommission(run: CampRun): boolean {
  const t = run.transport;
  if (!t.mainDelivered || !t.mainRoute || t.commissionStarted) return false;
  t.order = t.mainRoute === 'boat' ? 'flag' : 'frame';
  t.commissionStarted = true;
  t.device = t.mainRoute;
  t.boat = [];
  t.baskets = [[]];
  t.trialBoat = null;
  t.trialBasket = null;
  t.changed = [];
  t.reason = null;
  t.firstPlanNew = null;
  return true;
}

export function previousGoodsFor(run: CampRun): readonly GoodsId[] {
  const t = run.transport;
  if (t.order === 'frame') return ORDERS.main.goods;
  if (t.order === 'flag') return ORDERS.main.goods;
  return ORDERS.main.goods;
}

export function commissionGoodsOptions(order: OrderId): GoodsId[] {
  const seen: GoodsId[] = [];
  const add = (g: GoodsId) => { if (seen.indexOf(g) < 0) seen.push(g); };
  ORDERS.main.goods.forEach(add);
  ORDERS[order].goods.forEach(add);
  return seen;
}

export function toggleChanged(run: CampRun, good: GoodsId): void {
  const t = run.transport;
  if (t.order === 'main') return;
  if (commissionGoodsOptions(t.order).indexOf(good) < 0) return;
  const i = t.changed.indexOf(good);
  if (i >= 0) t.changed.splice(i, 1);
  else t.changed.push(good);
}

export function confirmChanged(run: CampRun): void {
  const t = run.transport;
  if (t.order !== 'main' && !t.firstChanged) t.firstChanged = t.changed.slice();
}

export function startRouteRetry(run: CampRun): boolean {
  const t = run.transport;
  if (!t.mainDelivered || !t.mainRoute) return false;
  t.order = 'main';
  t.device = t.mainRoute === 'boat' ? 'basket' : 'boat';
  t.boat = [];
  t.baskets = [[]];
  t.changed = [];
  t.reason = null;
  return true;
}

// ---------- 复盘与回信 ----------

export function recapLines(run: CampRun): string[] {
  const lines: string[] = [];
  if (run.located) {
    if (run.firstReply && run.firstReply.ok) lines.push('你用便条和灯号找到了芽。');
    else lines.push('改了几次信，你用便条和灯号找到了芽。');
  }
  if (run.boxPart) {
    if (run.firstVerify && run.firstVerify !== run.boxPart) {
      lines.push(`试过装${PARTS[run.firstVerify].name}灯不亮，换上${PARTS[run.boxPart].name}，塔灯亮了。`);
    } else {
      lines.push(`换上${PARTS[run.boxPart].name}，塔灯亮了。`);
    }
  }
  const t = run.transport;
  if (t.mainDelivered && t.mainRoute) {
    if (t.mainRoute === 'boat') lines.push('第一船装了 9 千克。');
    else lines.push('两篮用了 10 分钟，把三件货送到。');
  }
  if (t.commissionDone) {
    if (t.mainRoute === 'boat') lines.push('多一面旗后，你用两篮送到了。');
    else lines.push('换成一体灯架后，改坐小船送到了。');
  }
  return lines;
}

export function reasonReviewLine(run: CampRun): string {
  const t = run.transport;
  if (!t.firstReason || !t.commissionDone) return '';
  const picked = '「' + REASONS[t.firstReason].label + '」';
  if (t.order === 'flag') {
    return `你贴的是${picked}。小船最多装 9 千克，多一面旗后共 10 千克，船会超 1 千克。`;
  }
  return `你贴的是${picked}。每篮最多装 5 千克，一体灯架 6 千克，放不进任何一个篮子。`;
}

export function commissionLetter(t: CampTransport): string {
  if (t.order === 'flag') return '路标旗挂上了！湖边多了一盏回家的路标。谢谢你。';
  return '一体灯架亮得很稳！湖边多了一盏回家的路标。谢谢你。';
}

// ---------- 存档：按当前本机玩家保存，损坏时退回可验证节点 ----------

export const CAMP_SAVE_PREFIX = 'wordarena.forestcamp.v1';

export function campPlayerKey(): string {
  const user = loadCurrentUser();
  const name = user ? userProfileName(user) : '';
  return name || '_guest';
}

export function campSaveKey(player = campPlayerKey()): string {
  return CAMP_SAVE_PREFIX + '.' + player;
}

export function saveCampRun(run: CampRun, player = campPlayerKey()): boolean {
  run.updatedAt = Date.now();
  return writeKey(campSaveKey(player), JSON.stringify(run));
}

function isRecord(v: unknown): v is Record<string, any> {
  return !!v && typeof v === 'object' && !Array.isArray(v);
}

function validGoods(v: unknown): GoodsId[] {
  if (!Array.isArray(v)) return [];
  const out: GoodsId[] = [];
  for (let i = 0; i < v.length; i++) {
    const g = v[i] as GoodsId;
    if (GOODS_ORDER.indexOf(g) >= 0 && out.indexOf(g) < 0) out.push(g);
  }
  return out;
}

function restoreResult(v: unknown): TransportResult | null {
  if (!isRecord(v)) return null;
  if (v.status !== 'missing' && v.status !== 'overload' && v.status !== 'timeout' && v.status !== 'success') return null;
  if (v.device !== 'boat' && v.device !== 'basket') return null;
  if (v.order !== 'main' && v.order !== 'flag' && v.order !== 'frame') return null;
  return {
    status: v.status,
    ok: v.ok === true,
    device: v.device,
    order: v.order,
    totalKg: typeof v.totalKg === 'number' ? v.totalKg : 0,
    minutes: typeof v.minutes === 'number' ? v.minutes : null,
    overloadKg: typeof v.overloadKg === 'number' ? v.overloadKg : 0,
    tripIndex: typeof v.tripIndex === 'number' ? v.tripIndex : -1,
    basketCount: typeof v.basketCount === 'number' ? v.basketCount : 0,
    missing: validGoods(v.missing),
    formula: typeof v.formula === 'string' ? v.formula : '',
    message: typeof v.message === 'string' ? v.message : '',
  };
}

function restoreSnapshot(v: unknown, repaired: { changed: boolean }): PlanSnapshot | null {
  if (!isRecord(v)) return null;
  if (v.order !== 'main' && v.order !== 'flag' && v.order !== 'frame') { repaired.changed = true; return null; }
  if (v.device !== 'boat' && v.device !== 'basket') { repaired.changed = true; return null; }
  const result = restoreResult(v.result);
  if (!result) { repaired.changed = true; return null; }
  const need = orderGoods(v.order);
  const boat = validGoods(v.boat).filter((g) => need.indexOf(g) >= 0);
  const baskets: GoodsId[][] = [];
  if (Array.isArray(v.baskets)) {
    for (let i = 0; i < Math.min(CAMP_LIMITS.maxTrips, v.baskets.length); i++) {
      baskets.push(validGoods(v.baskets[i]).filter((g) => need.indexOf(g) >= 0));
    }
  }
  if (!baskets.length) baskets.push([]);
  return { order: v.order, device: v.device, boat, baskets, result };
}

/** 读取存档；若有不一致，退回最近能确认的节点并返回提示。 */
export function parseCampRun(raw: string | null): { run: CampRun; repaired: boolean; message: string } | null {
  if (!raw) return null;
  let data: unknown = null;
  try { data = JSON.parse(raw); } catch { return null; }
  if (!isRecord(data) || data.version !== CAMP_VERSION) return null;
  const fault: PartId = data.fault === 'bulb' ? 'bulb' : 'battery';
  const run = createCampRun({ fault, now: typeof data.createdAt === 'number' ? data.createdAt : Date.now() });
  const repaired = { changed: false };
  const locIds: CampLocationId[] = ['camp', 'lookout', 'shed', 'dock', 'cable', 'island'];
  if (typeof data.location === 'string' && locIds.indexOf(data.location as CampLocationId) >= 0) run.location = data.location as CampLocationId;
  else if (data.location !== null && data.location !== undefined) repaired.changed = true;
  locIds.forEach((id) => { run.visited[id] = isRecord(data.visited) && data.visited[id] === true; });
  const foundKeys = ['mailbox', 'photo', 'pinecone', 'telescope', 'plate', 'crankDemo'] as const;
  foundKeys.forEach((k) => { run.found[k] = isRecord(data.found) && data.found[k] === true; });
  (Object.keys(run.evidence) as EvidenceId[]).forEach((k) => { run.evidence[k] = isRecord(data.evidence) && data.evidence[k] === true; });
  if (run.found.mailbox) run.evidence.note = true;
  if (run.found.photo) run.evidence.photo = true;
  if (run.found.plate) run.evidence.signal = true;

  if (Array.isArray(data.replyCards)) {
    const cards: EvidenceId[] = [];
    data.replyCards.forEach((c: unknown) => {
      if ((c === 'note' || c === 'signal' || c === 'photo') && run.evidence[c] && cards.indexOf(c) < 0 && cards.length < 2) cards.push(c);
    });
    run.replyCards = cards;
  }
  if (data.replyHouse === 'songguo' || data.replyHouse === 'fengling' || data.replyHouse === 'luhua') run.replyHouse = data.replyHouse;

  const restoreAttempt = (v: unknown): ReplyAttempt | null => {
    if (!isRecord(v)) return null;
    if (v.house !== 'songguo' && v.house !== 'fengling' && v.house !== 'luhua') return null;
    const cards = Array.isArray(v.cards) ? v.cards.filter((c: unknown): c is EvidenceId => c === 'note' || c === 'signal' || c === 'photo') : [];
    const code = v.code === 'ok' || v.code === 'photo' || v.code === 'west' || v.code === 'signal' || v.code === 'incomplete' ? v.code : 'incomplete';
    return { house: v.house, cards, ok: v.ok === true && code === 'ok', code, message: typeof v.message === 'string' ? v.message : '' };
  };
  run.firstReply = restoreAttempt(data.firstReply);
  run.lastReply = restoreAttempt(data.lastReply);
  run.located = data.located === true;
  if (run.located && !run.firstReply) repaired.changed = true;

  if (isRecord(data.parts)) {
    run.parts = { battery: data.parts.battery === 'good' ? 'good' : 'old', bulb: data.parts.bulb === 'good' ? 'good' : 'old' };
    if (run.parts.battery === 'good' && run.parts.bulb === 'good') {
      run.parts.bulb = 'old';
      repaired.changed = true;
    }
  }
  if (Array.isArray(data.lampTests)) {
    data.lampTests.forEach((rec: unknown) => {
      if (!isRecord(rec)) return;
      run.lampTests.push({
        battery: rec.battery === 'good' ? 'good' : 'old',
        bulb: rec.bulb === 'good' ? 'good' : 'old',
        lit: rec.lit === true,
      });
    });
  }
  run.testedReplacement = data.testedReplacement === true || run.lampTests.some((t) => t.battery === 'good' || t.bulb === 'good');
  if (data.firstVerify === 'battery' || data.firstVerify === 'bulb') run.firstVerify = data.firstVerify;
  if (data.boxPart === 'battery' || data.boxPart === 'bulb') run.boxPart = data.boxPart;

  // 任务依赖修复：定位 → 试灯 → 验货 → 送货 → 新委托
  if (!run.located) {
    if (run.boxPart || run.replyHouse || run.replyCards.length) {
      // 未定位时保留选卡与屋子（属于当前操作），其余维修进度退回
      if (run.boxPart) repaired.changed = true;
      run.boxPart = null;
      run.firstVerify = null;
      run.lampTests = [];
      run.testedReplacement = false;
      run.parts = { battery: 'old', bulb: 'old' };
    }
  }
  if (run.boxPart && !run.testedReplacement) {
    repaired.changed = true;
    run.boxPart = null;
  }
  if (run.location === 'island' && !run.located) {
    run.location = null;
    repaired.changed = true;
  }

  const src = isRecord(data.transport) ? data.transport : {};
  const t = run.transport;
  if (!run.boxPart) {
    // 没修好之前不存在货单与运输进度
    if (src.boat || src.baskets || src.mainDelivered || src.commissionStarted || src.commissionDone) repaired.changed = true;
    // 但保留之前选过的设备偏好与提示记录无妨；运输重置
  } else {
    const order: OrderId = src.order === 'flag' || src.order === 'frame' ? src.order : 'main';
    const device: DeviceId = src.device === 'basket' ? 'basket' : 'boat';
    t.order = order;
    t.device = device;
    const need = orderGoods(order);
    const cleanList = (v: unknown): boolean => {
      if (!Array.isArray(v)) return false;
      const seen: GoodsId[] = [];
      for (let i = 0; i < v.length; i++) {
        const g = v[i] as GoodsId;
        if (GOODS_ORDER.indexOf(g) < 0 || need.indexOf(g) < 0 || seen.indexOf(g) >= 0) return false;
        seen.push(g);
      }
      return true;
    };
    const rawBoatClean = cleanList(src.boat);
    const rawBasketsClean = Array.isArray(src.baskets) && src.baskets.length >= 1 && src.baskets.length <= CAMP_LIMITS.maxTrips && src.baskets.every((b: unknown) => cleanList(b));
    const inputBoat = validGoods(src.boat).filter((g) => need.indexOf(g) >= 0);
    const inputBasketsRaw = Array.isArray(src.baskets) ? src.baskets : [[]];
    const inputBaskets: GoodsId[][] = [];
    for (let i = 0; i < Math.min(CAMP_LIMITS.maxTrips, Math.max(1, inputBasketsRaw.length)); i++) {
      inputBaskets.push(validGoods(inputBasketsRaw[i]).filter((g) => need.indexOf(g) >= 0));
    }
    const seen: GoodsId[] = [];
    t.boat = [];
    t.baskets = inputBaskets.map(() => []);
    // 去重：同一件货只保留第一次出现的位置
    if (device === 'boat') {
      inputBoat.forEach((g) => { if (seen.indexOf(g) < 0) { seen.push(g); t.boat.push(g); } });
      if (!rawBoatClean) repaired.changed = true;
      if (inputBaskets.some((b) => b.length)) repaired.changed = true;
    } else {
      inputBaskets.forEach((b, bi) => b.forEach((g) => { if (seen.indexOf(g) < 0) { seen.push(g); t.baskets[bi].push(g); } }));
      if (!rawBasketsClean) repaired.changed = true;
      if (Array.isArray(src.boat) && src.boat.length > 0) repaired.changed = true;
      if (!t.baskets.length) t.baskets = [[]];
    }
    t.trialBoat = restoreResult(src.trialBoat);
    t.trialBasket = restoreResult(src.trialBasket);
    t.firstPlanMain = restoreSnapshot(src.firstPlanMain, repaired);
    t.firstPlanNew = restoreSnapshot(src.firstPlanNew, repaired);
    t.firstChanged = Array.isArray(src.firstChanged) ? validGoods(src.firstChanged) : null;
    t.changed = validGoods(src.changed);
    t.reason = src.reason === 'boat9' || src.reason === 'basket5' || src.reason === 'gate12' ? src.reason : null;
    t.firstReason = src.firstReason === 'boat9' || src.firstReason === 'basket5' || src.firstReason === 'gate12' ? src.firstReason : null;
    t.mainRoute = src.mainRoute === 'boat' || src.mainRoute === 'basket' ? src.mainRoute : null;
    t.mainDelivered = src.mainDelivered === true && !!t.mainRoute;
    if (src.mainDelivered === true && !t.mainRoute) repaired.changed = true;
    t.commissionStarted = src.commissionStarted === true;
    t.commissionDone = src.commissionDone === true;
    if (t.commissionStarted) {
      if (!t.mainDelivered) {
        t.commissionStarted = false;
        t.commissionDone = false;
        t.order = 'main';
        repaired.changed = true;
      } else {
        const expected: OrderId = t.mainRoute === 'boat' ? 'flag' : 'frame';
        if (order !== expected) {
          // 新委托运单必须与主线实际成功路线绑定
          t.order = expected;
          t.boat = [];
          t.baskets = [[]];
          repaired.changed = true;
        }
        t.commissionDone = src.commissionDone === true;
      }
    } else if (order !== 'main' || t.commissionDone) {
      t.order = 'main';
      t.commissionDone = false;
      repaired.changed = true;
    }
    if (!t.mainDelivered) {
      if (t.firstPlanMain) {
        // 未送到之前也可保留首次完整方案
      }
      t.mainRoute = null;
    }
  }

  if (isRecord(data.hints)) {
    (Object.keys(HINTS) as HintDecision[]).forEach((k) => {
      const v = data.hints[k];
      if (v === 1 || v === 2 || v === 3) run.hints[k] = v;
    });
  }
  run.updatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : Date.now();
  return {
    run,
    repaired: repaired.changed,
    message: repaired.changed ? '存档里有对不上的进度，已回到最近能确认的一步。' : '',
  };
}

export function loadCampRun(player = campPlayerKey()): { run: CampRun; repaired: boolean; message: string } | null {
  return parseCampRun(readKey(campSaveKey(player)));
}

/** 重新开始：保留既有营地回信纪念；通关后换另一种故障，另开一次尝试。 */
export function restartCampRun(player = campPlayerKey()): CampRun {
  const prev = loadCampRun(player);
  const old = prev?.run;
  const fault: PartId = old && campStage(old) === 'commission-done'
    ? (old.fault === 'battery' ? 'bulb' : 'battery')
    : (old?.fault || 'battery');
  const run = createCampRun({ fault, now: Math.max(Date.now(), (old?.createdAt || 0) + 1) });
  saveCampRun(run, player);
  return run;
}

export interface CampKeepsake {
  version: number;
  runId: number;
  fault: PartId;
  mainRoute: DeviceId | null;
  commissionDone: boolean;
  lines: string[];
  letter: string;
  finishedAt: number;
}

export const CAMP_KEEPSAKE_PREFIX = 'wordarena.forestcamp.keepsake.v1';

export function campKeepsakeKey(player = campPlayerKey()): string {
  return CAMP_KEEPSAKE_PREFIX + '.' + player;
}

function validKeepsake(v: unknown): CampKeepsake | null {
  if (!isRecord(v) || v.version !== CAMP_VERSION) return null;
  if (v.fault !== 'battery' && v.fault !== 'bulb') return null;
  if (v.mainRoute !== null && v.mainRoute !== 'boat' && v.mainRoute !== 'basket') return null;
  if (!Array.isArray(v.lines) || v.lines.some((x) => typeof x !== 'string')) return null;
  return {
    version: CAMP_VERSION,
    runId: typeof v.runId === 'number' ? v.runId : 0,
    fault: v.fault,
    mainRoute: v.mainRoute,
    commissionDone: v.commissionDone === true,
    lines: v.lines.slice(0, 6),
    letter: typeof v.letter === 'string' ? v.letter : '',
    finishedAt: typeof v.finishedAt === 'number' ? v.finishedAt : 0,
  };
}

export function loadCampKeepsakes(player = campPlayerKey()): CampKeepsake[] {
  try {
    const raw = JSON.parse(readKey(campKeepsakeKey(player)) || '[]');
    if (!Array.isArray(raw)) return [];
    const out: CampKeepsake[] = [];
    for (let i = 0; i < raw.length && out.length < 12; i++) {
      const item = validKeepsake(raw[i]);
      if (item) out.push(item);
    }
    return out;
  } catch {
    return [];
  }
}

/** 保留故事通关纪念：一张营地回信，按当前玩家独立保存。 */
export function saveCampKeepsake(run: CampRun, player = campPlayerKey()): boolean {
  if (!run.transport.mainDelivered && !run.transport.commissionDone) return false;
  const item: CampKeepsake = {
    version: CAMP_VERSION,
    runId: run.createdAt,
    fault: run.fault,
    mainRoute: run.transport.mainRoute,
    commissionDone: run.transport.commissionDone,
    lines: recapLines(run),
    letter: run.transport.commissionDone ? commissionLetter(run.transport) : '塔灯亮了！谢谢你，湖心营地从雾里露出来了。',
    finishedAt: run.updatedAt || Date.now(),
  };
  const list = loadCampKeepsakes(player).filter((k) => k.runId !== item.runId);
  list.unshift(item);
  return writeKey(campKeepsakeKey(player), JSON.stringify(list.slice(0, 12)));
}