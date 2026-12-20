import type { CharacterId } from '../../core/types';

// 原图中的方形头像区域，按左、上、边长百分比记录。已有近景保留原构图。
export const FRAMES: Partial<Record<CharacterId, [number,number,number]>> = {
  volt:[26,23,74], sprout:[17,5,83], ink:[16,14,84], tieshan:[6,5,87],
  erlang:[4,5,86], nezha:[17,0,83], bailong:[16,8,84],
  jingwei:[31,0,69], kui:[29,0,71], luwu:[53,12,47], bifang:[55,0,45],
  bo:[43,0,57], huan:[35,10,65], luoyu:[42,26,58],
  tuantuan:[12,0,82], paopao:[13,0,78], tangtang:[27,0,73], dou:[17,0,77],
  bao:[14,0,79], shark:[20,0,76], falcon:[21,0,78], zero:[14,0,78],
  dream:[22,0,73], fang:[23,0,71], stripe:[17,0,77], jade:[23,0,75],
  pixiu:[12,10,82], qilin:[11,8,80], baize:[15,12,78], jiuwei:[14,15,77],
  suanni:[8,6,83], xiezhi:[9,9,79], diting:[14,6,81], yinglong:[18,11,77],
  otter:[9,0,88], pearl:[7,0,91], penguin:[9,0,89], crab:[12,10,83],
  azure:[27,0,73], vermilion:[32,0,68], basalt:[43,15,57], emperor:[28,0,72],
};

export function portraitStyle(id: CharacterId) {
  const frame = FRAMES[id];
  if (!frame) return { objectViewBox: 'none' };
  const [x,y,size] = frame;
  return { objectViewBox: `inset(${y}% ${100-x-size}% ${100-y-size}% ${x}%)` };
}
