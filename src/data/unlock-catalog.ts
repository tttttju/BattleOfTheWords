import type { Subject, ThemeId } from '../core/types';

export type PetId = 'fire-fox' | 'cloud-cat' | 'gear-owl' | 'ink-rabbit' | 'star-dragon' | 'rainbow-moth';
export type TitleId =
  | 'rookie' | 'streak-wind' | 'en-ace' | 'math-flash' | 'zh-scholar'
  | 'sci-explorer' | 'all-rounder' | 'sharpshooter' | 'shield-miracle'
  | 'red-comeback' | 'flawless' | 'coop-hero' | 'dragon-slayer'
  | 'forest-star' | 'spark-collector';
export type EffectId = 'pizza' | 'carrot' | 'fish' | 'melon' | 'bubble' | 'default' | 'rainbow' | 'snow' | 'thunder' | 'sakura' | 'dragon';
export type FrameId = 'wood' | 'ice' | 'dragon' | 'gold';
export type UnlockThemeId = Extract<ThemeId, 'aurora' | 'abyss' | 'scroll' | 'cosmos'>;
export type AchievementCategory = 'subject' | 'battle' | 'coop' | 'growth';
export type StickerRarity = 'common' | 'rare' | 'foil';
export type StickerGroup = 'forest' | 'ocean' | 'cosmos' | 'poetry' | 'science' | 'math';

export interface PetDef {
  id: PetId;
  name: string;
  color: string;
  accent: string;
  goal: string;
  cost: number; // 0 表示仅成就/里程碑解锁，>0 也可星火直购
  cheers: readonly [string, string, string];
}

export interface TitleDef {
  id: TitleId;
  name: string;
  goal: string;
  cost: number;
}

export interface UnlockThemeDef {
  id: UnlockThemeId;
  name: string;
  subject?: Subject;
  goal: string;
  cost: number;
  preview: string;
}

export interface EffectDef {
  id: EffectId;
  name: string;
  desc: string;
  cost: number;
  colors: readonly [string, string, string];
}

export interface FrameDef {
  id: FrameId;
  name: string;
  desc: string;
  cost: number;
}

export interface AchievementDef {
  id: string;
  category: AchievementCategory;
  name: string;
  goal: string;
  sparks: number;
  chest?: boolean;
}

export interface StickerDef {
  id: string;
  group: StickerGroup;
  name: string;
  rarity: StickerRarity;
  fact: string;
  emoji: string;
}

export const PETS: readonly PetDef[] = [
  {
    id: 'fire-fox', name: '小火狐', color: '#ff7a3d', accent: '#ffe184',
    goal: '完成任意 1 局对战或合作', cost: 0,
    cheers: ['答得漂亮，火花四溅！', '继续冲，我在给你加油！', '别灰心，下一题一定行！'],
  },
  {
    id: 'cloud-cat', name: '云朵猫', color: '#7cc7ff', accent: '#ffffff',
    goal: '累计打卡 3 天，或 60 星火领养', cost: 60,
    cheers: ['喵呜，这题太轻松啦！', '软绵绵的连击节奏！', '深呼吸，再看一眼选项~'],
  },
  {
    id: 'gear-owl', name: '齿轮猫头鹰', color: '#f3b749', accent: '#6be5ff',
    goal: '数学累计答对 50 题，或 80 星火领养', cost: 80,
    cheers: ['计算精准，齿轮全速转！', '逻辑满分，真聪明！', '算错了没关系，再验算一次！'],
  },
  {
    id: 'ink-rabbit', name: '墨水兔', color: '#8f9bff', accent: '#f5d0ff',
    goal: '语文累计答对 50 题，或 80 星火领养', cost: 80,
    cheers: ['妙笔生花，文采飞扬！', '好词好句全记住啦！', '再读一遍题目就能懂！'],
  },
  {
    id: 'star-dragon', name: '星尘龙', color: '#5be3b8', accent: '#ffe787',
    goal: '击败云海巨龙，或 120 星火领养', cost: 120,
    cheers: ['吼——星辰为你闪耀！', '合击之力势不可挡！', '巨龙也怕认真学习的你！'],
  },
  {
    id: 'rainbow-moth', name: '彩虹蝶', color: '#ff79c6', accent: '#8ef5ff',
    goal: '每日修炼累计 7 枚星章，或 100 星火领养', cost: 100,
    cheers: ['翅膀闪亮，记忆更牢啦！', '每天进步一点点！', '稳住心态，下一题必中！'],
  },
];

export const TITLES: readonly TitleDef[] = [
  { id: 'rookie', name: '星火新秀', goal: '完成 1 局对战或合作解锁', cost: 0 },
  { id: 'streak-wind', name: '连击小旋风', goal: '单局达成 5 连击', cost: 30 },
  { id: 'en-ace', name: '英语小达人', goal: '英语累计答对 40 题', cost: 40 },
  { id: 'math-flash', name: '数学闪电手', goal: '数学累计答对 40 题', cost: 40 },
  { id: 'zh-scholar', name: '诗词小才子', goal: '语文累计答对 40 题', cost: 40 },
  { id: 'sci-explorer', name: '科学探索家', goal: '科学累计答对 30 题', cost: 40 },
  { id: 'all-rounder', name: '全科小博士', goal: '四学科各答对至少 10 题', cost: 0 },
  { id: 'sharpshooter', name: '百发百中手', goal: '单局全对且不少于 5 题', cost: 0 },
  { id: 'shield-miracle', name: '护盾奇迹', goal: '靠护盾挡下关键一击并获胜', cost: 0 },
  { id: 'red-comeback', name: '逆风翻盘王', goal: '血量见底时翻盘获胜', cost: 0 },
  { id: 'flawless', name: '完美无伤', goal: '整局不掉血赢得胜利', cost: 0 },
  { id: 'coop-hero', name: '默契搭档', goal: '合作击败恶魔 3 次', cost: 40 },
  { id: 'dragon-slayer', name: '云海勇者', goal: '击败云海巨龙', cost: 0 },
  { id: 'forest-star', name: '远征摘星王', goal: '星火远征收集满 10 颗星', cost: 0 },
  { id: 'spark-collector', name: '星火收藏家', goal: '收集 15 张贴纸', cost: 0 },
];

export const UNLOCK_THEMES: readonly UnlockThemeDef[] = [
  {
    id: 'aurora', name: '极光雪原', subject: 'english',
    goal: '累计答对 30 题，或 50 星火解锁', cost: 50,
    preview: 'linear-gradient(135deg, #0b2447, #1b6b93, #5ef2c0)',
  },
  {
    id: 'abyss', name: '深海秘境', subject: 'science',
    goal: '科学累计答对 30 题，或 50 星火解锁', cost: 50,
    preview: 'linear-gradient(135deg, #071952, #0b666a, #35a29f)',
  },
  {
    id: 'scroll', name: '古风书院', subject: 'chinese',
    goal: '语文累计答对 30 题，或 50 星火解锁', cost: 50,
    preview: 'linear-gradient(135deg, #e8dcc4, #c5a880, #5b7c6e)',
  },
  {
    id: 'cosmos', name: '星际空间站', subject: 'math',
    goal: '数学累计答对 30 题，或 50 星火解锁', cost: 50,
    preview: 'linear-gradient(135deg, #160c28, #3d1e6d, #ff6b9d)',
  },
];

export const FUN_SHOTS = { pizza: '🍕', carrot: '🥕', fish: '🐟', melon: '🍉', bubble: '🫧', rainbow: '🌈' } as const;
export const HIT_EFFECTS: readonly EffectDef[] = [
  { id: 'default', name: '星火原光', desc: '默认经典火花', cost: 0, colors: ['#ffe28a', '#ff9f43', '#ffffff'] },
  { id: 'rainbow', name: '彩虹星光', desc: '七彩星光飞溅', cost: 35, colors: ['#ff6b81', '#ffd93d', '#6bc5ff'] },
  { id: 'snow', name: '雪花冰晶', desc: '晶莹雪晶绽放', cost: 35, colors: ['#d6f6ff', '#7ce7ff', '#ffffff'] },
  { id: 'thunder', name: '闪电雷纹', desc: '金色闪电绽放', cost: 45, colors: ['#fff066', '#69d2ff', '#ffffff'] },
  { id: 'sakura', name: '樱花飞瓣', desc: '漫天粉色花瓣', cost: 45, colors: ['#ffb8d1', '#ff7aa2', '#fff0f6'] },
  { id: 'dragon', name: '金龙星芒', desc: '金色星光四射', cost: 65, colors: ['#ffd75e', '#ff8c42', '#70ffca'] },
  { id: 'pizza', name: '飞天披萨', desc: FUN_SHOTS.pizza + ' 答对就发射', cost: 15, colors: ['#ffbb44', '#fff4b0', '#ffffff'] },
  { id: 'carrot', name: '胡萝卜风暴', desc: FUN_SHOTS.carrot + ' 答对就发射', cost: 15, colors: ['#ff793a', '#fff4b0', '#ffffff'] },
  { id: 'fish', name: '咸鱼飞弹', desc: FUN_SHOTS.fish + ' 答对就发射', cost: 15, colors: ['#69ccff', '#fff4b0', '#ffffff'] },
  { id: 'melon', name: '西瓜炸弹', desc: FUN_SHOTS.melon + ' 答对就发射', cost: 15, colors: ['#ff5678', '#fff4b0', '#ffffff'] },
  { id: 'bubble', name: '泡泡冲击', desc: FUN_SHOTS.bubble + ' 答对就发射', cost: 15, colors: ['#9deaff', '#fff4b0', '#ffffff'] },
];

export const HUD_FRAMES: readonly FrameDef[] = [
  { id: 'wood', name: '木质经典', desc: '默认学院木纹边框', cost: 0 },
  { id: 'ice', name: '琉璃冰晶', desc: '通透冰蓝光边', cost: 40 },
  { id: 'dragon', name: '赤焰龙纹', desc: '火红金龙花纹', cost: 55 },
  { id: 'gold', name: '星空镀金', desc: '闪亮星空金框', cost: 75 },
];

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  // 学科大师（6）
  { id: 'sub-en-20', category: 'subject', name: '英语小能手', goal: '英语累计答对 20 题', sparks: 20 },
  { id: 'sub-en-100', category: 'subject', name: '英语百题王', goal: '英语累计答对 100 题', sparks: 50, chest: true },
  { id: 'sub-math-50', category: 'subject', name: '数学速算王', goal: '数学累计答对 50 题', sparks: 35, chest: true },
  { id: 'sub-zh-50', category: 'subject', name: '语文小博士', goal: '语文累计答对 50 题', sparks: 35, chest: true },
  { id: 'sub-sci-30', category: 'subject', name: '科学小院士', goal: '科学累计答对 30 题', sparks: 35, chest: true },
  { id: 'sub-all4', category: 'subject', name: '全科小达人', goal: '四学科各答对至少 10 题', sparks: 60, chest: true },
  // 战斗高光（6）
  { id: 'bt-first', category: 'battle', name: '初入擂台', goal: '完成第 1 局对战或合作', sparks: 20, chest: true },
  { id: 'bt-streak-5', category: 'battle', name: '五连疾风', goal: '单局达成 5 连击', sparks: 25 },
  { id: 'bt-streak-10', category: 'battle', name: '十连神话', goal: '单局达成 10 连击', sparks: 50, chest: true },
  { id: 'bt-perfect', category: 'battle', name: '百发百中', goal: '单局全对且不少于 5 题', sparks: 40, chest: true },
  { id: 'bt-flawless', category: 'battle', name: '完美无伤', goal: '整局不掉血赢得对战', sparks: 45 },
  { id: 'bt-comeback', category: 'battle', name: '绝境翻盘', goal: '险胜或护盾挡下关键一击后翻盘获胜', sparks: 50, chest: true },
  // 亲子合作（6）
  { id: 'co-first', category: 'coop', name: '并肩作战', goal: '完成 1 局双人合作并获胜', sparks: 25 },
  { id: 'co-3wins', category: 'coop', name: '恶魔克星', goal: '累计击败恶魔 3 次', sparks: 40, chest: true },
  { id: 'co-dragon', category: 'coop', name: '击败云海巨龙', goal: '合作唤醒并击败云海巨龙', sparks: 55, chest: true },
  { id: 'co-nodown', category: 'coop', name: '并肩平安通关', goal: '合作通关且双方全程未倒下', sparks: 40 },
  { id: 'co-forest-5', category: 'coop', name: '森林探险家', goal: '星火远征累计 5 颗星', sparks: 35 },
  { id: 'co-forest-15', category: 'coop', name: '森林满星王', goal: '星火远征集齐 15 颗星', sparks: 80, chest: true },
  // 坚持成长（6）
  { id: 'gr-day-3', category: 'growth', name: '三日坚持', goal: '累计打卡 3 天', sparks: 30, chest: true },
  { id: 'gr-day-7', category: 'growth', name: '七日星火', goal: '累计打卡 7 天', sparks: 60, chest: true },
  { id: 'gr-total-50', category: 'growth', name: '勤学五十题', goal: '全学科累计答对 50 题', sparks: 30 },
  { id: 'gr-total-200', category: 'growth', name: '学霸两百题', goal: '全学科累计答对 200 题', sparks: 60, chest: true },
  { id: 'gr-stickers-10', category: 'growth', name: '贴纸新星', goal: '收集 10 张贴纸', sparks: 40 },
  { id: 'gr-stickers-36', category: 'growth', name: '贴纸大满贯', goal: '集齐全部 36 张贴纸', sparks: 120, chest: true },
];

export const STICKER_GROUPS: Record<StickerGroup, { name: string; color: string }> = {
  forest: { name: '森林奇遇', color: '#4cd97b' },
  ocean: { name: '海洋秘境', color: '#38bdf8' },
  cosmos: { name: '星空宇宙', color: '#a78bfa' },
  poetry: { name: '古诗雅韵', color: '#f472b6' },
  science: { name: '科学实验室', color: '#fbbf24' },
  math: { name: '数学王国', color: '#fb7185' },
};

export const STICKERS: readonly StickerDef[] = [
  // 森林奇遇（6）
  { id: 'st-f1', group: 'forest', name: '橡果松鼠', rarity: 'common', emoji: '🐿️', fact: '松鼠会把多余的坚果藏进土里，忘掉的种子还能长成新树。' },
  { id: 'st-f2', group: 'forest', name: '萤火灯笼', rarity: 'common', emoji: '✨', fact: '萤火虫发出的是不烫手的冷光，几乎不浪费一点能量。' },
  { id: 'st-f3', group: 'forest', name: '晨露竹笋', rarity: 'common', emoji: '🎋', fact: '春笋生长极快，条件合适时一天就能长高几十厘米。' },
  { id: 'st-f4', group: 'forest', name: '啄木医生', rarity: 'rare', emoji: '🐦', fact: '啄木鸟头骨里有像海绵一样的减震层，天天啄树也不头晕。' },
  { id: 'st-f5', group: 'forest', name: '月光鹿影', rarity: 'rare', emoji: '🦌', fact: '雄鹿的鹿角每年都会自然脱落并在春天重新长出。' },
  { id: 'st-f6', group: 'forest', name: '古树精灵', rarity: 'foil', emoji: '🌳', fact: '一棵成年大树每年释放的氧气足够许多人呼吸使用。' },
  // 海洋秘境（6）
  { id: 'st-o1', group: 'ocean', name: '气泡海马', rarity: 'common', emoji: '🌊', fact: '海马是由爸爸负责在育儿袋里孵化小宝宝的神奇鱼类。' },
  { id: 'st-o2', group: 'ocean', name: '珊瑚水母', rarity: 'common', emoji: '🪼', fact: '水母身体里超过九成都是水分，在海中随洋流漂浮。' },
  { id: 'st-o3', group: 'ocean', name: '珍珠贝壳', rarity: 'common', emoji: '🐚', fact: '贝类分泌珍珠质层层包裹进壳的细沙，日积月累形成珍珠。' },
  { id: 'st-o4', group: 'ocean', name: '声呐海豚', rarity: 'rare', emoji: '🐬', fact: '海豚能发出高频声波，靠回声在水中精准辨认方向。' },
  { id: 'st-o5', group: 'ocean', name: '深海蓝鲸', rarity: 'rare', emoji: '🐋', fact: '蓝鲸是地球已知体型最大的动物，歌声能传到很远的海域。' },
  { id: 'st-o6', group: 'ocean', name: '极光海龟', rarity: 'foil', emoji: '🐢', fact: '海龟能感知地球磁场，跨越万里海洋回到出生的沙滩。' },
  // 星空宇宙（6）
  { id: 'st-c1', group: 'cosmos', name: '银月玉兔', rarity: 'common', emoji: '🌙', fact: '月球引力约为地球六分之一，在上面轻轻一跳就能很高。' },
  { id: 'st-c2', group: 'cosmos', name: '红沙火星', rarity: 'common', emoji: '🪐', fact: '火星表面盖着像铁锈一样的红沙土，从太空看红彤彤的。' },
  { id: 'st-c3', group: 'cosmos', name: '冰环土星', rarity: 'common', emoji: '💫', fact: '土星光环由数不清的冰块和岩石碎屑组成。' },
  { id: 'st-c4', group: 'cosmos', name: '哈雷彗星', rarity: 'rare', emoji: '☄️', fact: '哈雷彗星约每 76 年回到地球附近一次，拖着长长彗尾。' },
  { id: 'st-c5', group: 'cosmos', name: '北极指星', rarity: 'rare', emoji: '⭐', fact: '北极星几乎正对地球北极方向，古今常用来辨认正北。' },
  { id: 'st-c6', group: 'cosmos', name: '银河星舟', rarity: 'foil', emoji: '🚀', fact: '银河系里包含上千亿颗像太阳一样发光发热的恒星。' },
  // 古诗雅韵（6）
  { id: 'st-p1', group: 'poetry', name: '白毛浮水', rarity: 'common', emoji: '🦢', fact: '「白毛浮绿水，红掌拨清波」是骆宾王七岁时写下的名句。' },
  { id: 'st-p2', group: 'poetry', name: '春晓啼鸟', rarity: 'common', emoji: '🌸', fact: '「春眠不觉晓，处处闻啼鸟」描绘了雨后清新的春日清晨。' },
  { id: 'st-p3', group: 'poetry', name: '静夜明月', rarity: 'common', emoji: '🏮', fact: '李白《静夜思》短短二十字，写尽游子望月思乡之情。' },
  { id: 'st-p4', group: 'poetry', name: '飞流瀑布', rarity: 'rare', emoji: '⛰️', fact: '「飞流直下三千尺」用神奇的夸张手法写出了庐山瀑布气势。' },
  { id: 'st-p5', group: 'poetry', name: '小荷蜻蜓', rarity: 'rare', emoji: '🪷', fact: '「小荷才露尖尖角，早有蜻蜓立上头」观察入微、生机盎然。' },
  { id: 'st-p6', group: 'poetry', name: '竹石清风', rarity: 'foil', emoji: '🖌️', fact: '「千磨万击还坚劲，任尔东西南北风」赞美坚韧不拔的品格。' },
  // 科学实验室（6）
  { id: 'st-s1', group: 'science', name: '七色棱镜', rarity: 'common', emoji: '🌈', fact: '太阳光穿过三棱镜折射后，会分解成红橙黄绿蓝靛紫七色。' },
  { id: 'st-s2', group: 'science', name: '指南磁针', rarity: 'common', emoji: '🧭', fact: '指南针是我国古代四大发明之一，利用地球磁场指示南北。' },
  { id: 'st-s3', group: 'science', name: '气泡火山', rarity: 'common', emoji: '🧪', fact: '小苏打遇到白醋会迅速发生化学反应，产生大量二氧化碳气泡。' },
  { id: 'st-s4', group: 'science', name: '电磁线圈', rarity: 'rare', emoji: '⚡', fact: '把电线绕在铁钉上，通电就有磁力、断电磁力就消失。' },
  { id: 'st-s5', group: 'science', name: '阿基米德船', rarity: 'rare', emoji: '⛵', fact: '把橡皮泥捏成空心小船，增大排开水的体积就能稳稳浮起来。' },
  { id: 'st-s6', group: 'science', name: '星火望远镜', rarity: 'foil', emoji: '🔭', fact: '望远镜让人类第一次看清月球环形山和木星的四颗大卫星。' },
  // 数学王国（6）
  { id: 'st-m1', group: 'math', name: '七巧神拼', rarity: 'common', emoji: '🔺', fact: '七巧板只用七块几何图形就能拼出上千种生动图案。' },
  { id: 'st-m2', group: 'math', name: '九九乘法', rarity: 'common', emoji: '🔢', fact: '我国两千多年前就有了九九乘法口诀，让心算又快又准。' },
  { id: 'st-m3', group: 'math', name: '黄金螺旋', rarity: 'common', emoji: '🌀', fact: '向日葵种子和鹦鹉螺贝壳的排列都藏着奇妙的数列规律。' },
  { id: 'st-m4', group: 'math', name: '圆周率星', rarity: 'rare', emoji: '🥧', fact: '祖冲之把圆周率精确算到小数点后七位，领先世界近千年。' },
  { id: 'st-m5', group: 'math', name: '魔方魔阵', rarity: 'rare', emoji: '🎲', fact: '古老的九宫格数字游戏，横竖斜三个数加起来全都是 15。' },
  { id: 'st-m6', group: 'math', name: '无限星环', rarity: 'foil', emoji: '♾️', fact: '莫比乌斯带把纸条扭转半圈粘起，竟然只有神奇的一个面。' },
];

export const STREAK_MILESTONES: readonly { day: number; sparks: number; chest?: boolean; label: string }[] = [
  { day: 1, sparks: 15, label: '第 1 天 · 15 星火' },
  { day: 3, sparks: 30, chest: true, label: '第 3 天 · 30 星火 + 1 宝箱' },
  { day: 5, sparks: 45, chest: true, label: '第 5 天 · 45 星火 + 1 宝箱' },
  { day: 7, sparks: 80, chest: true, label: '第 7 天 · 80 星火 + 1 宝箱' },
];

export type DailyTaskId = 'correct8' | 'streak3' | 'play1' | 'science1' | 'sparkRun1';

export interface DailyTaskDef {
  id: DailyTaskId;
  label: string;
  goal: number;
  kind: 'core' | 'explore';
}

/** 每日任务池：3 条核心任务 + 2 条轻引导尝鲜任务（科学题包、星火奇遇）。 */
export const DAILY_TASKS: readonly DailyTaskDef[] = [
  { id: 'correct8', label: '任意学科答对 8 题', goal: 8, kind: 'core' },
  { id: 'streak3', label: '单局达成 3 连击', goal: 3, kind: 'core' },
  { id: 'play1', label: '完成 1 局对战或合作', goal: 1, kind: 'core' },
  { id: 'science1', label: '体验 1 局科学题包', goal: 1, kind: 'explore' },
  { id: 'sparkRun1', label: '挑战 1 次星火奇遇', goal: 1, kind: 'explore' },
];
