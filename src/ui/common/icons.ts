// 32 × 32 精工星盘双层徽章 SVG 图标库；纯离线内联，沿用 currentColor，禁用 <defs>/url(#id)。
// 四层矢量语法：1) 体积底填(.16~.24) 2) 焦面强调(.34~.48) 3) 主结构描边(2.15) 4) 内刻微饰与星芒点睛。
const NS = 'http://www.w3.org/2000/svg';

type CommonAttr = {
  fill?: string;
  stroke?: string;
  opacity?: string;
  sw?: string;
  transform?: string;
};

type ShapeDef =
  | ({ tag: 'path'; d: string } & CommonAttr)
  | ({ tag: 'circle'; cx: string; cy: string; r: string } & CommonAttr)
  | ({ tag: 'ellipse'; cx: string; cy: string; rx: string; ry: string } & CommonAttr)
  | ({ tag: 'rect'; x: string; y: string; width: string; height: string; rx?: string; ry?: string } & CommonAttr)
  | ({ tag: 'line'; x1: string; y1: string; x2: string; y2: string } & CommonAttr)
  | ({ tag: 'polygon'; points: string } & CommonAttr);

const BASE_ICONS = {
  /* ==================== 既有 24 枚核心图标（32×32 精工重绘） ==================== */
  moonStar: [
    { tag: 'path', d: 'M24.2 19.8A10.2 10.2 0 0 1 11.4 7a10.2 10.2 0 1 0 12.8 12.8Z', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'path', d: 'M13 21.8a7.4 7.4 0 0 1-3.2-9.6A7.6 7.6 0 0 0 17 22.8c-1.4.1-2.8-.2-4-1Z', fill: 'currentColor', stroke: 'none', opacity: '.3' },
    { tag: 'path', d: 'M24.2 19.8A10.2 10.2 0 0 1 11.4 7a10.2 10.2 0 1 0 12.8 12.8Z' },
    { tag: 'path', d: 'M22.5 5l1.1 3.1 3.1 1.1-3.1 1.1-1.1 3.1-1.1-3.1-3.1-1.1 3.1-1.1Z', fill: 'currentColor', stroke: 'none', opacity: '.94' },
    { tag: 'circle', cx: '27.6', cy: '14.5', r: '1.1', fill: 'currentColor', stroke: 'none', opacity: '.72' },
    { tag: 'circle', cx: '16.8', cy: '5.6', r: '.9', fill: 'currentColor', stroke: 'none', opacity: '.62' },
  ],
  sun: [
    { tag: 'circle', cx: '16', cy: '16', r: '8.6', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'circle', cx: '16', cy: '16', r: '5.4', fill: 'currentColor', stroke: 'none', opacity: '.36' },
    { tag: 'circle', cx: '16', cy: '16', r: '5.6' },
    { tag: 'path', d: 'M16 3.2v3.6M16 25.2v3.6M3.2 16h3.6M25.2 16h3.6', sw: '2.2' },
    { tag: 'path', d: 'M7 7l2.2 2.2M22.8 22.8L25 25M7 25l2.2-2.2M22.8 9.2L25 7', sw: '1.7', opacity: '.82' },
    { tag: 'circle', cx: '14.2', cy: '14.2', r: '1.2', fill: 'currentColor', stroke: 'none', opacity: '.55' },
  ],
  sunsetCloud: [
    { tag: 'path', d: 'M9 20a7 7 0 0 1 14 0Z', fill: 'currentColor', stroke: 'none', opacity: '.28' },
    { tag: 'path', d: 'M11.6 20a4.4 4.4 0 0 1 8.8 0Z', fill: 'currentColor', stroke: 'none', opacity: '.36' },
    { tag: 'path', d: 'M9 20a7 7 0 0 1 14 0' },
    { tag: 'path', d: 'M4 20.5h24' },
    { tag: 'path', d: 'M7.5 24.5h17M11.5 28h9', sw: '1.7', opacity: '.72' },
    { tag: 'path', d: 'M16 4.8v3.4M6.6 10.2l2.6 2.2M25.4 10.2l-2.6 2.2', sw: '1.7', opacity: '.84' },
    { tag: 'path', d: 'M20.5 16.5h4.2a2.6 2.6 0 0 0-2.6-2.5 2.9 2.9 0 0 0-2.4 1.2', sw: '1.5', opacity: '.88' },
  ],
  trophy: [
    { tag: 'path', d: 'M9.5 5h13v8a6.5 6.5 0 0 1-13 0Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M9.5 5h13v3.5h-13Z', fill: 'currentColor', stroke: 'none', opacity: '.36' },
    { tag: 'rect', x: '10', y: '25', width: '12', height: '3.2', rx: '1.4', fill: 'currentColor', stroke: 'none', opacity: '.32' },
    { tag: 'path', d: 'M9.5 5h13v8a6.5 6.5 0 0 1-13 0ZM16 19.5v5.2M10 28.2h12M12.2 25h7.6' },
    { tag: 'path', d: 'M9.5 7.5H5.2v2.4a5.2 5.2 0 0 0 4.8 5.2M22.5 7.5h4.3v2.4a5.2 5.2 0 0 1-4.8 5.2', sw: '1.8', opacity: '.85' },
    { tag: 'path', d: 'M16 9l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z', fill: 'currentColor', stroke: 'none', opacity: '.88' },
  ],
  music: [
    { tag: 'path', d: 'M12.5 8.5l13-3v4.2l-13 3Z', fill: 'currentColor', stroke: 'none', opacity: '.36' },
    { tag: 'ellipse', cx: '8.8', cy: '23.8', rx: '3.8', ry: '2.9', fill: 'currentColor', stroke: 'none', opacity: '.34', transform: 'rotate(-16 8.8 23.8)' },
    { tag: 'ellipse', cx: '21.8', cy: '20.8', rx: '3.8', ry: '2.9', fill: 'currentColor', stroke: 'none', opacity: '.34', transform: 'rotate(-16 21.8 20.8)' },
    { tag: 'path', d: 'M12.5 23.2V8.2l13-3v15' },
    { tag: 'line', x1: '12.5', y1: '12.4', x2: '25.5', y2: '9.4', sw: '1.6', opacity: '.86' },
    { tag: 'ellipse', cx: '8.8', cy: '23.8', rx: '3.8', ry: '2.9', transform: 'rotate(-16 8.8 23.8)' },
    { tag: 'ellipse', cx: '21.8', cy: '20.8', rx: '3.8', ry: '2.9', transform: 'rotate(-16 21.8 20.8)' },
    { tag: 'circle', cx: '27.4', cy: '11.4', r: '1.1', fill: 'currentColor', stroke: 'none', opacity: '.72' },
  ],
  volumeOn: [
    { tag: 'path', d: 'M4.5 12.2h5.2l6.8-6.4v20.4l-6.8-6.4H4.5Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M4.5 12.2h5.2v7.6H4.5Z', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'path', d: 'M4.5 12.2h5.2l6.8-6.4v20.4l-6.8-6.4H4.5Z' },
    { tag: 'path', d: 'M20.6 11.4a6.4 6.4 0 0 1 0 9.2', sw: '2.1', opacity: '.92' },
    { tag: 'path', d: 'M24.2 7.8a11.4 11.4 0 0 1 0 16.4', sw: '1.8', opacity: '.78' },
    { tag: 'line', x1: '9.7', y1: '12.2', x2: '9.7', y2: '19.8', sw: '1.5', opacity: '.62' },
  ],
  volumeOff: [
    { tag: 'path', d: 'M4.5 12.2h5.2l6.8-6.4v20.4l-6.8-6.4H4.5Z', fill: 'currentColor', stroke: 'none', opacity: '.16' },
    { tag: 'path', d: 'M4.5 12.2h5.2l6.8-6.4v20.4l-6.8-6.4H4.5Z' },
    { tag: 'path', d: 'M20.5 12.4l7.2 7.2M27.7 12.4l-7.2 7.2', sw: '2.35' },
    { tag: 'line', x1: '9.7', y1: '12.2', x2: '9.7', y2: '19.8', sw: '1.4', opacity: '.55' },
  ],
  fullscreen: [
    { tag: 'rect', x: '8.5', y: '8.5', width: '15', height: '15', rx: '2.5', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'path', d: 'M4.8 11.6V4.8h6.8M20.4 4.8h6.8v6.8M27.2 20.4v6.8h-6.8M11.6 27.2H4.8v-6.8' },
    { tag: 'path', d: 'M5.6 5.6l5 5M26.4 5.6l-5 5M26.4 26.4l-5-5M5.6 26.4l5-5', sw: '1.5', opacity: '.72' },
    { tag: 'circle', cx: '16', cy: '16', r: '1.3', fill: 'currentColor', stroke: 'none', opacity: '.62' },
  ],
  arrowLeft: [
    { tag: 'path', d: 'M13.6 7.4L5 16l8.6 8.6', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M13.6 7.4L5 16l8.6 8.6M5.8 16H27', sw: '2.4' },
    { tag: 'path', d: 'M22 12.5L18.5 16l3.5 3.5', sw: '1.4', opacity: '.42' },
  ],
  swords: [
    { tag: 'polygon', points: '5.2,5.2 10,6.4 21.6,18 18,21.6 6.4,10', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'polygon', points: '26.8,5.2 22,6.4 10.4,18 14,21.6 25.6,10', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M5.2 5.2l4.8 1.2 11.8 11.8M5.2 5.2l1.2 4.8 11.8 11.8' },
    { tag: 'path', d: 'M26.8 5.2l-4.8 1.2L10.2 18.2M26.8 5.2l-1.2 4.8L13.8 21.8' },
    { tag: 'path', d: 'M16.2 24.4l8.2-8.2M22.4 22.4l3.8 3.8M15.8 24.4l-8.2-8.2M9.6 22.4l-3.8 3.8', sw: '2.15' },
    { tag: 'circle', cx: '5.2', cy: '26.8', r: '1.6', fill: 'currentColor', stroke: 'none', opacity: '.9' },
    { tag: 'circle', cx: '26.8', cy: '26.8', r: '1.6', fill: 'currentColor', stroke: 'none', opacity: '.9' },
  ],
  book: [
    { tag: 'path', d: 'M16 9.4C11.6 6 6.8 5.8 3.8 7.6v17c3-1.8 7.8-1.6 12.2 1.8 4.4-3.4 9.2-3.6 12.2-1.8v-17C25.2 5.8 20.4 6 16 9.4Z', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M16 9.4C11.6 6 6.8 5.8 3.8 7.6v17c3-1.8 7.8-1.6 12.2 1.8Z', fill: 'currentColor', stroke: 'none', opacity: '.12' },
    { tag: 'path', d: 'M16 9.4C11.6 6 6.8 5.8 3.8 7.6v17c3-1.8 7.8-1.6 12.2 1.8 4.4-3.4 9.2-3.6 12.2-1.8v-17C25.2 5.8 20.4 6 16 9.4ZM16 9.4v17' },
    { tag: 'path', d: 'M7.6 12.4c2.1-.6 3.9-.3 5.2.6M7.6 16.8c2.1-.6 3.9-.3 5.2.6M19.2 13c1.3-.9 3.1-1.2 5.2-.6M19.2 17.4c1.3-.9 3.1-1.2 5.2-.6', sw: '1.4', opacity: '.72' },
    { tag: 'path', d: 'M21.4 6.8v7l1.9-1.3 1.9 1.3V7.2', fill: 'currentColor', stroke: 'none', opacity: '.44' },
  ],
  userPick: [
    { tag: 'circle', cx: '12.6', cy: '10.6', r: '4.8', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M4.2 25.4c1.1-5.2 4.8-7.8 9.2-7.8 2.2 0 4.2.7 5.7 2', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'circle', cx: '12.6', cy: '10.6', r: '4.8' },
    { tag: 'path', d: 'M4.2 25.4c1.1-5.2 4.8-7.8 9.2-7.8 1.5 0 2.9.3 4.2.9' },
    { tag: 'path', d: 'M19.5 18.8h8.2l-2.3-2.3M27.7 23.6h-8.2l2.3 2.3', sw: '1.9', opacity: '.94' },
  ],
  dice: [
    { tag: 'rect', x: '4.8', y: '4.8', width: '22.4', height: '22.4', rx: '5.2', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M10 4.8h12a5.2 5.2 0 0 1 5.2 5.2v2.4L4.8 16.4V10A5.2 5.2 0 0 1 10 4.8Z', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'rect', x: '4.8', y: '4.8', width: '22.4', height: '22.4', rx: '5.2' },
    { tag: 'circle', cx: '10.6', cy: '10.6', r: '1.7', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '21.4', cy: '10.6', r: '1.7', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '16', cy: '16', r: '1.8', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '10.6', cy: '21.4', r: '1.7', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '21.4', cy: '21.4', r: '1.7', fill: 'currentColor', stroke: 'none' },
  ],
  plus: [
    { tag: 'circle', cx: '16', cy: '16', r: '11.4', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'circle', cx: '16', cy: '16', r: '11.4', sw: '1.6', opacity: '.62' },
    { tag: 'path', d: 'M16 9.2v13.6M9.2 16h13.6', sw: '2.55' },
  ],
  check: [
    { tag: 'circle', cx: '16', cy: '16', r: '11.6', fill: 'currentColor', stroke: 'none', opacity: '.16' },
    { tag: 'path', d: 'M7.4 16.6l6 6L24.8 9.8', sw: '3' },
  ],
  cross: [
    { tag: 'circle', cx: '16', cy: '16', r: '11.2', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'path', d: 'M9 9l14 14M23 9L9 23', sw: '2.9' },
  ],
  replay: [
    { tag: 'circle', cx: '16', cy: '16', r: '10.4', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'path', d: 'M6.4 13.8a10 10 0 1 1 1.6 8.4', sw: '2.25' },
    { tag: 'path', d: 'M6.4 6.6v7.2h7.2', sw: '2.25' },
    { tag: 'circle', cx: '16', cy: '16', r: '2.2', fill: 'currentColor', stroke: 'none', opacity: '.72' },
  ],
  pause: [
    { tag: 'rect', x: '7.4', y: '6.2', width: '6.2', height: '19.6', rx: '2.8', fill: 'currentColor', stroke: 'none', opacity: '.28' },
    { tag: 'rect', x: '18.4', y: '6.2', width: '6.2', height: '19.6', rx: '2.8', fill: 'currentColor', stroke: 'none', opacity: '.28' },
    { tag: 'rect', x: '7.4', y: '6.2', width: '6.2', height: '19.6', rx: '2.8' },
    { tag: 'rect', x: '18.4', y: '6.2', width: '6.2', height: '19.6', rx: '2.8' },
    { tag: 'line', x1: '10.5', y1: '10.5', x2: '10.5', y2: '21.5', sw: '1.3', opacity: '.48' },
    { tag: 'line', x1: '21.5', y1: '10.5', x2: '21.5', y2: '21.5', sw: '1.3', opacity: '.48' },
  ],
  clock: [
    { tag: 'circle', cx: '16', cy: '17.2', r: '10.4', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'path', d: 'M16 17.2V9.8a7.4 7.4 0 0 1 6.4 3.7Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'circle', cx: '16', cy: '17.2', r: '10.4' },
    { tag: 'path', d: 'M12.2 3.8h7.6M16 3.8v3', sw: '2.1' },
    { tag: 'path', d: 'M16 11.4v6l4.2 2.6', sw: '2.25' },
    { tag: 'circle', cx: '16', cy: '17.2', r: '1.3', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '16', cy: '9.4', r: '.8', fill: 'currentColor', stroke: 'none', opacity: '.62' },
    { tag: 'circle', cx: '23.8', cy: '17.2', r: '.8', fill: 'currentColor', stroke: 'none', opacity: '.62' },
    { tag: 'circle', cx: '16', cy: '25', r: '.8', fill: 'currentColor', stroke: 'none', opacity: '.62' },
    { tag: 'circle', cx: '8.2', cy: '17.2', r: '.8', fill: 'currentColor', stroke: 'none', opacity: '.62' },
  ],
  shield: [
    { tag: 'path', d: 'M16 3.6l10 3.8v7.6c0 6.6-4.2 11.2-10 13.6-5.8-2.4-10-7-10-13.6V7.4Z', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'path', d: 'M16 3.6l10 3.8v7.6c0 6.6-4.2 11.2-10 13.6Z', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M16 3.6l10 3.8v7.6c0 6.6-4.2 11.2-10 13.6-5.8-2.4-10-7-10-13.6V7.4Z' },
    { tag: 'path', d: 'M11.6 15.8l3.1 3.1 6-6.2', sw: '2.25' },
    { tag: 'path', d: 'M16 6.8l7.2 2.7', sw: '1.35', opacity: '.48' },
  ],
  bolt: [
    { tag: 'polygon', points: '18.6,3.4 6.6,17.8 14.8,17.8 13.2,28.6 25.4,14.2 17.2,14.2', fill: 'currentColor', stroke: 'none', opacity: '.28' },
    { tag: 'polygon', points: '17.2,8.4 10.6,16.4 15.8,16.4 14.8,23.2 21.4,15.2 16.2,15.2', fill: 'currentColor', stroke: 'none', opacity: '.32' },
    { tag: 'polygon', points: '18.6,3.4 6.6,17.8 14.8,17.8 13.2,28.6 25.4,14.2 17.2,14.2' },
    { tag: 'path', d: 'M24 5.5l.6 1.5 1.5.6-1.5.6-.6 1.5-.6-1.5-1.5-.6 1.5-.6Z', fill: 'currentColor', stroke: 'none', opacity: '.82' },
    { tag: 'circle', cx: '7.4', cy: '25.2', r: '1.1', fill: 'currentColor', stroke: 'none', opacity: '.66' },
  ],
  crown: [
    { tag: 'path', d: 'M4.8 22.8L6.6 10l6.2 5.4L16 7.8l3.2 7.6L25.4 10l1.8 12.8Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'rect', x: '6', y: '23', width: '20', height: '3.6', rx: '1.4', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'path', d: 'M4.8 22.8L6.6 10l6.2 5.4L16 7.8l3.2 7.6L25.4 10l1.8 12.8ZM6.2 26.6h19.6' },
    { tag: 'circle', cx: '16', cy: '6.2', r: '1.5', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '6.2', cy: '8.6', r: '1.2', fill: 'currentColor', stroke: 'none', opacity: '.86' },
    { tag: 'circle', cx: '25.8', cy: '8.6', r: '1.2', fill: 'currentColor', stroke: 'none', opacity: '.86' },
    { tag: 'circle', cx: '16', cy: '19.4', r: '1.5', fill: 'currentColor', stroke: 'none', opacity: '.8' },
  ],
  sparkle: [
    { tag: 'path', d: 'M16 3.2l3 9.8 9.8 3-9.8 3-3 9.8-3-9.8-9.8-3 9.8-3Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M16 9.8l1.7 4.5 4.5 1.7-4.5 1.7L16 22.2l-1.7-4.5L9.8 16l4.5-1.7Z', fill: 'currentColor', stroke: 'none', opacity: '.44' },
    { tag: 'path', d: 'M16 3.2l3 9.8 9.8 3-9.8 3-3 9.8-3-9.8-9.8-3 9.8-3Z' },
    { tag: 'circle', cx: '25.2', cy: '6.8', r: '1.3', fill: 'currentColor', stroke: 'none', opacity: '.85' },
    { tag: 'circle', cx: '6.8', cy: '25', r: '1', fill: 'currentColor', stroke: 'none', opacity: '.72' },
  ],
  keyboard: [
    { tag: 'rect', x: '3.2', y: '8', width: '25.6', height: '16', rx: '3.4', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'rect', x: '3.2', y: '8', width: '25.6', height: '16', rx: '3.4' },
    { tag: 'rect', x: '10.6', y: '18.6', width: '10.8', height: '2.4', rx: '1', fill: 'currentColor', stroke: 'none', opacity: '.52' },
    { tag: 'path', d: 'M7.4 12.6h2.2M12.2 12.6h2.2M17 12.6h2.2M21.8 12.6h2.6M7.4 16h2.2M12.2 16h2.2M17 16h2.2M21.8 16h2.6', sw: '1.85', opacity: '.9' },
  ],

  /* ==================== 新增 35 枚高自解释功能/主题/装扮图标 ==================== */
  soloDuel: [
    { tag: 'path', d: 'M16 4l3.2 4.2V20h-6.4V8.2Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M16 4v16', sw: '1.35', opacity: '.5' },
    { tag: 'path', d: 'M16 4l3.2 4.2V20h-6.4V8.2Z' },
    { tag: 'path', d: 'M10.2 20h11.6M16 20v6.2', sw: '2.25' },
    { tag: 'circle', cx: '16', cy: '27.4', r: '1.6', fill: 'currentColor', stroke: 'none', opacity: '.9' },
    { tag: 'path', d: 'M7.2 8.2l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z', fill: 'currentColor', stroke: 'none', opacity: '.88' },
    { tag: 'circle', cx: '24.8', cy: '11.4', r: '1.2', fill: 'currentColor', stroke: 'none', opacity: '.68' },
  ],
  chest: [
    { tag: 'path', d: 'M4.4 13.8a5.4 5.4 0 0 1 5.4-5.4h12.4a5.4 5.4 0 0 1 5.4 5.4v10.6a2.4 2.4 0 0 1-2.4 2.4H6.8a2.4 2.4 0 0 1-2.4-2.4Z', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'path', d: 'M4.4 13.8a5.4 5.4 0 0 1 5.4-5.4h12.4a5.4 5.4 0 0 1 5.4 5.4v1.8H4.4Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'rect', x: '13.2', y: '14', width: '5.6', height: '6.2', rx: '1.6', fill: 'currentColor', stroke: 'none', opacity: '.44' },
    { tag: 'path', d: 'M4.4 13.8a5.4 5.4 0 0 1 5.4-5.4h12.4a5.4 5.4 0 0 1 5.4 5.4v10.6a2.4 2.4 0 0 1-2.4 2.4H6.8a2.4 2.4 0 0 1-2.4-2.4Z' },
    { tag: 'path', d: 'M4.4 15.6h23.2M10.2 8.4v18.4M21.8 8.4v18.4', sw: '1.7', opacity: '.78' },
    { tag: 'rect', x: '13.2', y: '14', width: '5.6', height: '6.2', rx: '1.6', sw: '1.8' },
    { tag: 'path', d: 'M16 3l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7Z', fill: 'currentColor', stroke: 'none', opacity: '.88' },
  ],
  compass: [
    { tag: 'circle', cx: '16', cy: '16', r: '11.4', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'polygon', points: '21.6,10.4 17.8,17.8 14.2,14.2', fill: 'currentColor', stroke: 'none', opacity: '.46' },
    { tag: 'circle', cx: '16', cy: '16', r: '11.4' },
    { tag: 'polygon', points: '21.6,10.4 17.8,17.8 10.4,21.6 14.2,14.2', sw: '1.85' },
    { tag: 'circle', cx: '16', cy: '16', r: '1.4', fill: 'currentColor', stroke: 'none' },
    { tag: 'path', d: 'M16 4.6v2.2M16 25.2v2.2M4.6 16h2.2M25.2 16h2.2', sw: '1.5', opacity: '.74' },
  ],
  coopHands: [
    { tag: 'circle', cx: '11.6', cy: '16', r: '7.4', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'circle', cx: '20.4', cy: '16', r: '7.4', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M16 9.8a7.4 7.4 0 0 1 0 12.4 7.4 7.4 0 0 1 0-12.4Z', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'circle', cx: '11.6', cy: '16', r: '7.4' },
    { tag: 'circle', cx: '20.4', cy: '16', r: '7.4' },
    { tag: 'path', d: 'M16 12.2l1 2.8 2.8 1-2.8 1-1 2.8-1-2.8-2.8-1 2.8-1Z', fill: 'currentColor', stroke: 'none', opacity: '.94' },
  ],
  parentLock: [
    { tag: 'path', d: 'M16 3.6l10 3.8v7.6c0 6.6-4.2 11.2-10 13.6-5.8-2.4-10-7-10-13.6V7.4Z', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'rect', x: '11.4', y: '14.6', width: '9.2', height: '7.8', rx: '2', fill: 'currentColor', stroke: 'none', opacity: '.42' },
    { tag: 'path', d: 'M16 3.6l10 3.8v7.6c0 6.6-4.2 11.2-10 13.6-5.8-2.4-10-7-10-13.6V7.4Z' },
    { tag: 'path', d: 'M13.2 14.6v-2.2a2.8 2.8 0 0 1 5.6 0v2.2', sw: '1.85' },
    { tag: 'rect', x: '11.4', y: '14.6', width: '9.2', height: '7.8', rx: '2', sw: '1.8' },
    { tag: 'circle', cx: '16', cy: '18.2', r: '1.2', fill: 'currentColor', stroke: 'none' },
  ],
  dailyFlame: [
    { tag: 'path', d: 'M17 3.8c.4 3.4-1.2 5.4-1.2 5.4-.4-1.6-1.8-2.8-1.8-2.8-2.8 2.6-4.2 5.8-4.2 8.6a6.2 6.2 0 1 0 12.4 0c0-4.4-2.2-8.2-5.2-11.2Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M16 11.8c1.4 1.8 2.6 3.2 2.6 5a2.6 2.6 0 1 1-5.2 0c0-1.8 1.2-3.2 2.6-5Z', fill: 'currentColor', stroke: 'none', opacity: '.44' },
    { tag: 'path', d: 'M17 3.8c.4 3.4-1.2 5.4-1.2 5.4-.4-1.6-1.8-2.8-1.8-2.8-2.8 2.6-4.2 5.8-4.2 8.6a6.2 6.2 0 1 0 12.4 0c0-4.4-2.2-8.2-5.2-11.2Z' },
    { tag: 'path', d: 'M6 22.8c3 2.8 6.4 4.2 10 4.2s7-1.4 10-4.2', sw: '1.75', opacity: '.82' },
    { tag: 'circle', cx: '6', cy: '22.8', r: '1.5', fill: 'currentColor', stroke: 'none', opacity: '.86' },
    { tag: 'circle', cx: '16', cy: '27', r: '1.6', fill: 'currentColor', stroke: 'none', opacity: '.94' },
    { tag: 'circle', cx: '26', cy: '22.8', r: '1.5', fill: 'currentColor', stroke: 'none', opacity: '.86' },
  ],
  reviewLoop: [
    { tag: 'rect', x: '12', y: '11.2', width: '8', height: '9.6', rx: '1.8', fill: 'currentColor', stroke: 'none', opacity: '.26' },
    { tag: 'path', d: 'M5.6 14.2a10.6 10.6 0 0 1 18.6-5.2M26.4 17.8a10.6 10.6 0 0 1-18.6 5.2', sw: '2' },
    { tag: 'path', d: 'M24.8 4.8v4.6h-4.6M7.2 27.2v-4.6h4.6', sw: '1.9' },
    { tag: 'rect', x: '12', y: '11.2', width: '8', height: '9.6', rx: '1.8', sw: '1.7' },
    { tag: 'path', d: 'M14.2 14.6h3.6M14.2 17.6h2.6', sw: '1.4', opacity: '.84' },
  ],
  sliders: [
    { tag: 'circle', cx: '11.4', cy: '9.4', r: '3.2', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'circle', cx: '21.2', cy: '16', r: '3.2', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'circle', cx: '13.4', cy: '22.6', r: '3.2', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'path', d: 'M4.8 9.4h3.4M14.6 9.4h12.6M4.8 16H18M24.4 16h2.8M4.8 22.6h5.4M16.6 22.6h10.6', sw: '2' },
    { tag: 'circle', cx: '11.4', cy: '9.4', r: '3.2' },
    { tag: 'circle', cx: '21.2', cy: '16', r: '3.2' },
    { tag: 'circle', cx: '13.4', cy: '22.6', r: '3.2' },
  ],
  guestUser: [
    { tag: 'circle', cx: '13.4', cy: '10.8', r: '4.6', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M5.2 25.4c1.1-5 4.4-7.6 8.6-7.6 1.8 0 3.4.5 4.8 1.4', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'circle', cx: '13.4', cy: '10.8', r: '4.6' },
    { tag: 'path', d: 'M5.2 25.4c1.1-5 4.4-7.6 8.6-7.6 1.8 0 3.4.5 4.8 1.4' },
    { tag: 'path', d: 'M20.2 22.4h6.8M24.4 19.6l2.8 2.8-2.8 2.8', sw: '2' },
  ],
  medal: [
    { tag: 'circle', cx: '16', cy: '12.6', r: '7.8', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M11.6 19.4L9.2 28.4l6.8-3.4 6.8 3.4-2.4-9Z', fill: 'currentColor', stroke: 'none', opacity: '.32' },
    { tag: 'circle', cx: '16', cy: '12.6', r: '7.8' },
    { tag: 'path', d: 'M11.6 19.4L9.2 28.4l6.8-3.4 6.8 3.4-2.4-9' },
    { tag: 'path', d: 'M16 8.2l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.1Z', fill: 'currentColor', stroke: 'none', opacity: '.92' },
  ],
  levelUp: [
    { tag: 'polygon', points: '16,4.8 24.4,13.6 19.6,13.6 19.6,22.8 12.4,22.8 12.4,13.6 7.6,13.6', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M16 4.8l8.4 8.8h-4.8v9.2h-7.2v-9.2H7.6Z' },
    { tag: 'path', d: 'M10 26.8h12', sw: '2.1', opacity: '.82' },
    { tag: 'path', d: 'M24.8 4.4l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7Z', fill: 'currentColor', stroke: 'none', opacity: '.88' },
  ],
  wordBook: [
    { tag: 'rect', x: '6', y: '4.4', width: '20', height: '23.2', rx: '3.2', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M6 7.6a3.2 3.2 0 0 1 3.2-3.2h1.6v23.2H9.2A3.2 3.2 0 0 1 6 24.4Z', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'rect', x: '6', y: '4.4', width: '20', height: '23.2', rx: '3.2' },
    { tag: 'line', x1: '10.8', y1: '4.4', x2: '10.8', y2: '27.6', sw: '1.6', opacity: '.72' },
    { tag: 'path', d: 'M15 20.6l3.4-9.8 3.4 9.8M16.2 17.6h4.4', sw: '2' },
  ],
  quizDeck: [
    { tag: 'rect', x: '9.2', y: '4.6', width: '17.6', height: '20', rx: '2.8', fill: 'currentColor', stroke: 'none', opacity: '.14' },
    { tag: 'rect', x: '5.2', y: '8', width: '17.6', height: '19.4', rx: '2.8', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M9.8 6.4V5.8a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2h-1.2', sw: '1.7', opacity: '.74' },
    { tag: 'rect', x: '5.2', y: '8', width: '17.6', height: '19.4', rx: '2.8' },
    { tag: 'path', d: 'M9.2 14.4l2 2 3.6-3.8M17.2 14.8h2M9.2 21.4h9.6', sw: '1.8' },
  ],
  weeklyReport: [
    { tag: 'rect', x: '4.8', y: '7', width: '22.4', height: '20.4', rx: '3.2', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M4.8 10.2A3.2 3.2 0 0 1 8 7h16a3.2 3.2 0 0 1 3.2 3.2v3H4.8Z', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'rect', x: '4.8', y: '7', width: '22.4', height: '20.4', rx: '3.2' },
    { tag: 'path', d: 'M4.8 13.2h22.4M10.8 4.4v5.2M21.2 4.4v5.2', sw: '2' },
    { tag: 'rect', x: '9.4', y: '19.6', width: '2.8', height: '4.2', rx: '.8', fill: 'currentColor', stroke: 'none', opacity: '.82' },
    { tag: 'rect', x: '14.6', y: '16.6', width: '2.8', height: '7.2', rx: '.8', fill: 'currentColor', stroke: 'none', opacity: '.92' },
    { tag: 'rect', x: '19.8', y: '18.2', width: '2.8', height: '5.6', rx: '.8', fill: 'currentColor', stroke: 'none', opacity: '.86' },
  ],
  chartTrend: [
    { tag: 'polygon', points: '6.4,24.4 6.4,19.8 12.6,14.6 18.2,17.8 25.4,9.2 25.4,24.4', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M5.2 6v20.4h21.6', sw: '2' },
    { tag: 'path', d: 'M8.2 19.6l4.6-4.8 5.4 3 7.2-8.6', sw: '2.25' },
    { tag: 'path', d: 'M21 9.2h4.4v4.4', sw: '2' },
    { tag: 'circle', cx: '12.8', cy: '14.8', r: '1.6', fill: 'currentColor', stroke: 'none' },
    { tag: 'circle', cx: '18.2', cy: '17.8', r: '1.6', fill: 'currentColor', stroke: 'none' },
  ],
  cube3d: [
    { tag: 'polygon', points: '16,4 27,10.2 16,16.4 5,10.2', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'polygon', points: '5,10.2 16,16.4 16,28 5,21.8', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'polygon', points: '27,10.2 16,16.4 16,28 27,21.8', fill: 'currentColor', stroke: 'none', opacity: '.12' },
    { tag: 'polygon', points: '16,4 27,10.2 27,21.8 16,28 5,21.8 5,10.2' },
    { tag: 'path', d: 'M5 10.2l11 6.2 11-6.2M16 16.4V28', sw: '1.9' },
  ],
  motion: [
    { tag: 'ellipse', cx: '16', cy: '16', rx: '12.4', ry: '5.8', fill: 'currentColor', stroke: 'none', opacity: '.14', transform: 'rotate(-28 16 16)' },
    { tag: 'ellipse', cx: '16', cy: '16', rx: '12.4', ry: '5.8', sw: '1.8', opacity: '.82', transform: 'rotate(-28 16 16)' },
    { tag: 'ellipse', cx: '16', cy: '16', rx: '12.4', ry: '5.8', sw: '1.8', opacity: '.82', transform: 'rotate(28 16 16)' },
    { tag: 'path', d: 'M16 10.6l1.4 4 4 1.4-4 1.4-1.4 4-1.4-4-4-1.4 4-1.4Z', fill: 'currentColor', stroke: 'none', opacity: '.94' },
    { tag: 'circle', cx: '26.2', cy: '10.6', r: '1.5', fill: 'currentColor', stroke: 'none' },
  ],
  ecoLeaf: [
    { tag: 'path', d: 'M25.6 6.2C14.8 5.8 7 11.4 6.6 22.8c10.6.4 18.8-5.4 19-16.6Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M25.6 6.2C14.8 5.8 7 11.4 6.6 22.8c6-7 11.6-12 19-16.6Z', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M25.6 6.2C14.8 5.8 7 11.4 6.6 22.8c10.6.4 18.8-5.4 19-16.6Z' },
    { tag: 'path', d: 'M5.2 26.8C9 21 14 16.4 20.6 12', sw: '1.9' },
    { tag: 'path', d: 'M8.4 6.2l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7Z', fill: 'currentColor', stroke: 'none', opacity: '.78' },
  ],
  voiceSpeak: [
    { tag: 'path', d: 'M6 7h20a2.8 2.8 0 0 1 2.8 2.8v10.6A2.8 2.8 0 0 1 26 23.2H13.4l-5.6 4.4v-4.4H6a2.8 2.8 0 0 1-2.8-2.8V9.8A2.8 2.8 0 0 1 6 7Z', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'path', d: 'M6 7h20a2.8 2.8 0 0 1 2.8 2.8v10.6A2.8 2.8 0 0 1 26 23.2H13.4l-5.6 4.4v-4.4H6a2.8 2.8 0 0 1-2.8-2.8V9.8A2.8 2.8 0 0 1 6 7Z' },
    { tag: 'path', d: 'M10.4 13.4v3.4M14.4 11v8.2M18.4 12.6v5M22.4 14v2.2', sw: '2.1', opacity: '.92' },
  ],
  packageExport: [
    { tag: 'rect', x: '4.4', y: '11.2', width: '18.2', height: '16', rx: '2.8', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'path', d: 'M4.4 14A2.8 2.8 0 0 1 7.2 11.2h12.6a2.8 2.8 0 0 1 2.8 2.8v2H4.4Z', fill: 'currentColor', stroke: 'none', opacity: '.32' },
    { tag: 'path', d: 'M22.6 15.8v8.6a2.8 2.8 0 0 1-2.8 2.8H7.2a2.8 2.8 0 0 1-2.8-2.8V14a2.8 2.8 0 0 1 2.8-2.8h7.4' },
    { tag: 'path', d: 'M4.4 16h12M9.2 21.4h6.4', sw: '1.65', opacity: '.82' },
    { tag: 'path', d: 'M19.8 12.2l7.6-7.6M22.2 4.6h5.2v5.2', sw: '2.2' },
  ],
  tableCsv: [
    { tag: 'rect', x: '4.4', y: '6.4', width: '23.2', height: '19.2', rx: '2.8', fill: 'currentColor', stroke: 'none', opacity: '.16' },
    { tag: 'path', d: 'M4.4 9.2A2.8 2.8 0 0 1 7.2 6.4h17.6a2.8 2.8 0 0 1 2.8 2.8v3.6H4.4Z', fill: 'currentColor', stroke: 'none', opacity: '.38' },
    { tag: 'rect', x: '4.4', y: '6.4', width: '23.2', height: '19.2', rx: '2.8' },
    { tag: 'path', d: 'M4.4 12.8h23.2M4.4 19.2h23.2M12.2 6.4v19.2M19.8 12.8v12.8', sw: '1.7', opacity: '.86' },
  ],
  saveArchive: [
    { tag: 'path', d: 'M5.6 5.2h16.6l4.6 4.6v15a2.4 2.4 0 0 1-2.4 2.4H7.6a2.4 2.4 0 0 1-2.4-2.4V7.6a2.4 2.4 0 0 1 2.4-2.4Z', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'rect', x: '9.8', y: '5.2', width: '10.6', height: '6.4', rx: '1.2', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'path', d: 'M5.2 7.6a2.4 2.4 0 0 1 2.4-2.4h14.6l4.6 4.6v15a2.4 2.4 0 0 1-2.4 2.4H7.6a2.4 2.4 0 0 1-2.4-2.4Z' },
    { tag: 'path', d: 'M10 5.2v6.2h10.2V5.6', sw: '1.6' },
    { tag: 'rect', x: '9.6', y: '17.2', width: '12.8', height: '10', rx: '1.6', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'rect', x: '9.6', y: '17.2', width: '12.8', height: '10', rx: '1.6', sw: '1.75' },
  ],
  download: [
    { tag: 'path', d: 'M16 4.8v14.8M9.8 13.6L16 19.8l6.2-6.2', sw: '2.35' },
    { tag: 'path', d: 'M5.2 21.8v2.6a2.8 2.8 0 0 0 2.8 2.8h16a2.8 2.8 0 0 0 2.8-2.8v-2.6Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M5.2 20.6v3.6a2.8 2.8 0 0 0 2.8 2.8h16a2.8 2.8 0 0 0 2.8-2.8v-3.6' },
  ],
  upload: [
    { tag: 'path', d: 'M16 19.8V5M9.8 11.2L16 5l6.2 6.2', sw: '2.35' },
    { tag: 'path', d: 'M5.2 21.8v2.6a2.8 2.8 0 0 0 2.8 2.8h16a2.8 2.8 0 0 0 2.8-2.8v-2.6Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M5.2 20.6v3.6a2.8 2.8 0 0 0 2.8 2.8h16a2.8 2.8 0 0 0 2.8-2.8v-3.6' },
  ],
  historyRestore: [
    { tag: 'circle', cx: '16.6', cy: '16', r: '9.8', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'path', d: 'M7 13.2a10 10 0 1 1 .8 7.8', sw: '2.15' },
    { tag: 'path', d: 'M6.6 6.8v6.6h6.6', sw: '2.15' },
    { tag: 'path', d: 'M16.6 10.6V16l4 2.6', sw: '2.1' },
    { tag: 'circle', cx: '16.6', cy: '16', r: '1.2', fill: 'currentColor', stroke: 'none' },
  ],
  unlockKey: [
    { tag: 'circle', cx: '11', cy: '19.8', r: '6', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'circle', cx: '11', cy: '19.8', r: '2.2', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'circle', cx: '11', cy: '19.8', r: '6' },
    { tag: 'path', d: 'M15.4 15.4L26.2 4.6M21.8 9l3.6 3.6M18.6 12.2l2.8 2.8', sw: '2.25' },
  ],
  usersDuo: [
    { tag: 'circle', cx: '11.4', cy: '11', r: '4.4', fill: 'currentColor', stroke: 'none', opacity: '.26' },
    { tag: 'path', d: 'M4 25.4c1-4.8 4-7.2 7.4-7.2s6.4 2.4 7.4 7.2Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'circle', cx: '21.6', cy: '12.6', r: '3.5', fill: 'currentColor', stroke: 'none', opacity: '.16' },
    { tag: 'circle', cx: '11.4', cy: '11', r: '4.4' },
    { tag: 'path', d: 'M4 25.4c1-4.8 4-7.2 7.4-7.2s6.4 2.4 7.4 7.2' },
    { tag: 'circle', cx: '21.6', cy: '12.6', r: '3.5', sw: '1.9', opacity: '.88' },
    { tag: 'path', d: 'M20.6 18.8c3.6 0 6.2 2.2 7.2 6.4', sw: '1.9', opacity: '.88' },
  ],

  /* ==================== 4 枚限定主题专属图标 ==================== */
  snowflake: [
    { tag: 'circle', cx: '16', cy: '16', r: '5.4', fill: 'currentColor', stroke: 'none', opacity: '.2' },
    { tag: 'polygon', points: '16,11.6 19.8,13.8 19.8,18.2 16,20.4 12.2,18.2 12.2,13.8', fill: 'currentColor', stroke: 'none', opacity: '.32' },
    { tag: 'path', d: 'M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22', sw: '2' },
    { tag: 'path', d: 'M13.2 6.8L16 9l2.8-2.2M13.2 25.2L16 23l2.8 2.2M6.8 13.8l3.2-.6-.2-3.2M25.2 18.2l-3.2.6.2 3.2M6.8 18.2l3.2.6-.2 3.2M25.2 13.8l-3.2-.6.2-3.2', sw: '1.55', opacity: '.88' },
  ],
  wave: [
    { tag: 'path', d: 'M3.6 19.6c3.2 0 4.4-4.8 7.8-4.8s4.6 4.8 8 4.8 4.8-4.8 9-4.8v11H3.6Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M3.6 14.8c3.6 0 5-5.2 8.8-5.2s5 5.2 8.8 5.2c2.8 0 4.8-2 7.2-4.2', sw: '2.2' },
    { tag: 'path', d: 'M3.6 21.8c3.6 0 5-5.2 8.8-5.2s5 5.2 8.8 5.2c2.8 0 4.8-2 7.2-4.2', sw: '2.05', opacity: '.88' },
    { tag: 'circle', cx: '22', cy: '7.4', r: '1.4', fill: 'currentColor', stroke: 'none', opacity: '.78' },
    { tag: 'circle', cx: '26.6', cy: '6.2', r: '1', fill: 'currentColor', stroke: 'none', opacity: '.62' },
  ],
  scroll: [
    { tag: 'rect', x: '7.6', y: '8.2', width: '16.8', height: '15.6', rx: '1.8', fill: 'currentColor', stroke: 'none', opacity: '.18' },
    { tag: 'rect', x: '4.4', y: '5.4', width: '4.4', height: '21.2', rx: '2.2', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'rect', x: '23.2', y: '5.4', width: '4.4', height: '21.2', rx: '2.2', fill: 'currentColor', stroke: 'none', opacity: '.34' },
    { tag: 'rect', x: '4.4', y: '5.4', width: '4.4', height: '21.2', rx: '2.2', sw: '1.9' },
    { tag: 'rect', x: '23.2', y: '5.4', width: '4.4', height: '21.2', rx: '2.2', sw: '1.9' },
    { tag: 'path', d: 'M8.8 8.2h14.4M8.8 23.8h14.4', sw: '2' },
    { tag: 'path', d: 'M13 12.2v7.6M16 12.2v5.4M19 12.2v7.6', sw: '1.6', opacity: '.82' },
  ],
  planet: [
    { tag: 'circle', cx: '16', cy: '16', r: '7.4', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M10.4 18.6a6.4 6.4 0 0 0 11.4 0Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'circle', cx: '16', cy: '16', r: '7.4' },
    { tag: 'ellipse', cx: '16', cy: '16', rx: '13', ry: '4.4', sw: '1.95', transform: 'rotate(-20 16 16)' },
    { tag: 'circle', cx: '25.8', cy: '6.8', r: '1.5', fill: 'currentColor', stroke: 'none', opacity: '.9' },
    { tag: 'circle', cx: '6.8', cy: '24.8', r: '1', fill: 'currentColor', stroke: 'none', opacity: '.66' },
  ],

  /* ==================== 4 枚英雄装扮工坊专属图标 ==================== */
  costumeDino: [
    { tag: 'path', d: 'M7 22.8c0-6.2 3.2-11.2 9.4-11.6l1.4-4 2.8 2.2 2.4-2.4 1.2 4.6c1.6 1.4 2.4 3.4 2.4 5.8 0 3.2-2.2 5.4-5.8 5.4H12.2v3.6H7Z', fill: 'currentColor', stroke: 'none', opacity: '.22' },
    { tag: 'path', d: 'M7 22.8c0-6.2 3.2-11.2 9.4-11.6l1.4-4 2.8 2.2 2.4-2.4 1.2 4.6c1.6 1.4 2.4 3.4 2.4 5.8 0 3.2-2.2 5.4-5.8 5.4H12.2v3.6H7Z' },
    { tag: 'path', d: 'M10.4 17.6h3.2M10.4 20.6h2', sw: '1.4', opacity: '.58' },
    { tag: 'circle', cx: '21.2', cy: '15.8', r: '1.5', fill: 'currentColor', stroke: 'none' },
  ],
  costumePirate: [
    { tag: 'path', d: 'M4.2 22.6c4.2-6.2 7.8-13.2 11.8-13.2s7.6 7 11.8 13.2c-4.2 2.2-8 3-11.8 3s-7.6-.8-11.8-3Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M4.2 22.6c4.2-6.2 7.8-13.2 11.8-13.2s7.6 7 11.8 13.2c-4.2 2.2-8 3-11.8 3s-7.6-.8-11.8-3Z' },
    { tag: 'path', d: 'M16 14.8l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z', fill: 'currentColor', stroke: 'none', opacity: '.92' },
    { tag: 'path', d: 'M5.6 22.4c3.4-1.8 7-2.6 10.4-2.6s7 .8 10.4 2.6', sw: '1.4', opacity: '.58' },
  ],
  costumeWings: [
    { tag: 'path', d: 'M16 18.6c-2.6-6.2-7-10.2-12.4-10.8-.2 7 3.4 13.8 10.2 15.8Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M16 18.6c2.6-6.2 7-10.2 12.4-10.8.2 7-3.4 13.8-10.2 15.8Z', fill: 'currentColor', stroke: 'none', opacity: '.24' },
    { tag: 'path', d: 'M16 18.6c-2.6-6.2-7-10.2-12.4-10.8-.2 7 3.4 13.8 10.2 15.8M16 18.6c2.6-6.2 7-10.2 12.4-10.8.2 7-3.4 13.8-10.2 15.8' },
    { tag: 'path', d: 'M7.4 12.8c2.6 1.2 4.8 3 6.2 5.4M24.6 12.8c-2.6 1.2-4.8 3-6.2 5.4', sw: '1.5', opacity: '.82' },
    { tag: 'circle', cx: '16', cy: '21.8', r: '1.8', fill: 'currentColor', stroke: 'none', opacity: '.9' },
  ],
  costumePanda: [
    { tag: 'circle', cx: '8.2', cy: '9.6', r: '3.6', fill: 'currentColor', stroke: 'none', opacity: '.42' },
    { tag: 'circle', cx: '23.8', cy: '9.6', r: '3.6', fill: 'currentColor', stroke: 'none', opacity: '.42' },
    { tag: 'circle', cx: '16', cy: '17.6', r: '9.6', fill: 'currentColor', stroke: 'none', opacity: '.16' },
    { tag: 'circle', cx: '8.2', cy: '9.6', r: '3.6' },
    { tag: 'circle', cx: '23.8', cy: '9.6', r: '3.6' },
    { tag: 'circle', cx: '16', cy: '17.6', r: '9.6' },
    { tag: 'ellipse', cx: '12.2', cy: '16.6', rx: '2.2', ry: '2.6', fill: 'currentColor', stroke: 'none', opacity: '.66', transform: 'rotate(-15 12.2 16.6)' },
    { tag: 'ellipse', cx: '19.8', cy: '16.6', rx: '2.2', ry: '2.6', fill: 'currentColor', stroke: 'none', opacity: '.66', transform: 'rotate(15 19.8 16.6)' },
    { tag: 'path', d: 'M14.2 21.4c.6.8 1.2 1.1 1.8 1.1s1.2-.3 1.8-1.1', sw: '1.7' },
    { tag: 'circle', cx: '16', cy: '19.6', r: '1.1', fill: 'currentColor', stroke: 'none' },
  ],
} satisfies Record<string, ShapeDef[]>;

const ICONS: Record<string, ShapeDef[]> = BASE_ICONS;

export type IconName = keyof typeof BASE_ICONS | 'speaker';

export const ICON_NAMES: readonly IconName[] = [
  ...(Object.keys(BASE_ICONS) as (keyof typeof BASE_ICONS)[]),
  'speaker',
];

export function icon(name: IconName, size = 30): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'ui-icon');
  svg.setAttribute('data-icon', name);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2.15');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');

  const shapes = ICONS[name === 'speaker' ? 'volumeOn' : name] || ICONS.sparkle;
  for (let i = 0; i < shapes.length; i++) {
    const def = shapes[i];
    const el = document.createElementNS(NS, def.tag);
    if (def.tag === 'path') {
      el.setAttribute('d', def.d);
    } else if (def.tag === 'circle') {
      el.setAttribute('cx', def.cx);
      el.setAttribute('cy', def.cy);
      el.setAttribute('r', def.r);
    } else if (def.tag === 'ellipse') {
      el.setAttribute('cx', def.cx);
      el.setAttribute('cy', def.cy);
      el.setAttribute('rx', def.rx);
      el.setAttribute('ry', def.ry);
    } else if (def.tag === 'rect') {
      el.setAttribute('x', def.x);
      el.setAttribute('y', def.y);
      el.setAttribute('width', def.width);
      el.setAttribute('height', def.height);
      if (def.rx) el.setAttribute('rx', def.rx);
      if (def.ry) el.setAttribute('ry', def.ry);
    } else if (def.tag === 'line') {
      el.setAttribute('x1', def.x1);
      el.setAttribute('y1', def.y1);
      el.setAttribute('x2', def.x2);
      el.setAttribute('y2', def.y2);
    } else {
      el.setAttribute('points', def.points);
    }
    if (def.sw) el.setAttribute('stroke-width', def.sw);
    if (def.fill) el.setAttribute('fill', def.fill);
    if (def.stroke) el.setAttribute('stroke', def.stroke);
    if (def.opacity) el.setAttribute('opacity', def.opacity);
    if (def.transform) el.setAttribute('transform', def.transform);
    svg.appendChild(el);
  }
  return svg;
}

/** 标题顶部典藏星盘冠冕弧饰（纯离线内联 SVG） */
export function titleCrestSvg(): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 520 52');
  svg.setAttribute('width', '520');
  svg.setAttribute('height', '52');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'sc-title-crest');
  svg.innerHTML =
    '<path d="M40 34 C130 12, 200 10, 232 24 M480 34 C390 12, 320 10, 288 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".64"/>' +
    '<path d="M105 34 C165 20, 208 20, 236 28 M415 34 C355 20, 312 20, 284 28" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity=".4"/>' +
    '<circle cx="40" cy="34" r="3" fill="currentColor" opacity=".76"/>' +
    '<circle cx="480" cy="34" r="3" fill="currentColor" opacity=".76"/>' +
    '<circle cx="174" cy="24" r="1.8" fill="currentColor" opacity=".56"/>' +
    '<circle cx="346" cy="24" r="1.8" fill="currentColor" opacity=".56"/>' +
    '<circle cx="212" cy="23" r="2.8" fill="currentColor" opacity=".76"/>' +
    '<circle cx="308" cy="23" r="2.8" fill="currentColor" opacity=".76"/>' +
    '<path d="M260 3 L265.4 17.6 L280 23 L265.4 28.4 L260 43 L254.6 28.4 L240 23 L254.6 17.6 Z" fill="currentColor" opacity=".95"/>' +
    '<path d="M260 11 L263.2 19.8 L272 23 L263.2 26.2 L260 35 L256.8 26.2 L248 23 L256.8 19.8 Z" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".32"/>';
  return svg;
}

/**
 * 学院印记（V07 · docs/design/visual/visual-craft.md §四）：从星盘冠冕提取四角星、短弧与打开
 * 书页重组的原创 SVG。64 单位画布、约 3 单位笔画，currentColor 继承主题；
 * 32px 以下只保留星与书页。装饰图形不接收点击，读屏忽略。
 */
export function academyCrestSvg(px = 80): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  const detailed = px >= 32;
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('width', String(px));
  svg.setAttribute('height', String(px));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'academy-crest');
  const star =
    '<path d="M32 4 34.8 11.2 42 14 34.8 16.8 32 24 29.2 16.8 22 14 29.2 11.2 Z" fill="currentColor" opacity=".9"/>';
  const book =
    '<path d="M32 30c-5.6-4-11-4.4-14.6-2.6v20.4c3.6-1.8 9-1.4 14.6 2.6 5.6-4 11-4.4 14.6-2.6V27.4C43 25.6 37.6 26 32 30Z" fill="currentColor" opacity=".16"/>' +
    '<path d="M32 30c-5.6-4-11-4.4-14.6-2.6v20.4c3.6-1.8 9-1.4 14.6 2.6 5.6-4 11-4.4 14.6-2.6V27.4C43 25.6 37.6 26 32 30Zm0 0v20.4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/>';
  const arcs = detailed
    ? '<path d="M10 22c4.2-6.4 10-9 14.6-7.4M54 22c-4.2-6.4-10-9-14.6-7.4" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" opacity=".62"/>' +
      '<circle cx="10.8" cy="22.6" r="2.4" fill="currentColor" opacity=".7"/>' +
      '<circle cx="53.2" cy="22.6" r="2.4" fill="currentColor" opacity=".7"/>'
    : '';
  svg.innerHTML = arcs + star + book;
  return svg;
}

export type ElementKind =
  | 'fire' | 'ice' | 'thunder' | 'steel' | 'leaf' | 'star'
  | 'water' | 'wind' | 'sand' | 'ink' | 'chime' | 'moon'
  | 'staff' | 'rake' | 'beads' | 'dragon'
  | 'fan' | 'axe' | 'halberd' | 'lotus' | 'pebble' | 'drum' | 'claw' | 'plume' | 'dance' | 'horn' | 'echo' | 'surge';

const IMPACT_PALETTE: Record<ElementKind, { core: string; mid: string; outer: string }> = {
  fire: { core: '#fffbe0', mid: '#ffba42', outer: '#ff5126' },
  ice: { core: '#ffffff', mid: '#9ef2ff', outer: '#2fb8ff' },
  thunder: { core: '#ffffff', mid: '#fff080', outer: '#ffb81c' },
  steel: { core: '#f2fffd', mid: '#8ff7eb', outer: '#22b8aa' },
  leaf: { core: '#f8ffe6', mid: '#c6f56e', outer: '#4ea83b' },
  star: { core: '#fff8ff', mid: '#f3b7ff', outer: '#b965f5' },
  water: { core: '#f2fbff', mid: '#78d4ff', outer: '#1c78f2' },
  wind: { core: '#f2fff9', mid: '#8cffd8', outer: '#14b882' },
  sand: { core: '#fff9e6', mid: '#f3c677', outer: '#b87128' },
  ink: { core: '#fbf2ff', mid: '#d89cf2', outer: '#5b399c' },
  chime: { core: '#fffce8', mid: '#ffd86b', outer: '#e06438' },
  moon: { core: '#fffdf0', mid: '#a8dcff', outer: '#497be8' },
  staff: { core: '#fffbe6', mid: '#ffd24d', outer: '#e84820' },
  rake: { core: '#fff5f8', mid: '#ffb0c4', outer: '#d9577b' },
  beads: { core: '#f0fffc', mid: '#7ae8d8', outer: '#22877a' },
  dragon: { core: '#f5feff', mid: '#9eeaff', outer: '#2996c9' },
  fan: { core: '#f0fff6', mid: '#88f5be', outer: '#1f9e60' },
  axe: { core: '#fff6eb', mid: '#ffb278', outer: '#b84220' },
  pebble: { core: '#fff1c5', mid: '#dfab73', outer: '#904f42' },
  claw: { core: '#fff4da', mid: '#ffc565', outer: '#a65c30' },
  dance: { core: '#fff8e6', mid: '#ffe29b', outer: '#e25b49' },
  horn: { core: '#fff8e6', mid: '#fff2c9', outer: '#b78b4b' },
  echo: { core: '#fff8e6', mid: '#e2c3ff', outer: '#9770cd' },
  surge: { core: '#fff8e6', mid: '#abf6ff', outer: '#259fba' },
  plume: { core: '#fff4cd', mid: '#ff8756', outer: '#be3548' },
  drum: { core: '#efffff', mid: '#6bedde', outer: '#237c94' },
  lotus: { core: '#fffbe8', mid: '#ff9678', outer: '#e63946' },
  halberd: { core: '#f5fbff', mid: '#9cc8ff', outer: '#2f6de0' },
};

/** 兼容 Chrome 61 的 6 属性 SVG 受击爆裂纹章（替代 repeating-conic-gradient） */
export function impactBurstSvg(element: ElementKind): SVGSVGElement {
  const c = IMPACT_PALETTE[element];
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 140 140');
  svg.setAttribute('width', '140');
  svg.setAttribute('height', '140');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'bt-impact-svg');
  svg.innerHTML =
    `<circle cx="70" cy="70" r="46" fill="none" stroke="${c.outer}" stroke-width="5" opacity=".72"/>` +
    `<circle cx="70" cy="70" r="30" fill="none" stroke="${c.mid}" stroke-width="3" opacity=".88"/>` +
    `<path d="M70 4 L78 46 L116 24 L94 62 L136 70 L94 78 L116 116 L78 94 L70 136 L62 94 L24 116 L46 78 L4 70 L46 62 L24 24 L62 46 Z" fill="${c.mid}" opacity=".9"/>` +
    `<path d="M70 22 L76 54 L104 42 L86 64 L118 70 L86 76 L104 98 L76 86 L70 118 L64 86 L36 98 L54 76 L22 70 L54 64 L36 42 L64 54 Z" fill="${c.core}"/>`;
  return svg;
}

/** 6 属性专属 SVG 弹道核心（含高速拖尾与高光层，100% 兼容 Chrome 61） */
export function projectileSvg(element: ElementKind): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 110 64');
  svg.setAttribute('width', '110');
  svg.setAttribute('height', '64');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'bt-proj-svg');
  if (element === 'pebble') {
    svg.innerHTML = '<path d="M6 43 Q28 25 61 25L43 33Z" fill="#ffc784"/><path d="M58 30l12-15 22 2 10 15-16 12-23-3Z" fill="#aa7654" stroke="#ffdb99" stroke-width="4"/>';
  } else if (element === 'claw') {
    svg.innerHTML = '<path d="M8 30Q48 4 99 10L51 21ZM12 45Q57 17 105 22L56 34ZM22 56Q63 33 99 35L61 47Z" fill="#ffbe63" stroke="#a35b32" stroke-width="2"/>';
  } else if (element === 'dance') {
    svg.innerHTML = '<path d="M23 42l23-25 18 14-26 22z M58 31l18-19 14 10-19 22z" fill="#e25b49" stroke="#ffe29b" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'horn') {
    svg.innerHTML = '<path d="M7 42L101 14 68 41 49 37 28 46Z" fill="#b78b4b" stroke="#fff2c9" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'echo') {
    svg.innerHTML = '<path d="M18 41Q27 8 38 33T58 30T80 29T99 23" fill="none" stroke="#e2c3ff" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'surge') {
    svg.innerHTML = '<path d="M6 41Q30 17 46 29Q66 49 98 13Q94 49 64 48Q40 38 6 48Z" fill="#259fba" stroke="#abf6ff" stroke-width="5" stroke-linejoin="round"/>';
  } else if (element === 'plume') {
    svg.innerHTML = '<path d="M7 48Q26 8 100 14Q86 34 64 39L67 30L50 44Z" fill="#e6554e"/><path d="M9 51Q51 30 94 17" fill="none" stroke="#ffda98" stroke-width="4"/>';
  } else if (element === 'drum') {
    svg.innerHTML = '<path d="M24 12q32 20 0 40m24-44q40 24 0 48m24-46q37 22 0 44" fill="none" stroke="#70e8dc" stroke-width="7"/>';
  } else if (element === 'lotus') {
    svg.innerHTML = '<path d="M2 40 Q17 8 40 29 T78 27 Q61 52 38 37 T2 40Z" fill="#ec3c50"/>' +
      '<circle cx="82" cy="31" r="21" fill="none" stroke="#dc861e" stroke-width="9"/>' +
      '<circle cx="82" cy="30" r="22" fill="none" stroke="#fff09d" stroke-width="3"/>';
  } else if (element === 'fire') {
    svg.innerHTML =
      '<path d="M6 32 C28 16, 54 12, 92 22 C104 26, 108 32, 92 42 C54 52, 28 48, 6 32 Z" fill="#ff5a26" opacity=".82"/>' +
      '<path d="M24 32 C44 20, 66 18, 94 27 C102 30, 102 34, 94 37 C66 46, 44 44, 24 32 Z" fill="#ffbe3b"/>' +
      '<ellipse cx="80" cy="32" rx="14" ry="8" fill="#fffbe0"/>';
  } else if (element === 'ice') {
    svg.innerHTML =
      '<path d="M8 32 L54 16 L104 32 L54 48 Z" fill="#2fb8ff" opacity=".88"/>' +
      '<path d="M26 32 L58 21 L98 32 L58 43 Z" fill="#b8f4ff"/>' +
      '<path d="M46 32 L64 26 L92 32 L64 38 Z" fill="#ffffff"/>';
  } else if (element === 'thunder') {
    svg.innerHTML =
      '<path d="M6 34 L44 12 L40 28 L76 14 L64 32 L106 24 L56 54 L62 36 L26 48 Z" fill="#ffb81c" opacity=".9"/>' +
      '<path d="M18 33 L46 18 L43 30 L74 20 L65 33 L96 27 L59 48 L64 35 L32 43 Z" fill="#fffce0"/>';
  } else if (element === 'steel') {
    svg.innerHTML =
      '<path d="M56 6 C84 6, 102 18, 102 32 C102 46, 84 58, 56 58 C74 48, 82 40, 82 32 C82 24, 74 16, 56 6 Z" fill="#2ec4b6"/>' +
      '<path d="M36 12 C62 12, 82 20, 82 32 C82 44, 62 52, 36 52 C52 44, 60 38, 60 32 C60 26, 52 20, 36 12 Z" fill="#9ff9ef" opacity=".9"/>' +
      '<path d="M68 13 C86 16, 95 23, 95 32 C95 41, 86 48, 68 51" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>';
  } else if (element === 'leaf') {
    svg.innerHTML =
      '<path d="M12 42 C34 10, 74 8, 104 26 C80 54, 40 56, 12 42 Z" fill="#4eb842"/>' +
      '<path d="M24 39 C44 17, 74 16, 96 27 C76 46, 46 48, 24 39 Z" fill="#c7f56e"/>' +
      '<path d="M20 40 C48 33, 72 29, 96 27" fill="none" stroke="#f7ffe0" stroke-width="3" stroke-linecap="round"/>';
  } else if (element === 'water') {
    svg.innerHTML =
      '<path d="M8 38 C28 16, 56 8, 96 24 C106 28, 104 40, 88 46 C58 56, 28 52, 8 38 Z" fill="#2585ff" opacity=".86"/>' +
      '<path d="M22 36 C42 20, 66 16, 92 28 C98 31, 96 38, 86 41 C62 48, 38 46, 22 36 Z" fill="#7ad8ff"/>' +
      '<path d="M46 28 C62 23, 78 24, 90 31" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round"/>' +
      '<circle cx="28" cy="18" r="4" fill="#b8f0ff"/>' +
      '<circle cx="42" cy="52" r="3.5" fill="#9ee4ff"/>';
  } else if (element === 'wind') {
    svg.innerHTML =
      '<path d="M8 34 C34 14, 68 10, 104 26 C78 26, 52 30, 18 42 Z" fill="#18d69a" opacity=".88"/>' +
      '<path d="M16 44 C44 30, 74 28, 98 40 C72 48, 44 52, 16 44 Z" fill="#8effd9" opacity=".9"/>' +
      '<path d="M26 30 C52 20, 76 20, 96 27" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>';
  } else if (element === 'sand') {
    svg.innerHTML =
      '<circle cx="72" cy="32" r="21" fill="#b87128" opacity=".9"/>' +
      '<path d="M12 38 C34 38, 52 20, 74 16 C92 14, 98 28, 86 44 C68 54, 36 50, 12 38 Z" fill="#f3c677"/>' +
      '<circle cx="74" cy="32" r="9" fill="#fff7db"/>';
  } else if (element === 'ink') {
    svg.innerHTML =
      '<path d="M10 34 C36 18, 62 12, 92 22 C104 26, 104 38, 90 44 C62 52, 36 46, 10 34 Z" fill="#52338c" opacity=".92"/>' +
      '<path d="M28 33 C48 22, 68 20, 88 28 C94 31, 94 35, 86 38 C68 44, 48 42, 28 33 Z" fill="#df9ef5"/>' +
      '<circle cx="24" cy="18" r="4" fill="#c77dff"/>';
  } else if (element === 'chime') {
    svg.innerHTML =
      '<path d="M14 26 L66 18 L66 46 L14 38 Z" fill="#e0533c" opacity=".85"/>' +
      '<circle cx="68" cy="32" r="18" fill="#f29f24"/>' +
      '<circle cx="68" cy="32" r="10" fill="#fff4b8"/>' +
      '<path d="M88 16 C98 24, 98 40, 88 48 M96 10 C108 22, 108 42, 96 54" fill="none" stroke="#ffe17d" stroke-width="3.5" stroke-linecap="round"/>';
  } else if (element === 'moon') {
    svg.innerHTML =
      '<path d="M12 34 C36 28, 56 24, 78 24 L78 40 C56 40, 36 38, 12 34 Z" fill="#7cb8ff" opacity=".75"/>' +
      '<path d="M66 10 C88 12, 100 22, 100 32 C100 42, 88 52, 66 54 C78 46, 84 39, 84 32 C84 25, 78 18, 66 10 Z" fill="#ffe484"/>' +
      '<circle cx="72" cy="32" r="7" fill="#fffbe6"/>';
  } else if (element === 'staff') {
    svg.innerHTML =
      '<rect x="10" y="25" width="88" height="14" rx="7" fill="#d9381e"/>' +
      '<rect x="10" y="24" width="18" height="16" rx="5" fill="#ffd24d"/>' +
      '<rect x="80" y="24" width="18" height="16" rx="5" fill="#ffd24d"/>' +
      '<path d="M18 32 H92" stroke="#fff5b8" stroke-width="3" stroke-linecap="round"/>';
  } else if (element === 'rake') {
    svg.innerHTML =
      '<path d="M12 32 C34 14, 62 10, 96 20 C84 28, 84 36, 96 44 C62 54, 34 50, 12 32 Z" fill="#f07c98" opacity=".88"/>' +
      '<path d="M58 14 L98 20 M62 26 L102 32 M58 50 L98 44" stroke="#ffe0a3" stroke-width="4.5" stroke-linecap="round"/>';
  } else if (element === 'beads') {
    svg.innerHTML =
      '<path d="M14 32 C36 24, 60 22, 86 32 C60 42, 36 40, 14 32 Z" fill="#2a9d8f" opacity=".85"/>' +
      '<circle cx="42" cy="32" r="8" fill="#d98a36"/><circle cx="62" cy="32" r="9.5" fill="#f5b452"/><circle cx="84" cy="32" r="11" fill="#ffe09e"/>';
  } else if (element === 'dragon') {
    svg.innerHTML =
      '<path d="M8 38 C28 16, 56 14, 78 24 C90 28, 102 26, 106 32 C94 42, 72 48, 44 44 C26 42, 16 44, 8 38 Z" fill="#47b8e0" opacity=".9"/>' +
      '<path d="M22 36 C44 22, 68 22, 94 31 C76 40, 50 42, 22 36 Z" fill="#d8fbff"/>' +
      '<circle cx="82" cy="30" r="4" fill="#ffe17d"/>';
  } else if (element === 'fan') {
    svg.innerHTML =
      '<path d="M12 36 C36 10, 74 10, 102 30 C76 52, 36 52, 12 36 Z" fill="#28c47a" opacity=".9"/>' +
      '<path d="M22 35 C44 18, 72 18, 94 31 C74 45, 44 46, 22 35 Z" fill="#9effce"/>' +
      '<path d="M18 35 H94" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>';
  } else if (element === 'axe') {
    svg.innerHTML =
      '<path d="M14 28 H68 V36 H14 Z" fill="#8c5432"/>' +
      '<path d="M62 8 C90 10, 104 20, 104 32 C104 44, 90 54, 62 56 C72 44, 72 20, 62 8 Z" fill="#c95b36"/>' +
      '<path d="M74 14 C92 18, 98 25, 98 32 C98 39, 92 46, 74 50" fill="none" stroke="#ffe0a6" stroke-width="3.5" stroke-linecap="round"/>';
  } else if (element === 'halberd') {
    svg.innerHTML =
      '<path d="M8 32 L78 26 L106 32 L78 38 Z" fill="#4b8df8" opacity=".92"/>' +
      '<path d="M64 12 C74 20, 74 44, 64 52 C80 46, 86 38, 86 32 C86 26, 80 18, 64 12 Z" fill="#d6ecff"/>' +
      '<path d="M18 32 H98" stroke="#ffffff" stroke-width="3" stroke-linecap="round"/>';
  } else {
    svg.innerHTML =
      '<path d="M8 32 L54 22 L72 6 L78 24 L104 32 L78 40 L72 58 L54 42 Z" fill="#c77dff" opacity=".88"/>' +
      '<path d="M34 32 L60 25 L72 13 L77 26 L96 32 L77 38 L72 51 L60 39 Z" fill="#ffe6ff"/>' +
      '<circle cx="72" cy="32" r="7" fill="#ffffff"/>';
  }
  return svg;
}
