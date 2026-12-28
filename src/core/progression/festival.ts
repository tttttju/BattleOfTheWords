import type { CharacterId } from '../types';

export const WORLDS = [
  { name: '糖果王国', boss: '布丁国王', color: '#ff8bb8', element: 'chime', melody: [523,659,784,880,784,659,587,659], prize: '糖果王冠' },
  { name: '熔岩火山', boss: '熔岩巨兽', color: '#ff703e', element: 'fire', melody: [220,330,262,220,294,220,330,392], prize: '熔岩晶石' },
  { name: '冰雪城堡', boss: '冰霜雪怪', color: '#85e6ff', element: 'ice', melody: [880,784,659,523,587,659,784,659], prize: '冰晶雪花' },
  { name: '深海遗迹', boss: '深海章鱼', color: '#629bff', element: 'water', melody: [392,523,494,440,330,392,440,494], prize: '深海珍珠' },
  { name: '恐龙世界', boss: '霸王龙', color: '#78df8e', element: 'leaf', melody: [330,440,523,440,392,330,294,330], prize: '恐龙化石' },
  { name: '星际基地', boss: '机械巨人', color: '#c791ff', element: 'steel', melody: [440,659,880,659,494,740,988,740], prize: '星际芯片' },
  { name: '天空神殿', boss: '天空巨龙', color: '#ffd56d', element: 'dragon', melody: [523,784,880,1047,988,880,784,659], prize: '天空龙鳞' },
] as const;
export type World = typeof WORLDS[number];

export const COSTUMES = [
  ['恐龙睡衣','🦖'], ['太空头盔','🪐'], ['海盗帽','☠'], ['魔法披风','✦'],
  ['黄金皇冠','👑'], ['彩虹翅膀','🌈'], ['熊猫套装','🐼'],
] as const;
export const COSTUME_STEP = 5;
export function canWear(index: number, correct: number) {
  return Number.isInteger(index) && index >= 0 && index < COSTUMES.length && correct >= index * COSTUME_STEP;
}

const moves: [CharacterId, CharacterId, string, string][] = [
  // 奇幻伙伴
  ['blaze','frost','冰火双龙','🐉'], ['volt','tide','雷霆海啸','🌊'],
  ['sprout','nova','星光森林','🌳'], ['luna','nova','银河降临','🐋'],
  ['ink','breeze','神龙卷轴','🐲'], ['titan','dune','铜墙流砂','🛡️'],
  ['chime','luna','月下金铃','🔔'],
  // 西游记
  ['wukong','bajie','金箍钉耙','🔥'], ['wukong','nezha','齐天风火','💫'],
  ['wukong','erlang','天眼金箍','⚡'], ['wujing','bailong','沧海白龙','🌊'],
  ['tieshan','bullking','飓风平天','🌪️'],
  // 山海经
  ['jingwei','luoyu','东海飞潮','🌊'], ['kui','bifang','雷火流波','⚡'],
  ['luwu','dijiang','昆仑天舞','✨'], ['bo','huan','独角回谷','🌟'],
  // 萌趣伙伴 & 超能战队
  ['tuantuan','paopao','滚滚泡泡','🫧'], ['tangtang','dou','功夫糖心','🍬'],
  ['bao','zero','远古机甲','🦖'], ['shark','falcon','海空急袭','🦈'],
  // 幻兽骑士 & 传说神兽
  ['dream','fang','星月幻骑','🦄'], ['stripe','jade','虎啸千羽','🪶'],
  ['azure','vermilion','龙凤呈祥','🐉'], ['basalt','emperor','万古星穹','👑'],
  // 上古瑞兽 & 深海奇兵
  ['pixiu','qilin','瑞兽呈祥','✨'], ['baize','jiuwei','灵卷幻月','🌙'],
  ['suanni','yinglong','烈焰雷云','⚡'], ['xiezhi','diting','明镜回音','🔔'],
  ['otter','pearl','浪花珍珠','🐚'], ['penguin','crab','冰钳破浪','❄️'],
];
export function fusionMove(a: CharacterId, b: CharacterId) {
  const pair = moves.find(([x,y]) => (x === a && y === b) || (x === b && y === a));
  return { name: pair?.[2] ?? '双星闪耀', symbol: pair?.[3] ?? '🌟' };
}

export const PARTY_EVERY = 4;
export const SURPRISES = [
  ['星星雨','⭐'], ['变身派对','🐸'], ['彩虹时刻','🌈'], ['国王驾到','👑'],
  ['外星来客','🛸'], ['糖果世界','🍬'], ['恐龙出没','🦕'],
] as const;
