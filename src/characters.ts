import { loadCustomCharacter } from './core/custom-character';
import type { CharacterId, BuiltinCharacterId } from './core/types';

const artwork = import.meta.glob<string>('./assets/chars/*.webp', { eager: true, import: 'default' });

function poses(id: BuiltinCharacterId) {
  const image = (state: string) => artwork[`./assets/chars/${id}-${state}.webp`];
  return { idle: image('idle'), attack: image('attack'), hit: image('hit'), win: image('win'), portrait: image('portrait') };
}

export interface CharacterDef {
  id: CharacterId;
  nameZh: string; // 单字名，大字显示
  nameEn: string;
  title: string; // 英文小字称号
  color: string; // 主色（血条、面板描边、特效）
  glow: string; // 发光色
  element: 'fire' | 'ice' | 'thunder' | 'steel' | 'leaf' | 'star'; // 普通攻击特效的属性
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
};

export const CHARACTER_IDS: BuiltinCharacterId[] = ['blaze', 'frost', 'volt', 'titan', 'sprout', 'nova'];


export function characterFor(id: CharacterId): CharacterDef {
  if (id !== 'pet-p1' && id !== 'pet-p2') return CHARACTERS[id];
  const custom = loadCustomCharacter(id);
  if (!custom) return CHARACTERS[id === 'pet-p1' ? 'blaze' : 'frost'];
  return { ...CHARACTERS[custom.base], id, nameZh: custom.name, nameEn: 'CUSTOM',
    superZh: custom.moveName || CHARACTERS[custom.base].superZh,
    portrait: custom.portrait || custom.image, idle: custom.image, hit: custom.hit || custom.image, win: custom.win || custom.image,
    attack: custom.attack || custom.image };
}
