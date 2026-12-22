// 12 位原创基础英雄立绘（L0 底座必含）。
export const baseCharArtwork = import.meta.glob<string>(
  '../assets/chars/{blaze,frost,volt,titan,sprout,nova,tide,breeze,dune,ink,chime,luna}-*.webp',
  { eager: true, import: 'default' },
);
