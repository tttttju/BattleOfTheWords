// =====================================================================
// 星火学院 · 公共类型契约（主控维护，其他人只读，改动先报告主控）
// =====================================================================

export type PlayerId = 'p1' | 'p2';
export const PLAYERS: PlayerId[] = ['p1', 'p2'];
export const other = (p: PlayerId): PlayerId => (p === 'p1' ? 'p2' : 'p1');

/** 玩法：duel 双人对战（默认）；coop 双人合作「联手击败恶魔」 */
export type PlayMode = 'duel' | 'coop';

/** 一个词条。en 可以是词组（hardly ever），zh 可以带分号（常常；时常）。 */
export interface WordEntry {
  en: string;
  zh: string;
  /** 来源词表 id（复习局用来补干扰项；普通词条可缺省） */
  src?: string;
}

export type Grade = '小学' | '初中' | '高中' | '拓展' | '其他';

export interface WordList {
  id: string; // 内置词表以 builtin- 开头
  name: string; // 例：「频率副词」
  grade: Grade;
  unit: string; // 例：「八上 Unit 2」，可为空串
  words: WordEntry[];
  builtin: boolean; // 内置词表只读，可「复制一份」再改
  createdAt: number;
  updatedAt: number;
  /** 可选词表分组，供选词页区分年级教材 / 主题基础 / 高阶拓展。 */
  listGroup?: 'grade' | 'theme' | 'advanced';
}

/** en2zh：看英文选中文；zh2en：看中文选英文；mixed：每题随机二选一；listen：听英文选中文；pic2en：看图选英文 */
export type QuestionMode = 'en2zh' | 'zh2en' | 'mixed' | 'listen' | 'pic2en';

export interface BattleConfig {
  // 本局快照，经典局不设置。
  heroes?: Record<PlayerId, CharacterId>;
  dragon?: 'short' | 'long';
  dragonHarmony?: boolean;
  forest?: number;
  solo?: boolean;
  /** 星火奇遇轻肉鸽战斗修饰（缺省时所有经典与合作玩法 100% 保持原样）。 */
  sparkRun?: import('./modes/spark-run').SparkRunBattleMods;
  maxHp: number; // 默认 5000（短 3000 / 标准 5000 / 长 10000）；中等水平标准局约 22 题打完
  timePerQuestion: number; // 秒，默认 10；0 = 不限时
  timePerQuestionByPlayer?: Partial<Record<PlayerId, number>>; // 可选：亲子/让子模式下的双人独立限时（秒，0 = 不限时）
  damageLadder: number[]; // 连对第 1 / 2 / 3+ 题的伤害，默认 [100, 150, 220]
  wrongHeal: number; // 答错或超时：给对手回血，默认 100，不超过满血
  superCharge: number; // 攒满大招需要答对几题，默认 5（答错不清空充能）
  /** 经典规则：能量满后自动放大招（默认开启）。进阶规则三选一仍手动，设为 false 也可保留手动释放。 */
  autoSuper?: boolean;
  superDamage: number; // 大招伤害，默认 300，无视护盾
  shields: number; // 开局护盾数，默认 1：挡下一次会致死的普通攻击，保留 1 HP
  feedbackMs: number; // 作答后到下一题的间隔，默认 650
  mode: QuestionMode;
  /** 受击攒气：每受到几次攻击给受击方 +1 珠。缺省或 0 表示关闭（老存档与旧测试保持原行为）。 */
  victimChargeEvery?: number;
  /** 红血阈值：自身血量 ≤ maxHp × 该比例时，大招改用 redSuperDamage。缺省表示关闭。 */
  redHpRatio?: number;
  /** 红血超必杀伤害，默认 400（仅对战）。 */
  redSuperDamage?: number;
  /** 强化普攻倍率；≤1 表示关闭强化（进阶规则开关关闭时用它关掉）。 */
  boostMultiplier?: number;
  /** 强化持续几次答对，默认 3。 */
  boostQuestions?: number;
  /** 决胜时刻：对局净用时达到该秒数后伤害翻倍、答错不再回血，每局一次。缺省或 0 表示关闭。 */
  suddenDeathSec?: number;
  /** 决胜时刻的伤害倍率，默认 2；≤1 视为关闭。 */
  suddenMultiplier?: number;
  /** 合作局恶魔反击伤害；缺省 250，0 表示恶魔不还手。 */
  demonDamage?: number;
  /** 合作局恶魔狂暴倍率；缺省 1.5。 */
  demonEnrageMultiplier?: number;
}

export const DEFAULT_CONFIG: BattleConfig = {
  maxHp: 5000,
  timePerQuestion: 10,
  damageLadder: [100, 150, 220],
  wrongHeal: 100,
  superCharge: 5,
  autoSuper: true,
  superDamage: 300,
  shields: 1,
  feedbackMs: 650,
  mode: 'en2zh',
  victimChargeEvery: 2,
  redHpRatio: 0.25,
  redSuperDamage: 400,
  boostMultiplier: 1.5,
  boostQuestions: 3,
  suddenDeathSec: 120,
  suddenMultiplier: 2,
  demonDamage: 250,
  demonEnrageMultiplier: 1.5,
};

/**
 * 双人对战的三档对局长度：血量、开局页标签和对应的决胜时刻（秒）。
 * 决胜时刻按档位错开，保证水平低的两人也能在一局内收尾。
 */
export const HP_PRESETS = [
  { hp: 3000, name: '短局', minutes: 1, suddenDeathSec: 60 },
  { hp: 5000, name: '标准', minutes: 2, suddenDeathSec: 120 },
  { hp: 10000, name: '长局', minutes: 4, suddenDeathSec: 240 },
] as const;

/** 合作局与巨龙固定血量：恶魔反击与巨龙伤害都按这个血量设计。 */
export const COOP_MAX_HP = 2000;

/** 出题选择器：由界面按玩家的掌握度档案生成，引擎只读。 */
export interface ItemSelector {
  predict(key: string): number | undefined; // 预计答对概率，无记录返回 undefined
  isDue(key: string): boolean; // 是否已到期
  target?: number; // 出题目标，缺省表示不按水平挑题
}

export interface Question {
  id: number; // 本局内自增
  mode: 'en2zh' | 'zh2en' | 'pic2en'; // 实际题型（mixed 时已经落定）
  prompt: string; // 题面（en2zh 时是英文）
  options: string[]; // 恰好 4 个，互不相同
  answerIndex: number; // 0..3
  word: WordEntry;
}

export const CHOICE_DIFFICULTY_LABELS = { basic: '基础', intermediate: '进阶', challenge: '挑战' } as const;
export type ChoiceDifficulty = keyof typeof CHOICE_DIFFICULTY_LABELS;

export const CHOICE_SUBJECTS = ['math', 'chinese', 'science'] as const;
export type ChoiceSubject = typeof CHOICE_SUBJECTS[number];
export type Subject = 'english' | ChoiceSubject;
export const SUBJECT_LABELS: Record<Subject, string> = { english: '英语', math: '数学', chinese: '语文', science: '科学' };

/** 认识钟表：一个钟面的结构化数据（不含任何 markup 字符串）。 */
export interface ClockSpec {
  readonly hour: number; // 1..12
  readonly minute: number; // 0..59
  readonly second?: number; // 0..59，Q08 三上「时分秒」完整钟面秒针
  readonly caption?: string; // 双钟面时的「出发」「到达」
  readonly minuteTicks?: boolean; // 是否画 60 小格
  readonly snapHour?: boolean; // T06 假时针干扰项：时针停在整点刻度不随分钟偏移
}

/** 认识钟表题的附加数据：子技能、钟面、三个干扰项的错因码。 */
export interface ClockMeta {
  readonly skill: string;
  readonly faces: readonly ClockSpec[];
  readonly kinds: readonly [string, string, string];
  readonly optionFaces?: Readonly<Record<string, ClockSpec>>; // 二批：选项文本→钟面
}

/** Q08 数学纯内联 SVG 可视化协议（纯数据描述，不含任何 HTML/SVG markup 字符串）。 */
export interface NumberLineJumpSpec {
  readonly from: number;
  readonly to: number;
  readonly label?: string;
}

export interface NumberLineVisualSpec {
  readonly kind: 'number-line';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly marks?: readonly number[];
  readonly hiddenValue?: number;
  readonly markerAt?: number;
  readonly jumps?: readonly NumberLineJumpSpec[];
  readonly caption?: string;
}

export interface FractionGridVisualSpec {
  readonly kind: 'fraction-grid';
  readonly shape: 'circle' | 'bar' | 'grid' | 'cubes';
  readonly total: number;
  readonly shaded: number;
  readonly rows?: number;
  readonly cols?: number;
  /** 网格图形高亮单元格坐标（[row, col]，0-indexed），用于周长/面积数格题。 */
  readonly cells?: readonly (readonly [number, number])[];
  /** 立体方格每格叠高矩阵（用于数小正方体体积）。 */
  readonly heights?: readonly (readonly number[])[];
  readonly highlightPerimeter?: boolean;
  readonly caption?: string;
}

export interface BarChartItemSpec {
  readonly label: string;
  readonly value: number;
}

export interface BarChartVisualSpec {
  readonly kind: 'bar-chart';
  readonly title?: string;
  readonly unit?: string;
  readonly max: number;
  readonly step?: number;
  readonly bars: readonly BarChartItemSpec[];
}

export interface MoneyItemSpec {
  readonly label: string;
  /** 价格（单位：角，避免浮点误差；例如 35 角 = 3.5 元）。 */
  readonly jiao: number;
  readonly count?: number;
}

export interface MoneyPriceVisualSpec {
  readonly kind: 'money-price';
  readonly items: readonly MoneyItemSpec[];
  /** 付款金额（单位：角，用于找零题）。 */
  readonly paidJiao?: number;
  readonly caption?: string;
}

export type ChoiceVisualSpec =
  | NumberLineVisualSpec
  | FractionGridVisualSpec
  | BarChartVisualSpec
  | MoneyPriceVisualSpec;

export interface ChoiceEntry {
  readonly id: string;
  readonly difficulty: ChoiceDifficulty;
  readonly prompt: string;
  readonly answer: string;
  readonly distractors: readonly [string, string, string];
  readonly explanation?: string;
  /** 认识钟表题专用；自建题包不允许携带此字段。 */
  readonly clock?: ClockMeta;
  /** Q08 数学可视化图形数据；自建题包不允许携带此字段。 */
  readonly visual?: ChoiceVisualSpec;
  /** 可选细粒度技能标签（供审计与学习报告聚合）。 */
  readonly skillId?: string;
}

export interface ChoicePack {
  readonly id: string;
  readonly subject: ChoiceSubject;
  readonly name: string;
  readonly grade: Grade;
  readonly questions: readonly ChoiceEntry[];
  readonly builtin?: boolean; // 内置题包只读；自建题包为 false
  readonly unit?: string;
  /** 可选适用学段说明（如「一～二年级」），供审计与选包提示。 */
  readonly gradeRange?: string;
  /** 可选显式技能 ID（如 `math.borrow-sub`、`sci.state-change`）。 */
  readonly skillId?: string;
  /** 可选分组：grade 年级教材 / special 专题强化 / stage 学段合集。 */
  readonly packGroup?: 'grade' | 'special' | 'stage';
  readonly createdAt?: number;
  readonly updatedAt?: number;
}

export interface ChoiceQuestion extends Pick<Question, 'id' | 'prompt' | 'options' | 'answerIndex'> {
  mode: 'choice';
  entry: ChoiceEntry;
}

export type BattleQuestion = Question | ChoiceQuestion;

export type PlayerPhase = 'listening' | 'answering' | 'feedback';

export interface PlayerState<Q extends BattleQuestion = BattleQuestion> {
  id: PlayerId;
  hp: number;
  maxHp: number;
  combo: number; // 当前连对数，答错/超时归零
  maxCombo: number;
  charge: number; // 大招充能 0..superCharge
  superReady: boolean; // charge 已满：经典规则等待自动释放，进阶规则等待玩家选择
  talent?: import('./battle/heroes').Talent;
  hitsTaken: number; // 本局累计受击次数，用于受击攒气
  redSuperUsed: boolean; // 红血超必杀本局是否已用过（每局一次）
  boostLeft: number; // 强化剩余次数，0 表示未强化
  shields: number;
  correct: number;
  wrong: number; // 不含超时
  timeouts: number;
  damageDealt: number;
  phase: PlayerPhase;
  question: Q | null;
  questionStartedAt: number; // ms（调用方传入的 now 时间轴）
  feedbackUntil: number; // ms
  missedWords: WordEntry[]; // 答错或超时的词，按 en 去重，保持首次出现顺序
  missedChoices?: ChoiceEntry[]; // 本局同一题包内按题目 ID 去重
}

export type BattleStatus = 'ready' | 'fighting' | 'paused' | 'ko';

export interface BattleState<Q extends BattleQuestion = BattleQuestion> {
  status: BattleStatus;
  startedAt: number;
  endedAt: number | null;
  winner: PlayerId | null;
  players: Record<PlayerId, PlayerState<Q>>;
  config: BattleConfig;
}

/** 连击档位：1=第一下，2=二连，3=三连及以上 */
export type HitTier = 1 | 2 | 3;

/**
 * 引擎每次调用返回的事件序列，UI 按顺序播放动画/音效。
 * 典型顺序：
 *  答对：correct → attack（→ guard）→ charge →（ko）
 *  答错：wrong → heal（对手满血时没有 heal）
 *  超时：timeout → heal
 *  大招：super →（ko）
 *  下一题：question
 */
export type BattleEvent =
  | { type: 'talent'; player: PlayerId; label: string }
  | { type: 'start' }
  | { type: 'question'; player: PlayerId; question: BattleQuestion }
  | { type: 'correct'; player: PlayerId; chosen: number; combo: number; tier: HitTier }
  | { type: 'wrong'; player: PlayerId; chosen: number; answerIndex: number }
  | { type: 'timeout'; player: PlayerId; answerIndex: number }
  | { type: 'attack'; from: PlayerId; to: PlayerId; damage: number; tier: HitTier; hpAfter: number }
  | { type: 'guard'; player: PlayerId; from: PlayerId; hpAfter: number; shieldsLeft: number }
  | { type: 'heal'; player: PlayerId; amount: number; hpAfter: number }
  | { type: 'charge'; player: PlayerId; charge: number; ready: boolean }
  | { type: 'boost'; player: PlayerId; questionsLeft: number; multiplier: number }
  | { type: 'sudden'; seconds: number; multiplier: number }
  | { type: 'super'; from: PlayerId; to: PlayerId; damage: number; hpAfter: number; enhanced?: boolean }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'ko'; winner: PlayerId; loser: PlayerId };

export interface PlayerSummary {
  correct: number;
  wrong: number;
  timeouts: number;
  answered: number; // correct + wrong + timeouts
  accuracy: number; // 0..1，answered 为 0 时为 0
  maxCombo: number;
  damageDealt: number;
  hpLeft: number;
  missedWords: WordEntry[];
  missedChoices?: ChoiceEntry[];
}

export interface BattleSummary {
  winner: PlayerId | null;
  durationMs: number; // 不含暂停时长
  players: Record<PlayerId, PlayerSummary>;
}

/** 掌握度档案里的单局摘要，用于验收指标。 */
export interface SessionLog {
  at: number;
  names: [string, string];
  fair: boolean;
  weak: PlayerId | null;
  winner: PlayerId | null;
  answered: [number, number];
  dueAsked: [number, number];
  dueRight: [number, number];
}

// ---------------------------------------------------------------------
// 双人合作（联手击败恶魔）结果
// ---------------------------------------------------------------------

/** 团队结果：cleared 达到目标命中；defeated 双方都被恶魔打倒 */
export type CoopOutcome = 'cleared' | 'defeated';

export interface CoopPlayerSummary {
  correct: number;
  wrong: number;
  timeouts: number;
  answered: number; // 已答题数（题量不封顶）
  hpLeft: number;
  maxHp: number;
  down: boolean; // 是否被恶魔打倒
  accuracy: number; // 0..1，answered 为 0 时为 0
  maxCombo: number;
  energyLeft: number; // 多余能量保留到本局结束
  missedWords: WordEntry[];
  missedChoices?: ChoiceEntry[];
}

export interface CoopSummary {
  dragon?: { assists: number; left: number; stage: number };
  outcome: CoopOutcome;
  targetHits: number; // 本局目标命中数（开局快照）
  hitsLanded: number; // 实际命中数，0..targetHits
  comboStrikes: number; // 合击次数
  smashStrikes: number; // 主动重击次数
  ambushes: number; // 恶魔主动偷袭次数
  durationMs: number; // 不含暂停时长
  players: Record<PlayerId, CoopPlayerSummary>;
}

export interface IBattleEngine<Q extends BattleQuestion = BattleQuestion> {
  readonly state: BattleState<Q>;
  /** 开局：两人各发一题。返回 [start, question(p1), question(p2)] */
  start(now: number): BattleEvent[];
  /** 玩家作答。不在 answering 阶段、已暂停或已结束时返回 []。 */
  answer(player: PlayerId, optionIndex: number, now: number): BattleEvent[];
  /** 首播完成时开放该题作答，忽略过期或重复回调。 */
  openQuestion(player: PlayerId, id: number, now: number): boolean;
  /** 释放大招。superReady 为 false、已暂停或已结束时返回 []。红血时伤害更高（每局一次）。 */
  releaseSuper(player: PlayerId, now: number): BattleEvent[];
  /** 进阶规则：消耗全部珠子，接下来数次答对普攻增强。未开启强化、superReady 为 false 时返回 []。 */
  releaseGuard(player: PlayerId, now: number): BattleEvent[];
  releaseBoost(player: PlayerId, now: number): BattleEvent[];
  /** 每帧调用：处理超时、feedback 结束后发下一题。 */
  update(now: number): BattleEvent[];
  /** 暂停/继续：暂停期间计时冻结，继续时把各计时点顺延暂停时长。 */
  pause(now: number): BattleEvent[];
  resume(now: number): BattleEvent[];
  summary(): BattleSummary;
}

// ---------------------------------------------------------------------
// 界面之间传的参数
// ---------------------------------------------------------------------

export type BuiltinCharacterId =
  | 'blaze' | 'frost' | 'volt' | 'titan'
  | 'sprout' | 'nova' | 'tide' | 'breeze'
  | 'dune' | 'ink' | 'chime' | 'luna'
  | 'wukong' | 'bajie' | 'wujing' | 'bailong'
  | 'tieshan' | 'bullking' | 'erlang' | 'nezha' | 'jingwei' | 'kui' | 'luwu' | 'bifang' | 'dijiang' | 'bo' | 'huan' | 'luoyu' | import('./progression/guardians').GuardianId;

export type CustomCharacterId = 'pet-p1' | 'pet-p2';
export type CharacterId = BuiltinCharacterId | CustomCharacterId;

export type AiDifficulty = 'easy' | 'normal' | 'hard';

/** 结算页每位玩家的本局进度：新学答对、问到的到期题。 */
export interface PlayerProgress {
  fresh: number;
  review: number;
  answered: number;
}

export type BattleProgress = Record<PlayerId, PlayerProgress>;

export interface BattleParams {
  trial?: { started: number; step: number };
  defender?: { side: PlayerId; wins: number };
  listId: string;
  listName: string;
  words: WordEntry[];
  /** 复习局专用：只用于生成选项，不会被提问。 */
  optionWords?: WordEntry[];
  choicePack?: ChoicePack | (Omit<ChoicePack, 'subject'> & { readonly subject: Subject });
  choiceDifficulty?: ChoiceDifficulty;
  config: BattleConfig;
  chars: Record<PlayerId, CharacterId>;
  names: Record<PlayerId, string>; // 玩家名字，空串时界面显示「P1」「P2」
  ai?: AiDifficulty | null; // 非空时 P2 由 AI 陪练控制
  playMode?: PlayMode; // 缺省按 duel 处理
  coopTargetHits?: number; // 合作局目标命中数（本局快照）；普通对战忽略
  selectors?: Partial<Record<PlayerId, ItemSelector>>; // 引擎只读的掌握度选择器
  fairPlay?: boolean; // 本局是否启用公平出题
  weak?: PlayerId | null; // 公平局开局时较弱的一方
  progress?: BattleProgress; // 本局结算用的学习进度
  review?: boolean; // 今日复习局：结束后标记复习完成
  quick?: boolean; // 首页一键快速开局
  /** 启动入口标识（用于匿名日志归因，如 today-plan / solo / duo / setup / rematch / next-pack）。 */
  launchSrc?: string;
  /** 星火奇遇对局标记：结束后回到星火奇遇地图结算。 */
  sparkRun?: { runId: number; stage: 1 | 2 | 3; nodeKind: 'guard' | 'camp' | 'chest' | 'boss'; bossIndex: number };
}

export interface DuelResultParams {
  battle: BattleParams;
  summary: BattleSummary;
  unlocks?: import('./progression/unlocks').UnlockSettlement;
}

export interface CoopResultParams {
  battle: BattleParams;
  coop: CoopSummary;
  unlocks?: import('./progression/unlocks').UnlockSettlement;
}

export type ResultParams = DuelResultParams | CoopResultParams;

export type ThemeId = 'night' | 'academy' | 'sunset' | 'aurora' | 'abyss' | 'scroll' | 'cosmos';

/** 画面风格：2d 只用精灵图，3d 优先三维舞台，auto 按设备能力自动选。 */
export type RenderMode = '2d' | '3d' | 'auto';

export interface Settings {
  subject?: Subject;
  choiceDifficulties?: Partial<Record<ChoiceSubject, ChoiceDifficulty>>;
  choicePackIds?: Partial<Record<ChoiceSubject, string>>;
  playMode?: PlayMode;
  dragonMode?: 'short' | 'long';
  coopTargetHits: number; // 恶魔快玩 1～99 击，默认 9
  fairPlay: boolean; // 公平出题开关，默认开
  advancedRules: boolean; // 进阶规则：英雄被动与满气三选一，默认关
  theme?: ThemeId;
  soundStyle?: 'arcade' | 'playful' | 'quiet';
  lowFx?: boolean; // 低特效省电模式，适合老平板和电视投屏
  renderMode: RenderMode; // 画面风格：2d / 3d / auto，默认 auto
  ai?: AiDifficulty | null;
  config: BattleConfig;
  lastListId: string | null;
  selectedListIds?: string[]; // 多选模式按勾选顺序保存
  chars: Record<PlayerId, CharacterId>;
  names: Record<PlayerId, string>;
  muted: boolean;
  bgm: boolean; // 背景音乐开关
  nightQuiet?: boolean; // 夜间轻音模式：压低 BGM 与音效，保留清晰朗读
  bgmTracks?: import('../audio/types').BgmTrackMap; // 各场景选用的内置曲目（目标场景 → 内置场景曲），自定义上传优先
  charVoice: boolean; // 角色语音开关（家长中心，默认开，docs/character-voice.md）
  /** Q06 低龄识字无障碍：自动朗读中文题干（默认关闭，家长/选包页可开启）。 */
  autoReadPrompt?: boolean;
  /** 自定义对战快捷键（缺省时使用 DEFAULT_SHORTCUTS） */
  shortcuts?: import('./platform/shortcuts').ShortcutConfig;
}
