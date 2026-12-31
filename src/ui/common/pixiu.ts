import { levelOf, shelfFor } from '../../core/progression/collection';

export const PALETTE = [
  ['金黄',0xffc331], ['翡翠绿',0x15cb84], ['冰蓝',0x63dfff], ['紫晶',0xa364f2],
  ['赤金',0xff5631], ['月白',0xdfeafa], ['深海蓝',0x305dc7], ['桃粉',0xff85b2],
  ['松石绿',0x21bcb4], ['极光紫',0x8840ed], ['珊瑚红',0xfd515d], ['湖蓝',0x229aea],
  ['琥珀黄',0xe99516], ['葡萄紫',0x852ba7], ['薄荷绿',0x89fac3], ['宝石蓝',0x4844ba],
  ['蜜橙',0xff8024], ['孔雀绿',0x05876d], ['墨玉黑',0x343044], ['闪亮白金',0xfff4cf],
] as const;

export function pixiuLevel(key: string) {
  const hero = shelfFor(key).heroes.pixiu;
  return hero && !hero.original ? levelOf(hero.xp) : 1;
}

// 只给金黄区域上色，保留暗部线条、红绳、眼睛与铜钱。
export function paintPixiu(img: HTMLImageElement, level: number) {
  const tone = PALETTE[level - 1]?.[1];
  const src = img.src;
  img.onload = null;
  if (!tone || level === 1) return;
  const paint = () => {
    img.onload = null;
    if (img.src !== src || !img.naturalWidth) return;
    const canvas = document.createElement('canvas');
    const w = canvas.width = img.naturalWidth;
    const h = canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img,0,0);
    const pixels = ctx.getImageData(0,0,w,h);
    const d = pixels.data;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i+1], b = d[i+2];
      if (!d[i+3] || r < g || g < b || r-b < 35) continue;
      const hue = (g-b)/(r-b);
      if (hue < .48 || hue > .91) continue;
      const x = (i/4 % w)/w, y = i/4/w/h;
      if (x > .57 && y > .51 && y < .83 && hue < .64) continue;
      const alpha = Math.min(1,(hue-.48)*8,(r-b-35)/35);
      for (let k = 0; k < 3; k++) {
        const target = (tone >> (16-8*k)) & 255;
        d[i+k] += alpha * (b + target*(r-b)/255 - d[i+k]);
      }
    }
    ctx.putImageData(pixels,0,0);
    img.src = canvas.toDataURL('image/webp',.93);
  };
  if (img.complete) paint();
  else img.onload = paint;
}
