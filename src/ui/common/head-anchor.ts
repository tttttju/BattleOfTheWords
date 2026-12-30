import type { BuiltinCharacterId, CharacterId } from '../../core/types';

/**
 * 角色立绘头顶锚点（以原图宽高百分比记录）：
 * [cx, topY, headW, headH, aspect]
 * - cx: 头顶中心点 X（占原图宽 %）
 * - topY: 帽檐/王冠贴合的头顶线 Y（占原图高 %）
 * - headW: 头部宽度（占原图宽 %）
 * - headH: 头部高度（占原图高 %，用于太空头盔居中包裹头部）
 * - aspect: 原图自然宽高比（naturalWidth / naturalHeight）
 */
export type HeadAnchor = readonly [number, number, number, number, number];

export type HeadAnchorKey = BuiltinCharacterId | 'tang-cat' | 'tang-pilot' | 'tang-knight';

export const COLLECTION_BOX_ASPECT = 402 / 410;
export const BATTLE_BOX_ASPECT = 370 / 438;

export const DEFAULT_HEAD_ANCHOR: HeadAnchor = [52, 12, 38, 30, 1];

export const HEAD_ANCHORS: Record<HeadAnchorKey, HeadAnchor> = {
menghaoran:[51,13,43,34,1], wangwei:[51,10,33,30,1], dufu:[55,9,32,30,1], libai:[55,10,35,31,1], yangwanli:[45,27,33,28,1], liqingzhao:[51,9,39,31,1], xinqiji:[54,10,33,28,1], sushi:[51,14,40,30,1],
  // 奇幻伙伴（12）
  blaze: [62, 12, 46, 34, 0.665],
  frost: [62, 8, 40, 26, 0.793],
  volt: [68, 22, 38, 28, 0.792],
  titan: [56, 8, 38, 28, 0.960],
  sprout: [60, 10, 46, 34, 0.690],
  nova: [64, 21, 40, 30, 0.822],
  tide: [62, 9, 40, 28, 0.860],
  breeze: [65, 19, 34, 26, 0.792],
  dune: [61, 10, 40, 28, 0.885],
  ink: [55, 14, 44, 34, 0.676],
  chime: [60, 10, 38, 30, 0.969],
  luna: [53, 8, 38, 30, 0.902],

  // 西游记（8）
  wukong: [53, 10, 36, 30, 0.962],
  bajie: [50, 8, 38, 32, 0.872],
  wujing: [50, 12, 38, 28, 0.728],
  bailong: [65, 16, 34, 28, 1.045],
  tieshan: [50, 9, 46, 28, 0.509],
  bullking: [61, 16, 36, 28, 0.783],
  erlang: [50, 12, 34, 28, 0.848],
  nezha: [57, 10, 34, 26, 0.879],

  // 山海经（8）
  jingwei: [59, 8, 34, 30, 1.182],
  kui: [70, 10, 32, 26, 0.868],
  luwu: [77, 21, 32, 30, 1.037],
  bifang: [58, 9, 24, 20, 0.835],
  dijiang: [63, 20, 36, 36, 1.158],
  bo: [78, 21, 28, 28, 1.027],
  huan: [74, 25, 34, 34, 1.177],
  luoyu: [81, 51, 30, 28, 1.324],

  // 萌趣伙伴 / 超能战队 / 幻兽骑士 / 传说神兽（16）
  tuantuan: [55, 10, 48, 40, 1.000],
  paopao: [52, 12, 42, 36, 1.000],
  tangtang: [66, 16, 40, 36, 1.000],
  dou: [59, 12, 46, 38, 1.000],
  bao: [60, 9, 42, 34, 1.000],
  shark: [63, 10, 44, 34, 1.000],
  falcon: [64, 11, 40, 32, 1.000],
  zero: [59, 14, 44, 34, 1.000],
  dream: [62, 14, 40, 34, 1.000],
  fang: [58, 16, 40, 34, 1.000],
  stripe: [62, 12, 44, 34, 1.000],
  jade: [60, 14, 42, 34, 1.000],
  azure: [64, 18, 40, 32, 1.000],
  vermilion: [66, 15, 36, 30, 1.000],
  basalt: [77, 35, 32, 28, 1.000],
  emperor: [66, 16, 40, 32, 1.000],

  // 上古瑞兽（8）
  pixiu: [72, 21, 38, 32, 1.000],
  qilin: [71, 23, 34, 30, 1.000],
  baize: [71, 24, 36, 32, 1.000],
  jiuwei: [75, 24, 32, 30, 1.000],
  suanni: [71, 22, 36, 32, 1.000],
  xiezhi: [74, 25, 32, 30, 1.000],
  diting: [66, 24, 36, 30, 1.000],
  yinglong: [76, 23, 30, 28, 1.000],

  // 深海奇兵（4）
  otter: [53, 16, 36, 32, 1.000],
  pearl: [55, 22, 38, 34, 1.000],
  penguin: [55, 19, 36, 32, 1.000],
  crab: [53, 16, 40, 32, 1.000],

  // 糖糖小猫预设三套外观
  'tang-cat': [61, 12, 44, 34, 0.857],
  'tang-pilot': [61, 12, 44, 34, 0.818],
  'tang-knight': [61, 16, 40, 32, 0.952],
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function pct(v: number): string {
  return v.toFixed(2) + '%';
}

export interface HeadwearLayout {
  headX: number;
  headY: number;
  hatX: number;
  hatY: number;
  hatW: number;
  hatH: number;
  crownX: number;
  crownY: number;
  crownW: number;
  crownH: number;
  royalX: number;
  royalY: number;
  royalW: number;
  royalH: number;
  helmetX: number;
  helmetY: number;
  helmetW: number;
  helmetH: number;
  hoodX: number;
  hoodY: number;
  hoodW: number;
  hoodH: number;
  hoodTop: number;
  hoodShift: number;
  capeX: number;
  capeTop: number;
  capeW: number;
  wingsTop: number;
  wingsX: number;
  wingsW: number;
  imgTop: number;
}

export function resolveHeadAnchor(id: CharacterId | string, overrideKey?: HeadAnchorKey): HeadAnchor {
  if (overrideKey && HEAD_ANCHORS[overrideKey]) return HEAD_ANCHORS[overrideKey];
  if (id in HEAD_ANCHORS) return HEAD_ANCHORS[id as BuiltinCharacterId];
  return DEFAULT_HEAD_ANCHOR;
}

/**
 * 将原图坐标下的头部锚点换算为容器百分比（适配 object-fit: contain; object-position: center bottom）。
 * 展台（402×410）与战斗（370×438）容器宽高比不同，按各自 boxAspect 计算可保证两端精准贴合。
 */
export function computeHeadwearLayout(anchor: HeadAnchor, boxAspect: number): HeadwearLayout {
  const [cx, topY, headW, headH, ar] = anchor;
  let imgLeft = 0;
  let imgTop = 0;
  let imgW = 100;
  let imgH = 100;
  if (ar >= boxAspect) {
    imgW = 100;
    imgH = (boxAspect / ar) * 100;
    imgLeft = 0;
    imgTop = 100 - imgH;
  } else {
    imgH = 100;
    imgW = (ar / boxAspect) * 100;
    imgLeft = (100 - imgW) / 2;
    imgTop = 0;
  }

  const hx = imgLeft + (cx / 100) * imgW;
  const hy = imgTop + (topY / 100) * imgH;
  const hw = (headW / 100) * imgW;
  const hh = (headH / 100) * imgH;
  const hcy = hy + hh * 0.46;

  // 海盗帽（viewBox 370×220，帽檐约在 76% 高度处）
  const hatW = clamp(hw * 1.44, 28, 54);
  const hatH = hatW * (220 / 370) * boxAspect;
  const hatX = clamp(hx - hatW / 2, 2, 98 - hatW);
  const hatY = clamp(hy + hh * 0.11 - hatH * 0.76, -8, 92 - hatH);

  // 黄金皇冠（viewBox 260×140，底座约在 84% 高度处）
  const crownW = clamp(hw * 1.0, 20, 38);
  const crownH = crownW * (140 / 260) * boxAspect;
  const crownX = clamp(hx - crownW / 2, 4, 96 - crownW);
  const crownY = clamp(hy + hh * 0.08 - crownH * 0.84, -8, 92 - crownH);

  // Lv.20 星耀桂冠（viewBox 132×76，悬停于头顶略上方）
  const royalW = clamp(hw * 0.94, 19, 34);
  const royalH = royalW * (76 / 132) * boxAspect;
  const royalX = clamp(hx - royalW / 2, 4, 96 - royalW);
  const royalY = clamp(hy - royalH * 0.9, -8, 90 - royalH);

  // 太空头盔（viewBox 280×296，玻璃球心约在 47% 高度处）
  const helmetW = clamp(Math.max(hw * 1.48, (hh * 1.38) / boxAspect), 30, 68);
  const helmetH = helmetW * (296 / 280) * boxAspect;
  const helmetX = clamp(hx - helmetW / 2, 0, 100 - helmetW);
  const helmetY = clamp(hcy - helmetH * 0.47, -6, 98 - helmetH);

  // 毛绒萌帽（恐龙帽兜 / 熊猫耳帽，viewBox 280×190，帽口约在 74% 高度处，紧贴头顶不遮脸）
  const hoodW = clamp(hw * 1.46, 30, 56);
  const hoodH = hoodW * (190 / 280) * boxAspect;
  const hoodX = clamp(hx - hoodW / 2, 1, 99 - hoodW);
  const hoodY = clamp(hy + hh * 0.14 - hoodH * 0.74, -8, 92 - hoodH);

  // 恐龙 / 熊猫兜帽兼容旧变量
  const hoodTop = clamp(Math.max(imgTop - 4, hy - 14), -4, 42);
  const hoodShift = clamp((hx - 50) * 0.42, -12, 16);

  // 魔法披风与彩虹翅膀按角色实际身形适配，避免胖墩/横置角色穿帮或被完全遮没
  const capeW = clamp(imgW * (ar >= 1 ? 0.94 : 1.06), 72, 108);
  const capeX = clamp(50 - capeW / 2 + (hx - 50) * 0.2, -4, 104 - capeW);
  const capeTop = clamp(Math.max(imgTop + 4, hy + hh * 0.28), 2, 46);

  const wingsW = ar >= 1.05 ? 148 : 156;
  const wingsX = clamp(50 - wingsW / 2 + (hx - 50) * 0.18, -32, 100 - wingsW + 32);
  const wingsTop = clamp(imgTop + imgH * 0.08, 2, 36);

  return {
    headX: hx,
    headY: hy,
    hatX,
    hatY,
    hatW,
    hatH,
    crownX,
    crownY,
    crownW,
    crownH,
    royalX,
    royalY,
    royalW,
    royalH,
    helmetX,
    helmetY,
    helmetW,
    helmetH,
    hoodX,
    hoodY,
    hoodW,
    hoodH,
    hoodTop,
    hoodShift,
    capeX,
    capeTop,
    capeW,
    wingsTop,
    wingsX,
    wingsW,
    imgTop,
  };
}

export function applyHeadAnchor(
  el: HTMLElement,
  id: CharacterId | string,
  boxAspect: number,
  overrideKey?: HeadAnchorKey,
): HeadwearLayout {
  const layout = computeHeadwearLayout(resolveHeadAnchor(id, overrideKey), boxAspect);
  const s = el.style;
  s.setProperty('--head-x', pct(layout.headX));
  s.setProperty('--head-y', pct(layout.headY));
  s.setProperty('--hat-x', pct(layout.hatX));
  s.setProperty('--hat-y', pct(layout.hatY));
  s.setProperty('--hat-w', pct(layout.hatW));
  s.setProperty('--hat-h', pct(layout.hatH));
  s.setProperty('--crown-x', pct(layout.crownX));
  s.setProperty('--crown-y', pct(layout.crownY));
  s.setProperty('--crown-w', pct(layout.crownW));
  s.setProperty('--crown-h', pct(layout.crownH));
  s.setProperty('--royal-x', pct(layout.royalX));
  s.setProperty('--royal-y', pct(layout.royalY));
  s.setProperty('--royal-w', pct(layout.royalW));
  s.setProperty('--royal-h', pct(layout.royalH));
  s.setProperty('--helmet-x', pct(layout.helmetX));
  s.setProperty('--helmet-y', pct(layout.helmetY));
  s.setProperty('--helmet-w', pct(layout.helmetW));
  s.setProperty('--helmet-h', pct(layout.helmetH));
  s.setProperty('--hood-x', pct(layout.hoodX));
  s.setProperty('--hood-y', pct(layout.hoodY));
  s.setProperty('--hood-w', pct(layout.hoodW));
  s.setProperty('--hood-h', pct(layout.hoodH));
  s.setProperty('--hood-top', pct(layout.hoodTop));
  s.setProperty('--hood-shift', pct(layout.hoodShift));
  s.setProperty('--cape-x', pct(layout.capeX));
  s.setProperty('--cape-top', pct(layout.capeTop));
  s.setProperty('--cape-w', pct(layout.capeW));
  s.setProperty('--wings-top', pct(layout.wingsTop));
  s.setProperty('--wings-x', pct(layout.wingsX));
  s.setProperty('--wings-w', pct(layout.wingsW));
  s.setProperty('--suit-img-top', pct(layout.imgTop));
  return layout;
}
