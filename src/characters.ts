import { GUARDIANS, type GuardianId } from './core/progression/guardians';
import { tangSuit } from './core/progression/tang-growth';
import { loadCustomCharacter } from './core/progression/custom-character';
import { FEAT_ROSTER_EXTRA } from './core/platform/features';
import { baseCharArtwork } from './data/char-art-base';
import { extraCharArtwork } from './data/char-art-extra';
import type { CharacterId, BuiltinCharacterId } from './core/types';

export const BASE_HERO_IDS: readonly BuiltinCharacterId[] = [
  'blaze', 'frost', 'volt', 'titan', 'sprout', 'nova', 'tide', 'breeze', 'dune', 'ink', 'chime', 'luna',
];

import {poetArt} from './poets/art';
function poses(id: BuiltinCharacterId | ReturnType<typeof tangSuit>) {
  const image = (state: string) =>
    baseCharArtwork[`../assets/chars/${id}-${state}.webp`]
    || extraCharArtwork[`../assets/chars/${id}-${state}.webp`]
    || extraCharArtwork[`../assets/chars/presets/${id}-${state}.webp`]
    || poetArt(id,state);
  return { idle: image('idle'), attack: image('attack'), hit: image('hit'), win: image('win'), portrait: image('portrait') };
}

export interface CharacterDef {
  tangCat?: boolean;
  id: CharacterId;
  nameZh: string; // 单字名，大字显示
  nameEn: string;
  title: string; // 英文小字称号
  color: string; // 主色（血条、面板描边、特效）
  glow: string; // 发光色
  element: 'fire' | 'ice' | 'thunder' | 'steel' | 'leaf' | 'star' | 'water' | 'wind' | 'sand' | 'ink' | 'chime' | 'moon' | 'staff' | 'rake' | 'beads' | 'dragon' | 'fan' | 'axe' | 'halberd' | 'lotus' | 'pebble' | 'drum' | 'claw' | 'plume' | 'dance' | 'horn' | 'echo' | 'surge'; // 普通攻击特效的属性
  superZh: string; // 大招中文名（super 槽语音文本，音文同源）
  voiceLine: string; // 报名词：call 槽语音文本，与屏幕文案同源（docs/character-voice.md）
  pron?: string; // 语音生成注音写法：生僻字/多音字名字的 TTS 指令标注
  superEn: string; // 大招英文名
  superLine: string; // 过场副标题
  hit: string;
  win: string;
  portrait: string;
  idle: string; // 站姿立绘 URL
  attack: string; // 出招立绘 URL
}

export const CHARACTERS: Record<BuiltinCharacterId, CharacterDef> = {
  ...GUARDIANS.reduce((defs, g) => {
    const color = 'color' in g ? g.color : { 萌趣伙伴:'#22cf88', 超能战队:'#24aaff', 幻兽骑士:'#ac68ff', 传说神兽:'#ffa923' }[g.series];
    defs[g.id] = { id: g.id, nameZh: g.name, nameEn: 'pinyin' in g ? g.pinyin : g.id.toUpperCase(), title: g.series,
      color, glow: '#fff1ac', element: g.element, superZh: g.move, superEn: g.series,
      superLine: g.line, voiceLine: g.voice, pron: 'pron' in g ? g.pron : undefined, ...poses(g.id) };
    return defs;
  }, {} as Record<GuardianId, CharacterDef>),
  blaze: {
    id: 'blaze',
    nameZh: '焰',
    nameEn: 'BLAZE',
    title: 'FLAME KNUCKLE',
    color: '#ff5a36',
    glow: '#ffb03a',
    element: 'fire',
    superZh: '爆炎连拳',
    superEn: 'INFERNO RUSH',
    superLine: '拳出如火 · 一口气打穿',
    voiceLine: '焰！出拳就要快！',
    ...poses('blaze'),
  },
  frost: {
    id: 'frost',
    nameZh: '霜',
    nameEn: 'FROST',
    title: 'GLACIER LANCER',
    color: '#2fc8ff',
    glow: '#b8f1ff',
    element: 'ice',
    superZh: '冰河千枪',
    superEn: 'GLACIER STORM',
    superLine: '千枪落雪 · 冻住全场',
    voiceLine: '霜。冷静也是力量。',
    ...poses('frost'),
  },
  volt: {
    id: 'volt',
    nameZh: '雷',
    nameEn: 'VOLT',
    title: 'THUNDER NINJA',
    color: '#ffd23f',
    glow: '#fff3a8',
    element: 'thunder',
    superZh: '万雷天降',
    superEn: 'THUNDER FALL',
    superLine: '雷光一闪 · 快到看不见',
    voiceLine: '雷！闪一下就够。',
    ...poses('volt'),
  },
  titan: {
    id: 'titan',
    nameZh: '钢',
    nameEn: 'TITAN',
    title: 'IRON GUARDIAN',
    color: '#2ec4b6',
    glow: '#a8f9f0',
    element: 'steel',
    superZh: '钢铁重炮',
    superEn: 'TITAN CANNON',
    superLine: '全弹发射 · 一炮定胜负',
    voiceLine: '钢。站住，别退。',
    ...poses('titan'),
  },
  sprout: {
    id: 'sprout', nameZh: '芽', nameEn: 'SPROUT', title: 'GARDEN SPRINTER',
    color: '#83d65b', glow: '#dbffad', element: 'leaf',
    superZh: '春叶回旋', superEn: 'LEAF PARADE', superLine: '春风到啦 · 一起长高',
    voiceLine: '芽！一起长高吧！',
    ...poses('sprout'),
  },
  nova: {
    id: 'nova', nameZh: '星', nameEn: 'NOVA', title: 'STAR COURIER',
    color: '#e598fa', glow: '#ffe0ff', element: 'star',
    superZh: '星光接力', superEn: 'STARRY RELAY', superLine: '披风一扬 · 点亮夜空',
    voiceLine: '星！披风一扬，走！',
    ...poses('nova'),
  },
  tide: {
    id: 'tide', nameZh: '潮', nameEn: 'TIDE', title: 'WAVE OTTER',
    color: '#2585ff', glow: '#9ee4ff', element: 'water',
    superZh: '浪花翻滚', superEn: 'TIDAL SPLASH', superLine: '水花飞溅 · 一浪推开',
    voiceLine: '潮！浪来了，站稳！',
    ...poses('tide'),
  },
  breeze: {
    id: 'breeze', nameZh: '风', nameEn: 'BREEZE', title: 'SKY DANCER',
    color: '#18d69a', glow: '#a8ffe2', element: 'wind',
    superZh: '清风回旋', superEn: 'SKY SPIRAL', superLine: '乘风起舞 · 轻盈制胜',
    voiceLine: '风！跟我转起来！',
    ...poses('breeze'),
  },
  dune: {
    id: 'dune', nameZh: '砂', nameEn: 'DUNE', title: 'DUNE PANGOLIN',
    color: '#d9913b', glow: '#ffe2a8', element: 'sand',
    superZh: '流砂回旋', superEn: 'SANDSPIRAL ROLL', superLine: '鳞甲飞旋 · 卷起漫天流砂',
    voiceLine: '砂！沙子会自己动。',
    ...poses('dune'),
  },
  ink: {
    id: 'ink', nameZh: '墨', nameEn: 'INK', title: 'INK MAGICIAN',
    color: '#8b68e8', glow: '#dfd0ff', element: 'ink',
    superZh: '墨潮翻卷', superEn: 'INK VORTEX', superLine: '妙笔生辉 · 墨浪席卷全场',
    voiceLine: '墨。一笔就够。',
    ...poses('ink'),
  },
  chime: {
    id: 'chime', nameZh: '音', nameEn: 'CHIME', title: 'BELL MUSICIAN',
    color: '#f29f24', glow: '#ffebb3', element: 'chime',
    superZh: '金铃回响', superEn: 'GOLDEN CHIME', superLine: '双钹齐鸣 · 音波震彻擂台',
    voiceLine: '音！听这一下。',
    ...poses('chime'),
  },
  luna: {
    id: 'luna', nameZh: '月', nameEn: 'LUNA', title: 'MOON KEEPER',
    color: '#6ca8ff', glow: '#dcebff', element: 'moon',
    superZh: '月华流萤', superEn: 'MOONLIT GLOW', superLine: '提灯引月 · 漫天流萤点亮',
    voiceLine: '月。灯亮着，不怕。',
    ...poses('luna'),
  },
  wukong: {
    id: 'wukong', nameZh: '空', nameEn: 'WUKONG', title: 'MONKEY KING',
    color: '#ff7a24', glow: '#ffe27a', element: 'staff',
    superZh: '金箍棒影', superEn: 'GOLDEN STAFF', superLine: '如意金箍 · 棒影千重',
    voiceLine: '空！棒子先到。',
    ...poses('wukong'),
  },
  bajie: {
    id: 'bajie', nameZh: '能', nameEn: 'BAJIE', title: 'CLOUD WARRIOR',
    color: '#f07c98', glow: '#ffd4e0', element: 'rake',
    superZh: '九齿钉耙', superEn: 'CLOUD RAKE', superLine: '一耙开山 · 气势如虹',
    voiceLine: '能！耙子开山！',
    ...poses('bajie'),
  },
  wujing: {
    id: 'wujing', nameZh: '净', nameEn: 'WUJING', title: 'RIVER GUARDIAN',
    color: '#2a9d8f', glow: '#9ff2e6', element: 'beads',
    superZh: '降妖宝杖', superEn: 'RIVER STAFF', superLine: '宝珠镇浪 · 沉稳制胜',
    voiceLine: '净！宝杖镇浪！',
    ...poses('wujing'),
  },
  bailong: {
    id: 'bailong', nameZh: '龙', nameEn: 'BAILONG', title: 'JADE DRAGON',
    color: '#47b8e0', glow: '#d4f7ff', element: 'dragon',
    superZh: '白龙腾云', superEn: 'JADE DRAGON', superLine: '祥云踏浪 · 龙吟九天',
    voiceLine: '龙。祥云听我。',
    ...poses('bailong'),
  },
  tieshan: {
    id: 'tieshan', nameZh: '扇', nameEn: 'TIESHAN', title: 'PALM PRINCESS',
    color: '#28c47a', glow: '#c2ffe0', element: 'fan',
    superZh: '芭蕉飓风', superEn: 'PALM GALE', superLine: '宝扇轻挥 · 翠风卷云',
    voiceLine: '扇！风从我这儿起。',
    ...poses('tieshan'),
  },
  bullking: {
    id: 'bullking', nameZh: '牛', nameEn: 'BULLKING', title: 'TITAN BULL',
    color: '#c95b36', glow: '#ffd29e', element: 'axe',
    superZh: '平天巨斧', superEn: 'TITAN AXE', superLine: '力拔山河 · 巨斧开天',
    voiceLine: '牛！力拔山河！',
    ...poses('bullking'),
  },
  erlang: {
    id: 'erlang', nameZh: '圣', nameEn: 'ERLANG', title: 'SKY GENERAL',
    color: '#4b8df8', glow: '#d6ecff', element: 'halberd',
    superZh: '天眼神枪', superEn: 'SKY HALBERD', superLine: '天眼开明 · 三尖破空',
    voiceLine: '圣！天眼一开。',
    ...poses('erlang'),
  },
  nezha: {
    id: 'nezha', nameZh: '莲', nameEn: 'NEZHA', title: 'LOTUS WARRIOR',
    color: '#ff4f5e', glow: '#ffd0b0', element: 'lotus',
    superZh: '混天火轮', superEn: 'LOTUS WHEEL', superLine: '脚踏风火 · 混天绫舞',
    voiceLine: '莲！火轮转起来！',
    ...poses('nezha'),
  },
  jingwei: {
    id: 'jingwei', nameZh: '精卫', nameEn: 'jīng wèi', title: 'SEA WARDEN',
    color: '#ee8849', glow: '#ffe2a2', element: 'pebble',
    superZh: '衔石填海', superEn: 'STONE CAUSEWAY', superLine: '一石一木 · 东海成堤',
    voiceLine: '精卫！一石一木，搬！',
    ...poses('jingwei'),
  },
  kui: {
    id: 'kui', nameZh: '夔', nameEn: 'kuí', title: 'THUNDER OX',
    color: '#40adae', glow: '#b0f8eb', element: 'drum',
    superZh: '流波震雷', superEn: 'THUNDER STOMP', superLine: '一足踏浪 · 雷动流波',
    voiceLine: '夔！一足踏浪。',
    pron: '夔，读作 kuí，同『魁』',
    ...poses('kui'),
  },
  luwu: {
    id: 'luwu', nameZh: '陆吾', nameEn: 'lù wú', title: 'KUNLUN WARDEN',
    color: '#d28b36', glow: '#ffdfa0', element: 'claw',
    superZh: '九尾镇昆仑', superEn: 'NINE TAIL SEAL', superLine: '九尾齐展 · 昆仑落印',
    voiceLine: '陆吾！昆仑我来守。',
    pron: '陆吾，读作 lù wú',
    ...poses('luwu'),
  },
  bifang: {
    id: 'bifang', nameZh: '毕方', nameEn: 'bì fāng', title: 'EMBER CRANE',
    color: '#db5252', glow: '#ffbf92', element: 'plume',
    superZh: '赤羽流火', superEn: 'EMBER PLUMES', superLine: '一足凌空 · 赤羽如雨',
    voiceLine: '毕方！赤羽落雨。',
    pron: '毕方，读作 bì fāng',
    ...poses('bifang'),
  },
  dijiang: {
    id: 'dijiang', nameZh: '帝江', nameEn: 'dì jiāng', title: 'SKY DANCER',
    color: '#e25b49', glow: '#ffe29b', element: 'dance',
    superZh: '天山六拍', superEn: 'SIX SKY BEATS', superLine: '六足应节 · 四翼回旋',
    voiceLine: '帝江。六足应节。',
    pron: '帝江，读作 dì jiāng',
    ...poses('dijiang'),
  },
  bo: {
    id: 'bo', nameZh: '驳', nameEn: 'bó', title: 'IVORY GUARD',
    color: '#b78b4b', glow: '#fff2c9', element: 'horn',
    superZh: '独角破阵', superEn: 'IVORY LANCE', superLine: '玄尾扬尘 · 金角冲阵',
    voiceLine: '驳！金角冲阵。',
    pron: '驳，读作 bó，同『博』',
    ...poses('bo'),
  },
  huan: {
    id: 'huan', nameZh: '讙', nameEn: 'huān', title: 'ECHO CAT',
    color: '#9770cd', glow: '#e2c3ff', element: 'echo',
    superZh: '百声回谷', superEn: 'VALLEY ECHO', superLine: '一目凝神 · 百声齐应',
    voiceLine: '讙！百声齐应。',
    pron: '讙，读作 huān，同『欢』',
    ...poses('huan'),
  },
  luoyu: {
    id: 'luoyu', nameZh: '蠃鱼', nameEn: 'luǒ yú', title: 'WINGED CARP',
    color: '#259fba', glow: '#abf6ff', element: 'surge',
    superZh: '振翼潮生', superEn: 'RISING TIDE', superLine: '双翼掠水 · 飞潮逐浪',
    voiceLine: '蠃鱼！双翼掠水。',
    pron: '蠃鱼，读作 luǒ yú',
    ...poses('luoyu'),
  },
};

export interface CharacterGroup {
  id: 'fantasy' | 'jttw' | 'shanhai' | 'guardians';
  label: string;
  ids: BuiltinCharacterId[];
}

const ALL_CHARACTER_GROUPS: readonly CharacterGroup[] = [
  {
    id: 'fantasy',
    label: '奇幻伙伴',
    ids: ['blaze', 'frost', 'volt', 'titan', 'sprout', 'nova', 'tide', 'breeze', 'dune', 'ink', 'chime', 'luna'],
  },
  {
    id: 'jttw',
    label: '西游记',
    ids: ['wukong', 'bajie', 'wujing', 'bailong', 'tieshan', 'bullking', 'erlang', 'nezha'],
  },
  { id: 'shanhai', label: '山海经', ids: ['jingwei', 'kui', 'luwu', 'bifang', 'dijiang', 'bo', 'huan', 'luoyu'] },
  { id: 'guardians', label: '传说守护者', ids: GUARDIANS.map(g => g.id) },
];

export const CHARACTER_GROUPS: readonly CharacterGroup[] = FEAT_ROSTER_EXTRA
  ? ALL_CHARACTER_GROUPS
  : ALL_CHARACTER_GROUPS.slice(0, 1);

export const FREE_IDS: BuiltinCharacterId[] = [
  'blaze', 'frost', 'volt', 'titan', 'sprout', 'nova', 'tide', 'breeze',
  'dune', 'ink', 'chime', 'luna', 'wukong', 'bajie', 'wujing', 'bailong',
  'tieshan', 'bullking', 'erlang', 'nezha', 'jingwei', 'kui', 'luwu', 'bifang', 'dijiang', 'bo', 'huan', 'luoyu',
];


export const CHARACTER_IDS = [...FREE_IDS, ...GUARDIANS.map(g => g.id)];

export function characterFor(id: CharacterId, level = 1): CharacterDef {
  if (!FEAT_ROSTER_EXTRA) {
    if (id === 'pet-p2') return CHARACTERS.frost;
    if (id === 'pet-p1') return CHARACTERS.blaze;
    if (BASE_HERO_IDS.indexOf(id) < 0) return CHARACTERS.blaze;
    return CHARACTERS[id];
  }
  if (id !== 'pet-p1' && id !== 'pet-p2') return CHARACTERS[id];
  const custom = loadCustomCharacter(id);
  if (!custom) return CHARACTERS[id === 'pet-p1' ? 'blaze' : 'frost'];
  if ('id' in custom && custom.id === 'tang-cat') {
    return { ...CHARACTERS[custom.base], id, tangCat: true, nameZh: custom.name, nameEn: 'NAITANG',
      superZh: custom.moveName || CHARACTERS[custom.base].superZh, superLine: '肉垫出击，星星开路！', ...poses(tangSuit(level)) };
  }
  return { ...CHARACTERS[custom.base], id, nameZh: custom.name, nameEn: 'CUSTOM',
    superZh: custom.moveName || CHARACTERS[custom.base].superZh,
    portrait: custom.portrait || custom.image, idle: custom.image, hit: custom.hit || custom.image, win: custom.win || custom.image,
    attack: custom.attack || custom.image };
}
