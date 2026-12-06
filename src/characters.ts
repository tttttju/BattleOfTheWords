import { loadCustomCharacter } from './core/custom-character';
import type { CharacterId, BuiltinCharacterId } from './core/types';

const mainArtwork = import.meta.glob<string>('./assets/chars/*.webp', { eager: true, import: 'default' });
const extraArtwork = import.meta.glob<string>('./assets/chars/presets/*.webp', { eager: true, import: 'default' });

function poses(id: BuiltinCharacterId) {
  const image = (state: string) =>
    mainArtwork[`./assets/chars/${id}-${state}.webp`] || extraArtwork[`./assets/chars/presets/${id}-${state}.webp`];
  return { idle: image('idle'), attack: image('attack'), hit: image('hit'), win: image('win'), portrait: image('portrait') };
}

export interface CharacterDef {
  id: CharacterId;
  nameZh: string; // 单字名，大字显示
  nameEn: string;
  title: string; // 英文小字称号
  color: string; // 主色（血条、面板描边、特效）
  glow: string; // 发光色
  element: 'fire' | 'ice' | 'thunder' | 'steel' | 'leaf' | 'star' | 'water' | 'wind' | 'sand' | 'ink' | 'chime' | 'moon' | 'staff' | 'rake' | 'beads' | 'dragon'; // 普通攻击特效的属性
  superZh: string; // 大招中文名
  superEn: string; // 大招英文名
  superLine: string; // 过场副标题
  hit: string;
  win: string;
  portrait: string;
  idle: string; // 站姿立绘 URL
  attack: string; // 出招立绘 URL
}

export const CHARACTERS: Record<BuiltinCharacterId, CharacterDef> = {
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
    ...poses('titan'),
  },
  sprout: {
    id: 'sprout', nameZh: '芽', nameEn: 'SPROUT', title: 'GARDEN SPRINTER',
    color: '#83d65b', glow: '#dbffad', element: 'leaf',
    superZh: '春叶回旋', superEn: 'LEAF PARADE', superLine: '春风到啦 · 一起长高',
    ...poses('sprout'),
  },
  nova: {
    id: 'nova', nameZh: '星', nameEn: 'NOVA', title: 'STAR COURIER',
    color: '#e598fa', glow: '#ffe0ff', element: 'star',
    superZh: '星光接力', superEn: 'STARRY RELAY', superLine: '披风一扬 · 点亮夜空',
    ...poses('nova'),
  },
  tide: {
    id: 'tide', nameZh: '潮', nameEn: 'TIDE', title: 'WAVE OTTER',
    color: '#2585ff', glow: '#9ee4ff', element: 'water',
    superZh: '浪花翻滚', superEn: 'TIDAL SPLASH', superLine: '水花飞溅 · 一浪推开',
    ...poses('tide'),
  },
  breeze: {
    id: 'breeze', nameZh: '风', nameEn: 'BREEZE', title: 'SKY DANCER',
    color: '#18d69a', glow: '#a8ffe2', element: 'wind',
    superZh: '清风回旋', superEn: 'SKY SPIRAL', superLine: '乘风起舞 · 轻盈制胜',
    ...poses('breeze'),
  },
  dune: {
    id: 'dune', nameZh: '砂', nameEn: 'DUNE', title: 'DUNE PANGOLIN',
    color: '#d9913b', glow: '#ffe2a8', element: 'sand',
    superZh: '流砂回旋', superEn: 'SANDSPIRAL ROLL', superLine: '鳞甲飞旋 · 卷起漫天流砂',
    ...poses('dune'),
  },
  ink: {
    id: 'ink', nameZh: '墨', nameEn: 'INK', title: 'INK MAGICIAN',
    color: '#8b68e8', glow: '#dfd0ff', element: 'ink',
    superZh: '墨潮翻卷', superEn: 'INK VORTEX', superLine: '妙笔生辉 · 墨浪席卷全场',
    ...poses('ink'),
  },
  chime: {
    id: 'chime', nameZh: '音', nameEn: 'CHIME', title: 'BELL MUSICIAN',
    color: '#f29f24', glow: '#ffebb3', element: 'chime',
    superZh: '金铃回响', superEn: 'GOLDEN CHIME', superLine: '双钹齐鸣 · 音波震彻擂台',
    ...poses('chime'),
  },
  luna: {
    id: 'luna', nameZh: '月', nameEn: 'LUNA', title: 'MOON KEEPER',
    color: '#6ca8ff', glow: '#dcebff', element: 'moon',
    superZh: '月华流萤', superEn: 'MOONLIT GLOW', superLine: '提灯引月 · 漫天流萤点亮',
    ...poses('luna'),
  },
  wukong: {
    id: 'wukong', nameZh: '空', nameEn: 'WUKONG', title: 'MONKEY KING',
    color: '#ff7a24', glow: '#ffe27a', element: 'staff',
    superZh: '金箍棒影', superEn: 'GOLDEN STAFF', superLine: '如意金箍 · 棒影千重',
    ...poses('wukong'),
  },
  bajie: {
    id: 'bajie', nameZh: '能', nameEn: 'BAJIE', title: 'CLOUD WARRIOR',
    color: '#f07c98', glow: '#ffd4e0', element: 'rake',
    superZh: '九齿钉耙', superEn: 'CLOUD RAKE', superLine: '一耙开山 · 气势如虹',
    ...poses('bajie'),
  },
  wujing: {
    id: 'wujing', nameZh: '净', nameEn: 'WUJING', title: 'RIVER GUARDIAN',
    color: '#2a9d8f', glow: '#9ff2e6', element: 'beads',
    superZh: '降妖宝杖', superEn: 'RIVER STAFF', superLine: '宝珠镇浪 · 沉稳制胜',
    ...poses('wujing'),
  },
  bailong: {
    id: 'bailong', nameZh: '龙', nameEn: 'BAILONG', title: 'JADE DRAGON',
    color: '#47b8e0', glow: '#d4f7ff', element: 'dragon',
    superZh: '白龙腾云', superEn: 'JADE DRAGON', superLine: '祥云踏浪 · 龙吟九天',
    ...poses('bailong'),
  },
};

export const CHARACTER_IDS: BuiltinCharacterId[] = [
  'blaze', 'frost', 'volt', 'titan', 'sprout', 'nova', 'tide', 'breeze',
  'dune', 'ink', 'chime', 'luna', 'wukong', 'bajie', 'wujing', 'bailong',
];


export function characterFor(id: CharacterId): CharacterDef {
  if (id !== 'pet-p1' && id !== 'pet-p2') return CHARACTERS[id];
  const custom = loadCustomCharacter(id);
  if (!custom) return CHARACTERS[id === 'pet-p1' ? 'blaze' : 'frost'];
  return { ...CHARACTERS[custom.base], id, nameZh: custom.name, nameEn: 'CUSTOM',
    superZh: custom.moveName || CHARACTERS[custom.base].superZh,
    portrait: custom.portrait || custom.image, idle: custom.image, hit: custom.hit || custom.image, win: custom.win || custom.image,
    attack: custom.attack || custom.image };
}
