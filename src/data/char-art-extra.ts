// 44 位扩展英雄与预设装扮立绘（FEAT_ROSTER_EXTRA 开启时打入）。
export const extraCharArtwork = import.meta.glob<string>(
  [
    '../assets/chars/*.webp',
    '../assets/chars/presets/*.webp',
    '!../assets/chars/{blaze,frost,volt,titan,sprout,nova,tide,breeze,dune,ink,chime,luna}-*.webp',
  ],
  { eager: true, import: 'default' },
);
