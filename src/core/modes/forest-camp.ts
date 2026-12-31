// 星火探索 · 第一关《消失的森林营地》规则层（X03 可玩样板）
// 所有题目与反馈都由这里的配置推导：定位回信 → 换件试灯 → 小船 / 吊篮送货 → 新委托 → 复盘。
import { readKey, writeKey } from '../platform/kv';
import { loadCurrentUser, userProfileName } from '../platform/user';

export type CampLocationId = 'camp' | 'lookout' | 'shed' | 'dock' | 'cable' | 'island';
export type EvidenceId = 'note' | 'signal' | 'photo';
export type HouseId = 'songguo' | 'fengling' | 'luhua';
export type PartId = 'battery' | 'bulb';
export type GoodsId = 'stand' | 'shade' | 'box' | 'flag' | 'frame';
export type DeviceId = 'boat' | 'basket';
export type OrderId = 'main' | 'flag' | 'frame';
export type ReasonId = 'boat7' | 'basket4' | 'whole';
export type HintDecision = 'team' | 'lamp' | 'firstDelivery' | 'flag' | 'frame';
export type CampStage = 'explore' | 'located' | 'repaired' | 'delivered' | 'commission-done';
export const SIGNAL_WORDS = ['one', 'two', 'three'] as const;
export const CLUES = ['note', 'signal'] as const;
export type SignalCount = 2 | 3;

export const CAMP_VERSION = 2;
export const CAMP_LIMITS = {
  boatSlots: 7,
  basketSlots: 4,
  basketLimit: 2,
};

export const CAMP_LOCATIONS: readonly { id: CampLocationId; name: string; blurb: string }[] = [
  { id: 'camp', name: '旧营地', blurb: '空帐篷、邮筒，还有一只总跟着人的松鼠。' },
  { id: 'lookout', name: '观景台', blurb: '白塔和三座小屋都在眼前，雾只遮住帐篷。' },
  { id: 'shed', name: '修理棚', blurb: '修灯台、两件好零件和一只空零件盒。' },
  { id: 'dock', name: '芦苇码头', blurb: '一条小船系在木桩上，船边贴着刻度尺。' },
  { id: 'cable', name: '松树吊篮站', blurb: '空篮挂在老松树上，手摇把连着滑轮。' },
  { id: 'island', name: '湖心营地', blurb: '三座小屋和一座大塔灯，是芽他们现在住的地方。' },
];

export const EVIDENCE: Record<EvidenceId, { name: string; short: string; source: CampLocationId; text: string; back?: string }> = {
  note: {
    name: '队长便条', short: '便条', source: 'camp',
    text: '我们搬到湖上啦！在白塔右边。认准我们队的灯号。',
  },
  signal: {
    name: '灯号牌', short: '灯号牌', source: 'lookout',
    text: '今天的灯号',
  },
  photo: {
    name: '昨天的合影', short: '合影', source: 'camp',
    text: '营地里的合影，大家笑得很开心。',
    back: '昨天',
  },
};

export const HOUSE_NAMES = { songguo: '松果屋', fengling: '风铃屋', luhua: '芦花屋' };
export const TARGET_HOUSE: HouseId = 'luhua';

export function campHouses(count: SignalCount) {
  return [
    { id: 'songguo', left: true, top: false, count },
    { id: 'fengling', left: false, top: count === 2, count: count === 2 ? 3 : 2 },
    { id: 'luhua', left: false, top: count === 3, count },
  ] as const;
}

export function signalWord(run: CampRun): string {
  return SIGNAL_WORDS[run.signalCount - 1];
}

export const PARTS: Record<PartId, { name: string; slot: string; goodName: string }> = {
  battery: { name: '电池', slot: '电池槽', goodName: '好电池' },
  bulb: { name: '灯泡', slot: '灯泡座', goodName: '好灯泡' },
};

export const GOODS: Record<GoodsId, { name: string; slots: number; note?: string }> = {
  stand: { name: '灯座', slots: 3 },
  shade: { name: '灯罩', slots: 2 },
  box: { name: '零件盒', slots: 2 },
  flag: { name: '路标旗', slots: 1 },
  frame: { name: '连体大灯', slots: 5, note: '整件运' },
};
export const GOODS_ORDER: readonly GoodsId[] = ['stand', 'shade', 'box', 'flag', 'frame'];

export const ORDERS: Record<OrderId, { title: string; goods: GoodsId[]; brief: string }> = {
  main: {
    title: '第一次送货', goods: ['stand', 'shade', 'box'],
    brief: '把灯座、灯罩和零件盒送到湖心营地。',
  },
  flag: {
    title: '新任务 · 加一面旗', goods: ['stand', 'shade', 'box', 'flag'],
    brief: '再带上一面小旗，多占 1 格。',
  },
  frame: {
    title: '新任务 · 连体大灯', goods: ['frame', 'box'],
    brief: '灯座和灯罩连好啦！再带上零件盒。',
  },
};

export const DEVICES: Record<DeviceId, { name: string; short: string; rule: string }> = {
  boat: { name: '小船', short: '小船舱', rule: '每船最多 7 格 · 一次送齐 · 只有一艘船' },
  basket: { name: '吊篮', short: '吊篮', rule: '每篮最多 4 格 · 两篮同时出发' },
};

export const REASONS: Record<ReasonId, { label: string }> = {
  boat7: { label: '船最多装 7 格' },
  basket4: { label: '每篮最多装 4 格' },
  whole: { label: '每件货要完整放下' },
};
export const REASON_ORDER: readonly ReasonId[] = ['boat7', 'basket4', 'whole'];

export const HINTS: Record<HintDecision, { name: string; levels: [string, string, string] }> = {
  team: {
    name: '找队伍',
    levels: [
      '再读读今天的信。',
      '右边两间，灯一样吗？',
      '比一比右边两间小屋的灯和芽的灯号。',
    ],
  },
  lamp: {
    name: '试灯',
    levels: [
      '桌上有两个好零件，每次只能换一个。',
      '刚才换了谁？灯亮了吗？',
      '看看换上哪个零件，灯就会亮。',
    ],
  },
  firstDelivery: {
    name: '首次送货',
    levels: [
      '先数数空格。',
      '哪两件合起来是 4 格？',
      '把两个 2 格的物品放在一起数一数。',
    ],
  },
  flag: {
    name: '加送旗子',
    levels: [
      '数数这次多了什么。',
      '一船装得下吗？哪一篮还空 1 格？',
      '把小旗放到灯座旁边试试。',
    ],
  },
  frame: {
    name: '连体大灯',
    levels: [
      '找出最大的那件。',
      '空篮只装灯架，能走吗？',
      '把连体大灯挪到船边，接下来怎么装？',
    ],
  },
};
export const HINT_STEP_NAMES = ['看哪里', '比什么', '帮一步'] as const;

export interface ReplyAttempt {
  usedSignalGuide?: boolean;
  heardSignal?: boolean;
  house: HouseId;
  cards: EvidenceId[];
  ok: boolean;
  code: 'ok' | 'photo' | 'west' | 'signal' | 'incomplete';
  message: string;
}

export interface LampTestRecord {
  source?: 'test' | 'box';
  battery: 'old' | 'good';
  bulb: 'old' | 'good';
  lit: boolean;
}

export type TransportStatus = 'missing' | 'overload' | 'success' | 'need-reason';

export interface TransportResult {
  status: TransportStatus;
  ok: boolean;
  device: DeviceId;
  order: OrderId;
  totalSlots: number;
  overloadSlots: number;
  /** 超载发生在第几篮，从 0 开始；不适用为 -1 */
  basketIndex: number;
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
  deliveredPlan: PlanSnapshot | null;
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

// 听读和图解只表示用过阅读辅助。是否独立推理需要现场观察。
export const OBSERVATION_STEPS = ['team', 'lamp', 'firstDelivery', 'flag', 'frame', 'review'] as const;
export type ObservationStep = typeof OBSERVATION_STEPS[number];
export const ADULT_HELP = { none: '孩子自己做', read: '帮忙读了题', guide: '口头提醒过', answer: '帮说了答案', operate: '帮着点了屏幕' };
export type AdultHelp = keyof typeof ADULT_HELP;

function newStep() {
  return {
    ms: 0, chinese: 0, english: 0, pictures: 0, submissions: 0, changes: 0,
    firstHint: null as number | null, adult: [] as AdultHelp[],
  };
}
export type StepObservation = ReturnType<typeof newStep>;
function emptyObservation(): Record<ObservationStep, StepObservation> {
  return { team: newStep(), lamp: newStep(), firstDelivery: newStep(), flag: newStep(), frame: newStep(), review: newStep() };
}

export function observationStep(run: CampRun): ObservationStep {
  const t = run.transport;
  if (t.mainDelivered && (!t.commissionStarted || t.commissionDone)) return 'review';
  return currentHintDecision(run);
}

export function markAdultHelp(step: StepObservation, kind: AdultHelp): void {
  if (step.adult.includes(kind)) step.adult = step.adult.filter(k => k !== kind);
  else if (kind === 'none') step.adult = ['none'];
  else step.adult = step.adult.filter(k => k !== 'none').concat(kind);
}

function restoreObservations(raw: unknown) {
  const out = emptyObservation();
  if (!isRecord(raw)) return out;
  for (const key of OBSERVATION_STEPS) {
    const src = raw[key];
    if (!isRecord(src)) continue;
    const dest = out[key];
    for (const k of ['ms', 'chinese', 'english', 'pictures', 'submissions', 'changes'] as const) {
      if (Number.isSafeInteger(src[k]) && src[k] >= 0) dest[k] = src[k];
    }
    if (Number.isInteger(src.firstHint) && src.firstHint >= 0 && src.firstHint <= 3) dest.firstHint = src.firstHint;
    if (Array.isArray(src.adult)) {
      for (const help of Object.keys(ADULT_HELP) as AdultHelp[]) if (src.adult.includes(help)) markAdultHelp(dest, help);
    }
  }
  return out;
}

function countSubmission(run: CampRun, decision: HintDecision): void {
  const step = run.observations[decision];
  if (step.submissions === 0) step.firstHint = hintLevel(run, decision);
  step.submissions++;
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
  signalCount: SignalCount;
  usedSignalGuide: boolean;
  heardSignal: boolean;
  located: boolean;
  firstReply: ReplyAttempt | null;
  lastReply: ReplyAttempt | null;
  parts: Record<PartId, 'old' | 'good'>;
  lampTests: LampTestRecord[];
  testedReplacement: boolean;
  firstVerify: PartId | null;
  firstVerifyHint: number | null;
  boxPart: PartId | null;
  transport: CampTransport;
  extra: CampExtra;
  observations: ReturnType<typeof emptyObservation>;
  hints: Partial<Record<HintDecision, number>>;
  createdAt: number;
  updatedAt: number;
}

function emptyTransport(): CampTransport {
  return {
    order: 'main',
    device: 'boat',
    boat: [],
    baskets: [[], []],
    trialBoat: null,
    trialBasket: null,
    firstPlanMain: null,
    deliveredPlan: null,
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
    signalCount: 2, usedSignalGuide: false, heardSignal: false,
    located: false,
    firstReply: null,
    lastReply: null,
    parts: { battery: 'old', bulb: 'old' },
    lampTests: [],
    testedReplacement: false,
    firstVerify: null, firstVerifyHint: null,
    boxPart: null,
    transport: emptyTransport(),
    extra: emptyExtra(),
    observations: emptyObservation(),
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
  if (stage === 'repaired') return '数一数格子，把三件货送到湖心营地';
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
  return '点小屋，数一数灯闪了几下。';
}

export function inspectPlate(run: CampRun): string {
  run.found.plate = true;
  run.evidence.signal = true;
  return EVIDENCE.signal.text + ' ' + signalWord(run);
}

export function inspectCrank(run: CampRun): string {
  run.found.crankDemo = true;
  return '摇柄转一圈：空篮一起到对岸。';
}

// ---------- 任务一 · 定位回信 ----------

export function chooseHouse(run: CampRun, id: HouseId): void {
  run.replyHouse = id;
}

export function sendReply(run: CampRun): ReplyAttempt {
  const cards = CLUES.filter(id => run.evidence[id]);
  const house = run.replyHouse;
  if (!house || cards.length !== 2) {
    return {
      house: house || 'luhua', cards, ok: false, code: 'incomplete',
      message: !house ? '先选一座小屋。' : '先找到邮筒里的便条和灯号牌。',
    };
  }
  let code: ReplyAttempt['code'] = 'ok';
  let message = '';
  if (house === TARGET_HOUSE) {
    code = 'ok';
    message = '找到我啦！芦花屋的大灯不亮了，快看看维修单。';
  } else if (house === 'songguo') {
    code = 'west';
    message = '松果屋在白塔左边。右边还有哪两间？';
  } else {
    code = 'signal';
    message = '再数数风铃屋的灯，和芽的灯一样吗？';
  }
  if (run.located && run.lastReply?.ok) return run.lastReply;
  countSubmission(run, 'team');
  const attempt: ReplyAttempt = { house, cards, usedSignalGuide: run.usedSignalGuide, heardSignal: run.heardSignal, ok: code === 'ok', code, message };
  run.lastReply = attempt;
  if (!run.firstReply) run.firstReply = { ...attempt, cards: cards.slice() };
  if (attempt.ok) run.located = true;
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
  if (run.boxPart) return;
  run.parts = { battery: 'old', bulb: 'old' };
}

export function lampResult(fault: PartId, parts: CampRun['parts']): LampTestRecord {
  return { ...parts, lit: parts[fault] === 'good' };
}

export function lampCards(run: CampRun): LampTestRecord[] {
  const cards = [lampResult(run.fault, { battery: 'old', bulb: 'old' })];
  for (const record of run.lampTests) {
    if (!cards.some(c => c.battery === record.battery && c.bulb === record.bulb)) cards.push(record);
  }
  return cards;
}

function recordLamp(run: CampRun, source: 'test' | 'box') {
  const record = lampResult(run.fault, run.parts);
  record.source = source;
  const replacement = record.battery === 'good' || record.bulb === 'good';
  if (run.located && !run.boxPart) {
    run.lampTests.push(record);
    if (replacement) run.testedReplacement = true;
  }
  return { lit: record.lit, record, replacement };
}

export function testLamp(run: CampRun) {
  return recordLamp(run, 'test');
}

export function selectBoxPart(run: CampRun, part: PartId): { ok: boolean; code: 'ok' | 'need-location' | 'need-test' | 'wrong' | 'already'; message: string } {
  if (!run.located) return { ok: false, code: 'need-location', message: '等湖上的维修单。去观景台找找他们。' };
  if (run.boxPart) return { ok: true, code: 'already', message: '零件盒已经封好了，里面装着好' + PARTS[run.boxPart].name + '。' };
  if (!run.testedReplacement) return { ok: false, code: 'need-test', message: '先换一个好零件试试灯，再决定往箱子里装什么。' };
  countSubmission(run, 'lamp');
  if (!run.firstVerify) {
    run.firstVerify = part;
    run.firstVerifyHint = hintLevel(run, 'lamp');
  }
  installGood(run, part);
  if (!recordLamp(run, 'box').lit) {
    return { ok: false, code: 'wrong', message: '灯还是黑的。换另一个试试？' };
  }
  run.boxPart = part;
  return { ok: true, code: 'ok', message: '灯亮了！再带上灯座和灯罩。三件都要哦！' };
}

// ---------- 任务三 · 装载与运输 ----------

export function orderGoods(order: OrderId): readonly GoodsId[] {
  return ORDERS[order].goods;
}

export function slotsOf(ids: readonly GoodsId[]): number {
  let sum = 0;
  for (let i = 0; i < ids.length; i++) sum += GOODS[ids[i]].slots;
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
  if (placedGoods(run).length) run.observations[observationStep(run)].changes++;
  run.transport.device = device;
  // 设备切换时货物回到桌上，保留上一次试跑图用于比较
  run.transport.boat = [];
  run.transport.baskets = [[], []];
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
  if (!Number.isInteger(idx) || idx < 0 || idx >= t.baskets.length) return false;
  t.baskets[idx].push(good);
  return true;
}

export function recallGoods(run: CampRun, good: GoodsId): boolean {
  const t = run.transport;
  if (goodsPlace(run, good) !== 'table') run.observations[observationStep(run)].changes++;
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

function sumLabel(items: GoodsId[]): string {
  const sizes = items.map(id => GOODS[id].slots);
  return sizes.length > 1 ? sizes.join('＋') + '＝' + slotsOf(items) : String(slotsOf(items));
}

export function evaluateTransport(run: CampRun): TransportResult {
  const t = run.transport;
  const device = t.device;
  const order = t.order;
  const goods = orderGoods(order);
  const totalSlots = slotsOf(goods);
  const base: TransportResult = {
    status: 'missing', ok: false, device, order, totalSlots,
    overloadSlots: 0, basketIndex: -1, basketCount: 0,
    missing: [], formula: '', message: '',
  };
  const missing = missingGoods(run);
  if (missing.length > 0) {
    base.missing = missing;
    base.message = '桌上还剩' + GOODS[missing[0]].name + '。塔灯轮廓缺一块。';
    return base;
  }
  const loads = device === 'boat' ? [t.boat] : t.baskets;
  const limit = device === 'boat' ? CAMP_LIMITS.boatSlots : CAMP_LIMITS.basketSlots;
  const loaded = ([] as GoodsId[]).concat(...loads);
  if (loaded.length !== goods.length || !goods.every(g => loaded.includes(g)) ||
      (device === 'basket' && loads.length !== CAMP_LIMITS.basketLimit)) {
    return { ...base, message: '每件货只放一次，检查一下装法。' };
  }
  const formula = loads.map(sumLabel).join('，');
  const index = loads.findIndex(items => slotsOf(items) > limit);
  if (index >= 0) {
    const over = slotsOf(loads[index]) - limit;
    const name = device === 'boat' ? '小船' : '第' + (index + 1) + '篮';
    return { ...base, status: 'overload', overloadSlots: over, formula,
      basketIndex: device === 'boat' ? -1 : index,
      message: `${name}最多装 ${limit} 格，${sumLabel(loads[index])} 格，超了 ${over} 格。` };
  }
  return { ...base, status: 'success', ok: true, formula,
    basketCount: device === 'boat' ? 0 : loads.filter(items => items.length).length,
    message: device === 'boat' ? '小船装得下，顺利靠岸！' : '两篮一起出发，送到了！' };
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
  if (t.order === 'main' ? !t.mainDelivered : !t.commissionDone) {
    countSubmission(run, t.order === 'main' ? 'firstDelivery' : t.order);
  }
  if (t.order === 'main') {
    if (!t.firstPlanMain) t.firstPlanMain = snapshot(run, result);
  } else if (!t.firstPlanNew) {
    t.firstPlanNew = snapshot(run, result);
  }
}

function needReasonResult(run: CampRun): TransportResult {
  const t = run.transport;
  return {
    status: 'need-reason', ok: false, device: t.device, order: t.order, totalSlots: slotsOf(orderGoods(t.order)),
    overloadSlots: 0, basketIndex: -1, basketCount: 0, missing: [], formula: '',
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
      t.deliveredPlan = snapshot(run, result);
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
  t.baskets = [[], []];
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
  t.baskets = [[], []];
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
    if (t.mainRoute === 'boat') lines.push('第一船装了 7 格。');
    else lines.push('两篮同时出发，把三件货送到。');
  }
  if (t.commissionDone) {
    if (t.mainRoute === 'boat') lines.push('多一面旗后，你用两篮送到了。');
    else lines.push('换成连体大灯后，改坐小船送到了。');
  }
  return lines;
}

export function reasonReviewLine(run: CampRun): string {
  const t = run.transport;
  if (!t.firstReason || !t.commissionDone) return '';
  const picked = '「' + REASONS[t.firstReason].label + '」';
  if (t.mainRoute === 'boat') {
    return `你贴的是${picked}。小船最多装 7 格，多一面旗后共 8 格，船会超 1 格。`;
  }
  return `你贴的是${picked}。每篮最多装 4 格，连体大灯 5 格，放不进任何一个篮子。`;
}

export function commissionLetter(t: CampTransport): string {
  if (t.mainRoute === 'boat') return '路标旗挂上了！湖边多了一盏回家的路标。谢谢你。';
  return '连体大灯亮得很稳！湖边多了一盏回家的路标。谢谢你。';
}

// 回信背面的选玩只保存本局观察，不读写玩家的钱包或正式运单。
export const CAMP_GAME = { parcel: 4, budget: 6, boat: 7, fare: 3 };
export type ParcelTarget = 'boat' | 'left' | 'right';
export interface CampExtra {
  routes: ParcelTarget[];
  prompted: boolean;
  bothBeforePrompt: boolean;
  ticketsOpened: boolean;
  coins: [number, number];
  loads: [GoodsId[], GoodsId[]];
  flipped: boolean;
  ticketDone: boolean;
  attempts: number;
}

function emptyExtra(): CampExtra {
  return { routes: [], prompted: false, bothBeforePrompt: false, ticketsOpened: false,
    coins: [0, 0], loads: [[], []], flipped: false, ticketDone: false, attempts: 0 };
}

export function bothRoutes(extra: CampExtra): boolean {
  return extra.routes.includes('boat') && extra.routes.some(r => r !== 'boat');
}

export function sendParcel(run: CampRun, target: ParcelTarget): boolean {
  const e = run.extra;
  if (!run.transport.commissionDone || e.routes.includes(target)) return false;
  if (CAMP_GAME.parcel > (target === 'boat' ? CAMP_LIMITS.boatSlots : CAMP_LIMITS.basketSlots)) return false;
  e.routes.push(target);
  if (!e.prompted && bothRoutes(e)) e.bothBeforePrompt = true;
  return true;
}

export function openTickets(run: CampRun): boolean {
  if (!run.transport.commissionDone) return false;
  run.extra.ticketsOpened = true;
  return true;
}

export function remainingCoins(e: CampExtra): number {
  return CAMP_GAME.budget - e.coins[0] - e.coins[1];
}

export function payCoin(e: CampExtra, i: 0 | 1): boolean {
  if (!e.ticketsOpened || e.ticketDone || remainingCoins(e) <= 0 || e.coins[i] >= CAMP_GAME.fare) return false;
  e.coins[i]++;
  return true;
}

export function moveTicketGood(e: CampExtra, good: GoodsId, i: 0 | 1): boolean {
  if (!e.ticketsOpened || e.ticketDone || e.coins[i] !== CAMP_GAME.fare || !ORDERS.main.goods.includes(good)) return false;
  const recall = e.loads[i].includes(good);
  e.loads = [e.loads[0].filter(g => g !== good), e.loads[1].filter(g => g !== good)];
  if (!recall) e.loads[i].push(good);
  return true;
}

function ticketProblem(e: CampExtra): string {
  if (!e.coins.every(n => n === CAMP_GAME.fare)) return '两只吊篮都要有票。';
  const all = e.loads[0].concat(e.loads[1]);
  if (all.length !== ORDERS.main.goods.length || !ORDERS.main.goods.every(g => all.includes(g))) return '三件货都要带，每件只装一次。';
  const over = e.loads.find(b => slotsOf(b) > CAMP_LIMITS.basketSlots);
  return over ? sumLabel(over) + ' 格，超过一篮的容量。挪一件试试。' : '';
}

export function departTickets(e: CampExtra): string {
  if (!e.ticketsOpened || e.ticketDone) return '';
  e.attempts++;
  const problem = ticketProblem(e);
  if (!problem) e.ticketDone = true;
  return problem;
}

function restoreExtra(run: CampRun, raw: unknown): void {
  if (!run.transport.commissionDone || !isRecord(raw)) return;
  const e = run.extra;
  if (Array.isArray(raw.routes)) {
    for (const r of raw.routes) if (r === 'boat' || r === 'left' || r === 'right') sendParcel(run, r);
  }
  e.prompted = raw.prompted === true;
  e.bothBeforePrompt = bothRoutes(e) && raw.bothBeforePrompt === true;
  if (raw.ticketsOpened !== true) return;
  openTickets(run);
  for (const i of [0, 1] as const) {
    const n = raw.coins?.[i];
    if (Number.isInteger(n) && n >= 0 && n <= CAMP_GAME.fare && n <= remainingCoins(e)) e.coins[i] = n;
    for (const good of validGoods(raw.loads?.[i])) {
      if (!e.loads[0].includes(good)) moveTicketGood(e, good, i);
    }
  }
  e.flipped = raw.flipped === true && e.coins.every(n => n === CAMP_GAME.fare);
  e.attempts = Number.isSafeInteger(raw.attempts) && raw.attempts >= 0 ? raw.attempts : 0;
  e.ticketDone = raw.ticketDone === true && !ticketProblem(e);
}

export function campLetter(t: CampTransport): string {
  const text = t.commissionDone ? commissionLetter(t) : '塔灯亮了！谢谢你，湖心营地从雾里露出来了。';
  return text + (t.mainRoute === 'basket' ? ' 送你一只小风铃，叮铃铃！' : '');
}

// ---------- 存档：按当前本机玩家保存，损坏时退回可验证节点 ----------

export const CAMP_SAVE_PREFIX = 'wordarena.forestcamp.v2';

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
  if (v.status !== 'missing' && v.status !== 'overload' && v.status !== 'success') return null;
  if (v.device !== 'boat' && v.device !== 'basket') return null;
  if (v.order !== 'main' && v.order !== 'flag' && v.order !== 'frame') return null;
  return {
    status: v.status,
    ok: v.ok === true,
    device: v.device,
    order: v.order,
    totalSlots: typeof v.totalSlots === 'number' ? v.totalSlots : 0,
    overloadSlots: typeof v.overloadSlots === 'number' ? v.overloadSlots : 0,
    basketIndex: typeof v.basketIndex === 'number' ? v.basketIndex : -1,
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
    for (let i = 0; i < Math.min(CAMP_LIMITS.basketLimit, v.baskets.length); i++) {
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
  if (!isRecord(data) || (data.version !== CAMP_VERSION && data.version !== 1)) return null;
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

  run.signalCount = data.signalCount === 3 ? 3 : 2;
  run.usedSignalGuide = data.usedSignalGuide === true;
  run.heardSignal = data.heardSignal === true;
  if (data.replyHouse === 'songguo' || data.replyHouse === 'fengling' || data.replyHouse === 'luhua') run.replyHouse = data.replyHouse;

  const restoreAttempt = (v: unknown): ReplyAttempt | null => {
    if (!isRecord(v)) return null;
    if (v.house !== 'songguo' && v.house !== 'fengling' && v.house !== 'luhua') return null;
    const cards = Array.isArray(v.cards) ? v.cards.filter((c: unknown): c is EvidenceId => c === 'note' || c === 'signal' || c === 'photo') : [];
    const code = v.code === 'ok' || v.code === 'photo' || v.code === 'west' || v.code === 'signal' || v.code === 'incomplete' ? v.code : 'incomplete';
    return { house: v.house, cards,
      usedSignalGuide: typeof v.usedSignalGuide === 'boolean' ? v.usedSignalGuide : undefined,
      heardSignal: typeof v.heardSignal === 'boolean' ? v.heardSignal : undefined,
      ok: v.ok === true && code === 'ok', code, message: typeof v.message === 'string' ? v.message : '' };
  };
  run.firstReply = restoreAttempt(data.firstReply);
  run.lastReply = data.signalCount ? restoreAttempt(data.lastReply) : null;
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
      if (rec.battery === 'good' && rec.bulb === 'good') { repaired.changed = true; return; }
      const record = lampResult(fault, {
        battery: rec.battery === 'good' ? 'good' : 'old',
        bulb: rec.bulb === 'good' ? 'good' : 'old',
      });
      if (rec.source === 'test' || rec.source === 'box') record.source = rec.source;
      run.lampTests.push(record);
    });
  }
  if (!run.located) {
    if (data.boxPart || run.lampTests.length) repaired.changed = true;
    run.lampTests = [];
    resetParts(run);
  }
  run.testedReplacement = run.lampTests.some(t => t.source !== 'box' && (t.battery === 'good' || t.bulb === 'good'));
  if (run.testedReplacement && (data.firstVerify === 'battery' || data.firstVerify === 'bulb')) {
    run.firstVerify = data.firstVerify;
    const level = data.firstVerifyHint;
    if (typeof level === 'number' && Number.isInteger(level) && level >= 0 && level <= 3) run.firstVerifyHint = level;
  }
  if (data.boxPart === fault && run.testedReplacement) {
    // 早期存档成功装盒时没有复测记录，恢复实物组合，不补写玩家操作。
    installGood(run, fault);
    run.boxPart = fault;
  } else if (data.boxPart) repaired.changed = true;
  if (run.location === 'island' && !run.located) {
    run.location = null;
    repaired.changed = true;
  }

  const src = isRecord(data.transport) ? data.transport : {};
  const t = run.transport;
  if (!run.boxPart) {
    // 没修好之前不存在货单与运输进度
    if (validGoods(src.boat).length || (Array.isArray(src.baskets) && src.baskets.some((b: unknown) => validGoods(b).length)) || src.mainDelivered || src.commissionStarted || src.commissionDone) repaired.changed = true;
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
    const rawBasketsClean = Array.isArray(src.baskets) && src.baskets.length >= 1 && src.baskets.length <= CAMP_LIMITS.basketLimit && src.baskets.every((b: unknown) => cleanList(b));
    const inputBoat = validGoods(src.boat).filter((g) => need.indexOf(g) >= 0);
    const inputBasketsRaw = Array.isArray(src.baskets) ? src.baskets : [[], []];
    const inputBaskets: GoodsId[][] = [];
    for (let i = 0; i < Math.min(CAMP_LIMITS.basketLimit, Math.max(1, inputBasketsRaw.length)); i++) {
      inputBaskets.push(validGoods(inputBasketsRaw[i]).filter((g) => need.indexOf(g) >= 0));
    }
    const seen: GoodsId[] = [];
    t.boat = [];
    t.baskets = [[], []];
    // 去重：同一件货只保留第一次出现的位置
    if (device === 'boat') {
      inputBoat.forEach((g) => { if (seen.indexOf(g) < 0) { seen.push(g); t.boat.push(g); } });
      if (!rawBoatClean) repaired.changed = true;
      if (inputBaskets.some((b) => b.length)) repaired.changed = true;
    } else {
      inputBaskets.forEach((b, bi) => b.forEach((g) => { if (seen.indexOf(g) < 0) { seen.push(g); t.baskets[bi].push(g); } }));
      if (!rawBasketsClean) repaired.changed = true;
      if (Array.isArray(src.boat) && src.boat.length > 0) repaired.changed = true;
      if (!t.baskets.length) t.baskets = [[], []];
    }
    t.trialBoat = restoreResult(src.trialBoat);
    t.trialBasket = restoreResult(src.trialBasket);
    t.firstPlanMain = restoreSnapshot(src.firstPlanMain, repaired);
    t.firstPlanNew = restoreSnapshot(src.firstPlanNew, repaired);
    t.firstChanged = Array.isArray(src.firstChanged) ? validGoods(src.firstChanged) : null;
    t.changed = validGoods(src.changed);
    t.reason = src.reason === 'boat7' || src.reason === 'basket4' || src.reason === 'whole' ? src.reason : null;
    t.firstReason = src.firstReason === 'boat7' || src.firstReason === 'basket4' || src.firstReason === 'whole' ? src.firstReason : null;
    t.mainRoute = src.mainRoute === 'boat' || src.mainRoute === 'basket' ? src.mainRoute : null;
    t.mainDelivered = src.mainDelivered === true && !!t.mainRoute;
    const delivered = restoreSnapshot(src.deliveredPlan, repaired);
    if (t.mainDelivered && delivered?.order === 'main' && delivered.device === t.mainRoute && delivered.result.ok) {
      t.deliveredPlan = delivered;
    }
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
          t.baskets = [[], []];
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

  // 旧运单的时间、重量与试跑快照无法直接比较，保留故事节点与路线。
  if (data.version === 1) {
    const { mainRoute, mainDelivered, commissionStarted, commissionDone, order, device } = run.transport;
    run.transport = { ...emptyTransport(), mainRoute, mainDelivered,
      commissionStarted, commissionDone, order, device };
  }
  restoreExtra(run, data.extra);
  run.observations = restoreObservations(data.observations);
  if (isRecord(data.hints)) {
    (Object.keys(HINTS) as HintDecision[]).forEach((k) => {
      const v = data.hints[k];
      if (v === 1 || v === 2 || v === 3) run.hints[k] = v;
    });
  }
  run.updatedAt = typeof data.updatedAt === 'number' ? data.updatedAt : Date.now();
  return {
    run,
    repaired: repaired.changed || data.version === 1,
    message: data.version === 1 ? '现在数格装货啦！故事进度已保留，请重新摆放货物。' : repaired.changed ? '存档里有对不上的进度，已回到最近能确认的一步。' : '',
  };
}

export function loadCampRun(player = campPlayerKey()): { run: CampRun; repaired: boolean; message: string } | null {
  return parseCampRun(readKey(campSaveKey(player)) ?? readKey('wordarena.forestcamp.v1.' + player));
}

function campHistoryKey(player: string): string {
  return 'wordarena.forestcamp.history.v1.' + player;
}

export function previousCampRuns(player = campPlayerKey()): CampRun[] {
  try {
    const rows = JSON.parse(readKey(campHistoryKey(player)) || '[]');
    const runs: CampRun[] = [];
    if (Array.isArray(rows)) for (const row of rows.slice(0, 3)) {
      const loaded = parseCampRun(JSON.stringify(row));
      if (loaded) runs.push(loaded.run);
    }
    return runs;
  } catch { return []; }
}

/** 重新开始：保留既有营地回信纪念；通关后换另一种故障，另开一次尝试。 */
export function restartCampRun(player = campPlayerKey()): CampRun {
  const prev = loadCampRun(player);
  const old = prev?.run;
  const fault: PartId = old && campStage(old) === 'commission-done'
    ? (old.fault === 'battery' ? 'bulb' : 'battery')
    : (old?.fault || 'battery');
  const run = createCampRun({ fault, now: Math.max(Date.now(), (old?.createdAt || 0) + 1) });
  if (old) {
    run.signalCount = old.signalCount === 2 ? 3 : 2;
    // 只归档最近三次，不嵌套历史，也不影响营地回信。
    const history = previousCampRuns(player);
    writeKey(campHistoryKey(player), JSON.stringify([old, ...history.slice(0, 2)]));
  }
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

export const CAMP_KEEPSAKE_PREFIX = 'wordarena.forestcamp.keepsake.v2';

export function campKeepsakeKey(player = campPlayerKey()): string {
  return CAMP_KEEPSAKE_PREFIX + '.' + player;
}

function validKeepsake(v: unknown): CampKeepsake | null {
  if (!isRecord(v) || (v.version !== CAMP_VERSION && v.version !== 1)) return null;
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
    const raw = JSON.parse(readKey(campKeepsakeKey(player)) ?? readKey('wordarena.forestcamp.keepsake.v1.' + player) ?? '[]');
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
    letter: campLetter(run.transport),
    finishedAt: run.updatedAt || Date.now(),
  };
  const list = loadCampKeepsakes(player).filter((k) => k.runId !== item.runId);
  list.unshift(item);
  return writeKey(campKeepsakeKey(player), JSON.stringify(list.slice(0, 12)));
}