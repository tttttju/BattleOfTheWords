import {POETS} from '../../poets/catalog';
export const BOOK_ORDER = [
  { id: 'tuantuan', name: '团团', score: 20, series: '萌趣伙伴', move: '无敌滚滚球', element: 'pebble', line: '戴拳套的圆滚滚仓鼠', voice: '团团，抱抱！' },
  { id: 'paopao', name: '泡泡', score: 50, series: '萌趣伙伴', move: '七彩泡泡雨', element: 'water', line: '穿雨衣的青蛙魔法师', voice: '泡泡！咕噜咕噜！' },
  { id: 'tangtang', name: '糖糖', score: 100, series: '萌趣伙伴', move: '糖果大爆炸', element: 'chime', line: '棉花糖尾巴的小狐狸', voice: '糖糖！甜甜的！' },
  { id: 'dou', name: '功夫豆', score: 180, series: '萌趣伙伴', move: '竹林旋风踢', element: 'wind', line: '戴红头带的熊猫', voice: '功夫豆！看我的腿！' },
  { id: 'bao', name: '暴暴', score: 280, series: '超能战队', move: '远古咆哮', element: 'drum', line: '穿机械铠甲的小霸王龙', voice: '暴暴！远古咆哮！' },
  { id: 'shark', name: '鲨闪', score: 400, series: '超能战队', move: '深海龙卷', element: 'surge', line: '穿冲浪装备的鲨鱼', voice: '鲨闪！卷个大浪！' },
  { id: 'falcon', name: '翔空', score: 550, series: '超能战队', move: '天空突袭', element: 'horn', line: '背喷气背包的猎鹰', voice: '翔空！天空归我！' },
  { id: 'zero', name: '零号', score: 750, series: '超能战队', move: '超能机甲变身', element: 'thunder', line: '可变形的迷你机器人', voice: '零号。机甲启动。' },
  { id: 'dream', name: '星梦', score: 1000, series: '幻兽骑士', move: '梦幻星河', element: 'star', line: '彩虹独角兽骑士', voice: '星梦。星河为我亮。' },
  { id: 'fang', name: '苍牙', score: 1300, series: '幻兽骑士', move: '狼王啸月', element: 'moon', line: '穿银甲的月光狼', voice: '苍牙！月下长啸！' },
  { id: 'stripe', name: '赤虎', score: 1650, series: '幻兽骑士', move: '烈焰虎啸', element: 'fire', line: '火焰条纹的圣兽白虎', voice: '赤虎！火在后面。' },
  { id: 'jade', name: '翡翠', score: 2000, series: '幻兽骑士', move: '千羽绽放', element: 'plume', line: '操纵羽毛的孔雀精灵', voice: '翡翠！千羽开花。' },
  { id: 'azure', name: '青龙', score: 2500, series: '传说神兽', move: '苍龙出海', element: 'dragon', line: '青色鳞甲，祥云环绕', voice: '青龙！苍海起！' },
  { id: 'vermilion', name: '朱雀', score: 3200, series: '传说神兽', move: '凤凰涅槃', element: 'dance', line: '金红羽翼，浴火重生', voice: '朱雀！浴火重生。' },
  { id: 'basalt', name: '玄武', score: 4000, series: '传说神兽', move: '万古守护', element: 'ice', line: '水晶重甲，背负山岳', voice: '玄武。万古不移。' },
  { id: 'emperor', name: '星耀龙皇', score: 5000, series: '传说神兽', move: '宇宙星爆', element: 'echo', line: '金色龙甲、银河披风、星辰王冠', voice: '龙皇在此，星海开路。' },
  { id: 'pixiu', name: '貔貅', score: 100, series: '上古瑞兽一', move: '吞天聚宝', element: 'pebble', line: '金影冲锋', pinyin: 'pí xiū', color: '#ffbf32', voice: '貔貅，吞天聚宝。', pron: '貔貅，读作 pí xiū，同『皮休』' },
  { id: 'qilin', name: '麒麟', score: 300, series: '上古瑞兽一', move: '麒麟踏天', element: 'lotus', line: '步步金莲', pinyin: 'qí lín', color: '#29d9c0', voice: '麒麟，步步金莲。' },
  { id: 'baize', name: '白泽', score: 600, series: '上古瑞兽一', move: '万灵天书', element: 'ink', line: '灵卷飞字', pinyin: 'bái zé', color: '#93dcff', voice: '白泽。万灵皆有名。' },
  { id: 'jiuwei', name: '九尾狐', score: 1200, series: '上古瑞兽一', move: '九尾幻月', element: 'moon', line: '九道月弧', pinyin: 'jiǔ wěi hú', color: '#ff9ed2', voice: '九尾狐，月亮借我。' },
  { id: 'suanni', name: '狻猊', score: 2200, series: '上古瑞兽二', move: '焚天狮吼', element: 'fire', line: '烈焰声浪', pinyin: 'suān ní', color: '#ff6338', voice: '狻猊！一声焚天。', pron: '狻猊，读作 suān ní' },
  { id: 'xiezhi', name: '獬豸', score: 3000, series: '上古瑞兽二', move: '神角裁决', element: 'horn', line: '金角破阵', pinyin: 'xiè zhì', color: '#e5a533', voice: '獬豸，神角裁决。', pron: '獬豸，读作 xiè zhì' },
  { id: 'diting', name: '谛听', score: 4500, series: '上古瑞兽二', move: '万象回音', element: 'echo', line: '铃音回荡', pinyin: 'dì tīng', color: '#ad8aff', voice: '谛听。我都听见了。', pron: '谛听，读作 dì tīng' },
  { id: 'yinglong', name: '应龙', score: 6000, series: '上古瑞兽二', move: '天翼龙陨', element: 'dragon', line: '雷云俯冲', pinyin: 'yìng lóng', color: '#5299ff', voice: '应龙！雷云听令。', pron: '应龙，读作 yìng lóng，第四声' },
  { id: 'otter', name: '贝贝', score: 150, series: '深海奇兵', move: '金贝拍浪', element: 'surge', line: '海獭水手，听浪出击', color: '#ffac45', voice: '贝贝！听浪，出击！' },
  { id: 'pearl', name: '小珍珠', score: 480, series: '深海奇兵', move: '珍珠泡泡阵', element: 'water', line: '章鱼公主，挥杖起泡', color: '#ff83b2', voice: '小珍珠，冒个泡吧。' },
  { id: 'penguin', name: '冰羽', score: 900, series: '深海奇兵', move: '冰川一剑', element: 'ice', line: '企鹅骑士，踏冰冲锋', color: '#60ceff', voice: '冰羽。踏冰，一剑。' },
  { id: 'crab', name: '蟹船长', score: 1800, series: '深海奇兵', move: '双钳破浪', element: 'claw', line: '双钳一合，劈开巨浪', color: '#ff6048', voice: '蟹船长！双钳开道！' },
  ...POETS,
] as const;
export const GUARDIANS = [...BOOK_ORDER].sort((a,b) => a.score - b.score);
export type GuardianId = typeof GUARDIANS[number]['id'];
export function guardian(id: unknown) { return GUARDIANS.find(g => g.id === id); }
export const classroom = { open: false };
export function available(id: string, score: number) {
  return classroom.open || score >= (guardian(id)?.score ?? 0);
}
const ranks = [
  [0,'见习学徒'], [100,'青铜勇士'], [300,'白银骑士'], [600,'黄金战将'], [1000,'钻石英雄'],
  [2000,'星耀大师'], [3000,'荣耀王者'], [5000,'传说龙皇'], [10000,'宇宙至尊'],
] as const;
export function progress(score: number) {
  const next = GUARDIANS.find(g => g.score > score);
  const rank = ranks.filter(r => r[0] <= score).pop()![1];
  const promotion = ranks.find(r => r[0] > score);
  const goal = next?.score ?? promotion?.[0];
  const hint = next ? '还差 ' + (next.score-score) + ' 荣耀分解锁' + next.name :
    '英雄已集齐' + (promotion ? ' · 再得 ' + (promotion[0]-score) + ' 荣耀分升至' + promotion[1] : '');
  return { next, rank, goal, hint, owned: GUARDIANS.filter(g => g.score <= score).length };
}
