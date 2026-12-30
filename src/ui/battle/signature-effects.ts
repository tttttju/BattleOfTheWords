import { guardian } from '../../core/progression/guardians';
import { simpleFx } from '../common/legend';
// 画布使用 960 × 232 的逻辑坐标，P2 整层镜像；文字留在独立的 DOM 图层。
import type { CharacterDef } from '../../characters';
import { loadCharacterPreset } from '../../core/progression/custom-character';
import type { CharacterPresetId } from '../../data/character-presets';

type Brush = CanvasRenderingContext2D;
type Signature = CharacterDef['element'] | CharacterPresetId;
type Painting = (ctx: Brush, seconds: number) => void;

export const SUPER_HIT_MS = 1300;
export const SUPER_END_MS = SUPER_HIT_MS + 360;
const target = 750;
const tau = Math.PI * 2;
const phase = (time: number, start: number, span: number) => Math.max(0, Math.min(1, (time - start) / span));
const mix = (a: number, b: number, p: number) => a + (b - a) * p;

function sprite(shape: string, fill: string, edge: string, detail = '', height = 28) {
  const body = new Path2D(shape);
  const lines = detail ? new Path2D(detail) : null;
  return (c: Brush, x: number, y: number, scale = 1, angle = 0) => {
    c.save();
    c.translate(x, y); c.rotate(angle); c.scale(scale, scale);
    const sheen = c.createLinearGradient(-height, -height, height * .4, height);
    sheen.addColorStop(0, edge); sheen.addColorStop(.25, fill);
    sheen.addColorStop(.66, fill); sheen.addColorStop(1, '#273649');
    c.strokeStyle = '#293648'; c.lineWidth = 4; c.stroke(body);
    c.fillStyle = sheen; c.fill(body);
    c.strokeStyle = edge; c.lineWidth = 1.8; c.stroke(body);
    if (lines) { c.lineWidth = 1.4; c.stroke(lines); }
    c.restore();
  };
}

function line(c: Brush, points: number[][], color: string, width: number) {
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

function orbit(c: Brush, x: number, y: number, rx: number, ry: number, color: string, width: number, angle = 0, length = tau) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, angle, angle + length);
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}

function disc(c: Brush, x: number, y: number, radius: number, color: string | CanvasGradient) {
  c.beginPath(); c.arc(x, y, radius, 0, tau); c.fillStyle = color; c.fill();
}

const glove = sprite('M-35 -9 Q-45 -28 -25 -30 L-10 -25 Q0 -39 14 -31 Q36 -31 39 -9 Q46 13 23 22 L4 24 -9 17 -28 20Z', '#ee5338', '#ffe18d', 'M-27 -24L-17 16 M3 -25Q11 -16 11 -7 M17 -25Q26 -18 26 -10');
const crystal = sprite('M-48 0L-11 -11 50 0 -11 12Z', '#62d7ff', '#defaff', 'M-45 0L48 0 -10 -8');
const leaf = sprite('M-25 9Q-25 -21 27 -13Q19 21 -19 14Z', '#6dbb40', '#e2ff9c', 'M-22 12Q-5 6 22 -10 M-4 5L-6 -6');
const star = sprite('M0 -22L5 -6 23 0 6 5 0 22 -5 6 -22 0 -6 -5Z', '#ffd67b', '#fff2cc');
const curl = sprite('M-94 39Q-60 17 -45 -17Q-18 -79 31 -69Q68 -66 73 -31Q54 -54 35 -42Q9 -22 41 0Q67 15 91 -2Q76 41 35 46Q-22 55 -94 39Z', '#197dd2', '#b2f6ff', 'M-66 36Q-32 22 -17 -12Q0 -49 30 -54 M-16 37Q40 50 64 23', 68);
const scale = sprite('M-13 -9Q0 -20 14 -8L8 8 0 17 -10 8Z', '#bf7842', '#ffda88', 'M-8 -6L0 8 9 -5');
const drop = sprite('M-18 9Q-21 -4 -10 -10Q0 -16 22 -13Q12 -5 9 4Q0 19 -13 14Z', '#473368', '#eda7ef');
const coil = sprite('M-23 -18L8 -18 25 -8 25 8 8 18 -23 18Z', '#438885', '#d0fff1', 'M-14 -17V17 M-5 -17V17 M8 -15L18 -7 18 7 8 15');
const bell = sprite('M-22 14Q-20 -18 0 -22Q20 -18 22 14L27 20 -27 20Z', '#d6942c', '#fff0a8', 'M-18 8H18 M-6 -22Q0 -30 6 -22');
const crescent = sprite('M10 -28Q-24 -24 -24 0Q-24 24 10 28Q-6 16 -6 0Q-6 -16 10 -28Z', '#f4c85b', '#fff8d6', 'M-14 -10Q-18 0 -14 10');
const jingu = sprite('M-64 -9H64V9H-64Z', '#d63920', '#ffe384', 'M-44 -9V9 M44 -9V9 M-64 0H64');
const rakeHead = sprite('M-24 -12L10 -28L26 -24L16 -10L28 -4L16 4L26 18L10 28L-24 12Z', '#b88246', '#ffe4b0', 'M-16 0H18 M10 -22L22 -18 M10 22L22 18');
const spade = sprite('M-26 -8H6Q24 -26 30 0Q24 26 6 8H-26Z', '#d8a648', '#fff0b8', 'M-22 0H24');
const palmFan = sprite('M-34 0Q-14 -30 28 -18Q42 0 28 18Q-14 30 -34 0Z', '#28c47a', '#c8ffe2', 'M-30 0H28 M-6 -14L14 -8 M-6 14L14 8');
const bullAxe = sprite('M-16 -24Q20 -36 32 0Q20 36 -16 24Q-4 0 -16 -24Z', '#b8532e', '#ffe0a6', 'M-24 0H26 M6 -22Q16 0 6 22');
const triSpear = sprite('M-44 -5H14Q22 -24 30 -8L52 0L30 8Q22 24 14 5H-44Z', '#6da6ff', '#eef6ff', 'M-40 0H48');

const fire: Painting = (c, t) => {
  for (let i = 0; i < 3; i++) {
    const flight = phase(t, .12 + i * .29, .60);
    if (flight === 0 || t > 1.04 + i * .29) continue;
    const x = mix(208, target - 8 + i * 5, flight * flight);
    const y = [84, 155, 120][i] - Math.sin(Math.PI * flight) * 20;
    const size = .7 + .28 * i;
    for (let j = 0; j < 3; j++) {
      const dy = (j - 1) * 10;
      line(c, [[x - 115 * flight, y + dy * 2], [x - 45, y + dy], [x, y]], j === 1 ? '#ffe686' : '#ed6737', j === 1 ? 9 : 5);
    }
    glove(c, x, y, size, (i - 1) * .14);
    if (flight === 1) {
      for (let j = 0; j < 7; j++) {
        const a = j * tau / 7;
        line(c, [[x + 35 * Math.cos(a), y + 35 * Math.sin(a)], [x + (49 + i * 5) * Math.cos(a), y + (49 + i * 5) * Math.sin(a)]], '#ffcf68', 4);
      }
    }
  }
};

const ice: Painting = (c, t) => {
  for (let i = 0; i < 7; i++) {
    const p = phase(t, .08 + .095 * i, .65);
    if (!p) continue;
    const x = mix(210 - i * 8, target + (i - 3) * 14, p * p);
    const y = mix(160 - (i % 3) * 48, 90 + (i % 3) * 30, p);
    line(c, [[x - p * 114, y + 8], [x, y]], '#b5edff', 2);
    crystal(c, x, y, .65 + (i % 3) * .22, -.07);
  }
  const growth = phase(t, 1.13, .25);
  if (growth) for (let i = -2; i <= 2; i++) {
    crystal(c, target + i * 14, 219 - growth * (45 - Math.abs(i) * 8), (1.48 - Math.abs(i) * .26) * growth, -Math.PI / 2 + i * .24);
  }
};

const thunder: Painting = (c, t) => {
  const knots = [[220, 110], [332, 51], [383, 70], [470, 25], [577, 44], [650, 15], [745, 23]];
  const count = Math.min(knots.length, 2 + Math.floor(phase(t, 0, .7) * 5));
  line(c, knots.slice(0, count), '#f6ca56', 4);
  for (let i = 0; i < 3; i++) {
    const p = phase(t, .6 + .16 * i, .27);
    if (!p) continue;
    const x = target + (i - 1) * 58;
    const bolt = [[x - 12, 15], [x - 45, 76], [x - 13, 65], [x - 34, 112], [x + 7, 91], [x - 7, 32 + 170 * p]];
    line(c, bolt, 'rgba(255,194,39,.22)', 23); line(c, bolt, '#cc851f', 12); line(c, bolt, '#fff6ad', 5);
    line(c, [[x - 20, 100], [x + 26, 117], [x + 41, 154 * p]], '#ffe172', 3);
  }
};

const steel: Painting = (c, t) => {
  const p = phase(t, .64, .66);
  for (let i = 0; i < 3; i++) {
    const r = 20 + 8 * i + 6 * Math.sin(t * 8 + i);
    orbit(c, 247 + i * 26, 122, 10, r, '#a9f6e4', 4);
  }
  if (p) {
    const x = mix(280, target, p);
    line(c, [[242, 122], [x, 122]], '#326969', 29);
    line(c, [[242, 122], [x, 122]], '#a0fff3', 14);
    line(c, [[242, 122], [x, 122]], '#fff8ce', 4);
    coil(c, x, 122, 1.2);
    for (let i = 0; i < 3; i++) orbit(c, x - 23 - i * 31, 122, 8, 26 - i * 5, '#fff2ba', 3);
  }
  const hit = phase(t, 1.27, .26);
  if (hit) for (let i = 0; i < 3; i++) orbit(c, target + 13 * i, 122, 13 + 21 * hit, 18 + (35 + i * 16) * hit, '#a0fff0', 4);
};

const garden: Painting = (c, t) => {
  const p = phase(t, .04, 1.26);
  const x = mix(216, target, p);
  const y = 130 - 53 * Math.sin(p * tau);
  for (let i = 1; i <= 9; i++) {
    const lag = Math.max(0, p - i * .038);
    leaf(c, mix(216, target, lag), 130 - 53 * Math.sin(lag * tau), .6 - i * .035, lag * tau + i);
  }
  for (let i = 0; i < 4; i++) {
    const a = t * 10 + i * tau / 4;
    leaf(c, x + 25 * Math.cos(a), y + 25 * Math.sin(a), .95, a + .7);
  }
  const bloom = phase(t, 1.24, .21);
  if (bloom) {
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6;
      disc(c, target + 26 * bloom * Math.cos(a), 128 + 26 * bloom * Math.sin(a), 17 * bloom, '#fff0d1');
    }
    disc(c, target, 128, 12 * bloom, '#ffbf53');
  }
};

const stars: Painting = (c, t) => {
  const route = [[218, 117], [356, 48], [433, 145], [540, 63], [640, 111], [703, 38], [target, 135]];
  const step = phase(t, .05, 1.25) * (route.length - 1);
  const index = Math.min(route.length - 2, Math.floor(step));
  const u = step - index;
  const head = [mix(route[index][0], route[index + 1][0], u), mix(route[index][1], route[index + 1][1], u)];
  line(c, [...route.slice(0, index + 1), head], '#d5b1ff', 4);
  route.slice(0, index + 1).forEach(([x, y], i) => star(c, x, y, .44 + .1 * Math.sin(t * 5 + i), .15));
  star(c, head[0], head[1], 1 + phase(t, 1.23, .17), t * 2);
};

const paw = sprite(
  'M-16 10 Q0 -17 16 10 Q22 25 0 19 Q-22 25 -16 10Z '
  + 'M-16 -8a5 7 0 1 0 .1 0Z M-6 -19a5 7 0 1 0 .1 0Z M6 -19a5 7 0 1 0 .1 0Z M16 -8a5 7 0 1 0 .1 0Z',
  '#ffab91', '#fff1c7',
);
const starPaw: Painting = (c, t) => {
  const p = phase(t, .05, 1.25);
  const x = mix(218, target, p);
  const y = 130 - 66 * Math.sin(Math.PI * p);
  const burst = phase(t, SUPER_HIT_MS / 1000, .3);
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6 + t * 4;
    const radius = 44 + 58 * burst;
    star(c, x + radius * Math.cos(a), y + radius * Math.sin(a), .5, a);
  }
  paw(c, x, y, 1.4 + burst, .35 * Math.sin(t * 10));
};

const water: Painting = (c, t) => {
  const p = phase(t, .08, 1.22);
  const x = mix(220, target, p);
  for (let i = 2; i >= 0; i--) {
    const size = (.48 + p * .9) * (1 - .22 * i);
    curl(c, x - i * 70, 179 + i * 9 - 36 * p, size);
  }
  for (let i = 0; i < 11; i++) {
    const a = i * .64 + t * 3;
    disc(c, x + Math.cos(a) * (48 + i * 4), 125 - Math.abs(Math.sin(a)) * (35 + 40 * p), 2 + i % 4, '#d7ffff');
  }
};

const wind: Painting = (c, t) => {
  const p = phase(t, .12, 1.18);
  const x = mix(221, target, p);
  for (let j = 0; j < 3; j++) {
    const points = [];
    for (let i = 0; i <= 68; i++) {
      const h = i / 68;
      const theta = h * tau * 3 + t * 8 + j * .62;
      const radius = (9 + h * 58) * (.62 + p * .48);
      points.push([x + Math.cos(theta) * radius + h * 22, 207 - 162 * h + Math.sin(theta) * (5 + h * 8)]);
    }
    line(c, points, ['#398f84', '#91ffe0', '#ecffda'][j], [9, 5, 2][j]);
  }
};

const sand: Painting = (c, t) => {
  const p = phase(t, .12, 1.18);
  const x = mix(217, target, p);
  const y = 160 - 11 * Math.abs(Math.sin(p * Math.PI * 5));
  for (let i = 1; i <= 14; i++) {
    const spread = (t * 1.8 + i / 14) % 1;
    disc(c, x - 16 - spread * 162, 195 - Math.sin(spread * Math.PI) * (21 + i % 4 * 8), 2 + 5 * (1 - spread), i % 2 ? '#b67d46' : '#f3d292');
  }
  disc(c, x, y, 40, '#ae713c');
  for (let i = 0; i < 9; i++) {
    const a = t * 9 + i * tau / 9;
    scale(c, x + 32 * Math.cos(a), y + 32 * Math.sin(a), .9, a + 1.1);
  }
  orbit(c, x, y, 16, 16, '#ffd88d', 4, t * 9, Math.PI * 1.6);
  const hit = phase(t, 1.22, .25);
  if (hit) for (let i = -3; i <= 3; i++) {
    scale(c, target + i * 23 * hit, 191 - (98 - Math.abs(i) * 13) * hit, .65, i * .51 + hit);
  }
};

const ink: Painting = (c, t) => {
  for (let j = 0; j < 3; j++) {
    const p = phase(t, .1 + j * .18, .83);
    if (!p) continue;
    const points = [];
    for (let i = 0; i <= 28; i++) {
      const u = i / 28 * p;
      points.push([mix(217, target, u), 128 + Math.sin(u * tau + j * .6) * (36 + 9 * j) + (j - 1) * 19]);
    }
    line(c, points, '#da9ada', 10 + 4 * j);
    line(c, points, '#4b306f', 7 + 4 * j);
    const tip = points[points.length - 1]; drop(c, tip[0], tip[1], .6 + .2 * j, -.3);
  }
  const spill = phase(t, 1.2, .2);
  if (spill) {
    disc(c, target, 127, 27 * spill, '#50326d');
    for (let i = 0; i < 9; i++) {
      const a = i * tau / 9;
      drop(c, target + Math.cos(a) * (36 + i % 3 * 12) * spill, 127 + Math.sin(a) * 50 * spill, .64 * spill, a);
    }
  }
};

const chime: Painting = (c, t) => {
  const p = phase(t, .08, 1.18);
  const x = mix(220, target, p);
  for (let i = 0; i < 4; i++) {
    const ripple = phase(t, .14 + i * .22, .62);
    if (!ripple || ripple >= 1) continue;
    const rx = mix(240 + i * 95, target, ripple * .55);
    orbit(c, rx, 126, 16 + 34 * ripple, 30 + 52 * ripple, i % 2 ? '#ffd970' : '#ff7b54', 5 * (1 - ripple * .5), -.95, 1.9);
  }
  for (let s = -1; s <= 1; s += 2) {
    const wave = Math.sin(p * Math.PI * 3) * 34 * s * (1 - p * .65);
    const tail = [[Math.max(210, x - 110), 126 + wave * 1.3], [Math.max(215, x - 48), 126 - wave * .5], [x, 126 + wave]];
    line(c, tail, '#d9483b', 5);
    bell(c, x, 126 + wave, .92 + .18 * p, s * (.28 - .2 * p) + Math.sin(t * 14) * .16);
    disc(c, x, 146 + wave, 6, '#ffe999');
  }
  const ring = phase(t, 1.2, .26);
  if (ring) {
    for (let i = 0; i < 3; i++) {
      orbit(c, target, 126, (26 + i * 24) * ring, (34 + i * 28) * ring, i === 1 ? '#ff7b54' : '#fff0a6', 6 - i * 1.5);
    }
  }
};

const moonlight: Painting = (c, t) => {
  const p = phase(t, .06, 1.2);
  const x = mix(218, target, p);
  const y = 136 - 52 * Math.sin(p * Math.PI);
  const arc = [];
  for (let i = 0; i <= 24; i++) {
    const u = (i / 24) * p;
    arc.push([mix(218, target, u), 136 - 52 * Math.sin(u * Math.PI)]);
  }
  line(c, arc, 'rgba(130, 198, 255, .36)', 16);
  line(c, arc, '#bfe8ff', 4);
  for (let i = 0; i < 10; i++) {
    const lag = Math.max(0, p - i * .065);
    if (!lag) continue;
    const fx = mix(218, target, lag) + Math.cos(t * 5 + i * 1.7) * 14;
    const fy = 136 - 52 * Math.sin(lag * Math.PI) + Math.sin(t * 6 + i * 2.1) * 18;
    disc(c, fx, fy, 7 - (i % 3) * 1.5, 'rgba(255, 230, 138, .34)');
    disc(c, fx, fy, 3.2, i % 2 ? '#fff6bd' : '#a8e6ff');
  }
  disc(c, x + 4, y, 16, '#ffb84d');
  disc(c, x + 4, y, 10, '#fff5c0');
  crescent(c, x, y, 1.12 + .18 * p, -.18 + p * .36);
  const glow = phase(t, 1.22, .24);
  if (glow) {
    disc(c, target, 128, 44 * glow, 'rgba(162, 222, 255, .32)');
    orbit(c, target, 128, 48 * glow, 48 * glow, '#ffe89e', 4);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6 + glow * .6;
      star(c, target + Math.cos(a) * 52 * glow, 128 + Math.sin(a) * 44 * glow, .55 * (1 - glow * .2), a);
    }
  }
};

const staff: Painting = (c, t) => {
  const p = phase(t, .06, 1.18);
  const x = mix(220, target, p);
  const y = 128 - 32 * Math.sin(p * Math.PI);
  for (let i = 1; i <= 4; i++) {
    const lag = Math.max(0, p - i * .06);
    if (!lag) continue;
    const lx = mix(220, target, lag);
    const ly = 128 - 32 * Math.sin(lag * Math.PI);
    orbit(c, lx, ly, 46, 46, 'rgba(255, 198, 76, ' + (.55 - i * .1).toFixed(2) + ')', 5, lag * 12, Math.PI * 1.4);
  }
  jingu(c, x, y, .9 + .42 * p, t * 14);
  const smash = phase(t, 1.2, .26);
  if (smash) {
    jingu(c, target, 122, 1.45, Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6;
      disc(c, target + Math.cos(a) * 58 * smash, 152 + Math.sin(a) * 24 * smash, 18 * (1 - smash * .3), '#fff0b8');
    }
    orbit(c, target, 134, 68 * smash, 36 * smash, '#ff7a24', 6);
  }
};

const rake: Painting = (c, t) => {
  for (let j = 0; j < 3; j++) {
    const p = phase(t, .08 + j * .14, .88);
    if (!p) continue;
    const x = mix(224, target, p);
    const y = 92 + j * 34 - Math.sin(p * Math.PI) * 18;
    line(c, [[Math.max(210, x - 115), y + 10], [x - 40, y - 6], [x, y]], j === 1 ? '#ffd4e0' : '#f07c98', j === 1 ? 10 : 6);
  }
  const p = phase(t, .08, 1.18);
  const x = mix(220, target, p);
  rakeHead(c, x, 126 - 24 * Math.sin(p * Math.PI), 1.05 + .22 * p, -.35 + p * .7);
  const slam = phase(t, 1.22, .24);
  if (slam) {
    for (let i = -2; i <= 2; i++) {
      disc(c, target + i * 24 * slam, 176 - Math.abs(i) * 8, 16 * slam, i % 2 ? '#ffe5ec' : '#ff9cb5');
    }
    orbit(c, target, 136, 56 * slam, 44 * slam, '#ffd98a', 5);
  }
};

const beads: Painting = (c, t) => {
  const p = phase(t, .08, 1.18);
  const x = mix(220, target, p);
  const y = 128;
  for (let i = 0; i < 9; i++) {
    const a = t * 6.5 + i * tau / 9;
    const bx = x + Math.cos(a) * (46 + 10 * p);
    const by = y + Math.sin(a) * (34 + 8 * p);
    disc(c, bx, by, 10, '#a85a1c');
    disc(c, bx - 2, by - 2, 6, '#f6be62');
  }
  spade(c, x, y, 1.12, Math.sin(t * 9) * .18);
  const hit = phase(t, 1.22, .24);
  if (hit) {
    orbit(c, target, 128, 56 * hit, 56 * hit, '#7ae8d8', 6);
    orbit(c, target, 128, 36 * hit, 36 * hit, '#ffe09e', 4);
  }
};

const dragon: Painting = (c, t) => {
  const p = phase(t, .06, 1.2);
  const body = [];
  for (let i = 0; i <= 30; i++) {
    const u = (i / 30) * p;
    body.push([mix(216, target, u), 130 + Math.sin(u * tau * 1.5 - t * 6) * 38]);
  }
  line(c, body, 'rgba(71, 184, 224, .34)', 24);
  line(c, body, '#47b8e0', 13);
  line(c, body, '#e0fbff', 5);
  for (let i = 0; i < 8; i++) {
    const u = Math.max(0, p - i * .09);
    if (!u) continue;
    const cx = mix(216, target, u);
    const cy = 130 + Math.sin(u * tau * 1.5 - t * 6) * 38;
    disc(c, cx - 10, cy + 16, 11 - i * .7, 'rgba(232, 251, 255, .75)');
  }
  const head = body[body.length - 1];
  if (head) {
    disc(c, head[0], head[1], 15, '#59d4d0');
    disc(c, head[0] + 4, head[1] - 2, 8, '#ffffff');
    disc(c, head[0] + 6, head[1] - 3, 3, '#ffd24d');
  }
  const burst = phase(t, 1.22, .24);
  if (burst) {
    orbit(c, target, 128, 54 * burst, 46 * burst, '#9eeaff', 5);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6 + burst;
      star(c, target + Math.cos(a) * 48 * burst, 128 + Math.sin(a) * 42 * burst, .58, a);
    }
  }
};

const fan: Painting = (c, t) => {
  const p = phase(t, .06, 1.2);
  const x = mix(220, target, p);
  for (let j = 0; j < 3; j++) {
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const h = i / 36;
      const a = h * tau * 2.5 + t * 9 + j * .9;
      const r = (14 + h * 54) * (.55 + p * .55);
      pts.push([x - (2 - j) * 58 + Math.cos(a) * r * .45, 206 - h * 158 + Math.sin(a) * 10]);
    }
    line(c, pts, j === 1 ? '#a8ffd2' : '#28c47a', j === 1 ? 6 : 9);
  }
  palmFan(c, x, 126 - 18 * Math.sin(p * Math.PI * 2), 1.05, Math.sin(t * 10) * .35);
  const hit = phase(t, 1.22, .24);
  if (hit) {
    orbit(c, target, 128, 60 * hit, 46 * hit, '#88f5be', 6);
    orbit(c, target, 128, 36 * hit, 28 * hit, '#ff6b7a', 4);
  }
};

const axe: Painting = (c, t) => {
  const p = phase(t, .06, 1.18);
  const x = mix(220, target, p * p);
  const y = 132 - 38 * Math.sin(p * Math.PI);
  for (let i = 0; i < 8; i++) {
    const lag = Math.max(0, p - i * .065);
    if (!lag) continue;
    const fx = mix(220, target, lag * lag);
    const fy = 132 - 38 * Math.sin(lag * Math.PI) + (i % 2 ? 14 : -14);
    disc(c, fx - 14, fy, 7 - i * .6, i % 2 ? '#ff8b4d' : '#ffe09e');
  }
  bullAxe(c, x, y, 1.15 + .25 * p, t * 13);
  const slam = phase(t, 1.2, .26);
  if (slam) {
    orbit(c, target, 146, 74 * slam, 34 * slam, '#ff8b4d', 7);
    for (let i = -2; i <= 2; i++) {
      line(c, [[target, 146], [target + i * 32 * slam, 146 - (58 - Math.abs(i) * 12) * slam]], '#ffe29e', 5);
    }
  }
};

const halberd: Painting = (c, t) => {
  const eye = phase(t, .04, .45);
  if (eye) {
    orbit(c, 260, 56, 26 * eye, 13 * eye, '#ffe284', 4);
    disc(c, 260, 56, 8 * eye, '#7cc0ff');
    line(c, [[276, 58], [mix(276, target, eye), mix(58, 126, eye)]], 'rgba(138, 200, 255, .45)', 12);
    line(c, [[276, 58], [mix(276, target, eye), mix(58, 126, eye)]], '#fff4c2', 3);
  }
  const p = phase(t, .22, 1.02);
  if (p) {
    const x = mix(220, target, p * p);
    line(c, [[215, 126], [x, 126]], 'rgba(75, 141, 248, .32)', 24);
    line(c, [[215, 126], [x, 126]], '#d6ecff', 6);
    triSpear(c, x, 126, 1.28);
  }
  const hit = phase(t, 1.22, .24);
  if (hit) {
    orbit(c, target, 126, 56 * hit, 56 * hit, '#9cc8ff', 5);
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6;
      star(c, target + Math.cos(a) * 52 * hit, 126 + Math.sin(a) * 44 * hit, .6, a);
    }
  }
};

const lotusPetal = sprite('M0 0 Q-22 -22 0 -56 Q22 -22 0 0Z', '#ed4059', '#ffd39b');

const lotus: Painting = (c, t) => {
  const travel = phase(t, 0, 1.22);
  const x = mix(195, target, travel * travel);
  for (let strand = 0; strand < 2; strand++) {
    const points: number[][] = [];
    for (let i = 0; i <= 28; i++) {
      const fraction = i / 28;
      points.push([x - fraction * 150, 116 + Math.sin(t * 16 - fraction * 9 + strand * Math.PI) * fraction * 32]);
    }
    line(c, points, strand ? '#ff8890' : '#da2443', strand ? 6 : 10);
    const wheelX = x - 34 + strand * 50;
    orbit(c, wheelX, 153, 18, 18, '#ff9740', 6);
    for (let j = 0; j < 4; j++) {
      const angle = t * 23 + j * tau / 4;
      line(c, [[wheelX, 153], [wheelX + 16 * Math.cos(angle), 153 + 16 * Math.sin(angle)]], '#ffe6a2', 3);
    }
  }
  orbit(c, x, 110, 32, 32, '#efaa37', 8);
  orbit(c, x, 110, 32, 32, '#fff4ac', 4, t * 18, 2.1);
  const bloom = phase(t, 1.22, .22);
  if (bloom) {
    for (let i = 0; i < 8; i++) lotusPetal(c, target, 116, bloom * 1.22, i * tau / 8);
    orbit(c, target, 116, 80 * bloom, 80 * bloom, '#ff7555', 5);
    orbit(c, target, 116, 86 * bloom, 86 * bloom, '#ffdd89', 3);
  }
};

const causewayStone = sprite('M-21 9 L-18 -10 L-4 -18 L18 -12 L25 4 L13 14Z', '#a06d51', '#ffe5ab');
const causeway: Painting = (c, t) => {
  for (let i = 0; i < 10; i++) {
    const p = phase(t, i * .105, .35);
    if (!p) continue;
    const end = mix(255, target, i / 9);
    const x = mix(end - 90, end, p);
    const y = 153 - 85 * Math.sin(p * Math.PI);
    causewayStone(c, x, y, 1.2, (1 - p) * 2);
    if (p === 1) orbit(c, x, 170, 32, 5, '#8ddce1', 3);
  }
};
const thunderStomp: Painting = (c, t) => {
  for (let i = 0; i < 3; i++) {
    const p = phase(t, .12 + i * .18, .80);
    if (p) orbit(c, mix(200, target, p), 164, 28 + 64 * p, 8 + 17 * p, '#76e8df', 5);
  }
  const hit = phase(t, 1.2, .15);
  if (hit) {
    line(c, [[target + 26, 26], [target - 8, 82], [target + 13, 80], [target - 4, 153]], '#fff2a6', 9 * hit);
    orbit(c, target, 158, 120 * hit, 32 * hit, '#99fff0', 7);
  }
};

const tailSeal: Painting = (c, t) => {
  for (let i = 0; i < 9; i++) {
    const p = phase(t, i * .055, .74);
    if (!p) continue;
    const offset = i - 4;
    const points: number[][] = [];
    for (let j = 0; j <= 18; j++) {
      const u = p * j / 18;
      points.push([mix(215, target, u), 126 + offset * 24 * Math.sin(u * Math.PI)]);
    }
    line(c, points, '#914e36', 8);
    line(c, points, '#ffc366', 3);
  }
  const seal = phase(t, 1.16, .14);
  if (seal) {
    c.save(); c.translate(target, 126); c.rotate(Math.PI / 4);
    c.strokeStyle = '#ffe4a7'; c.lineWidth = 6;
    c.strokeRect(-34 * seal, -34 * seal, 68 * seal, 68 * seal); c.restore();
  }
};

const emberFeather = sprite('M-23 5 Q-14 -15 26 -8 Q18 6 4 9 L7 3 L-8 10Z', '#e45150', '#ffdb91');
const featherRain: Painting = (c, t) => {
  for (let i = 0; i < 7; i++) {
    const p = phase(t, i * .082, .8);
    if (!p) continue;
    const landing = target + (i - 3) * 15;
    const x = mix(245 + i * 28, landing, p);
    const y = mix(110, 148, p) - 95 * Math.sin(p * Math.PI);
    emberFeather(c, x, y, 1.1, mix(-.7, .95, p));
    if (p === 1) {
      const flare = phase(t, .8 + i * .082, .14);
      line(c, [[landing - 9, 156], [landing, 156 - 44 * flare], [landing + 6, 156]], '#ff945f', 5);
    }
  }
};

const dance: Painting = (c, t) => {
  for (let beat = 0; beat < 6; beat++) {
    const p = phase(t, beat * .18, .4);
    if (!p) continue;
    const x = mix(210, target, beat / 5);
    const y = 155 - 65 * Math.sin(p * Math.PI);
    star(c, x, y, .9, t * 4 + beat);
    orbit(c, x, 166, 32 * p, 9 * p, '#ff9876', 4);
  }
};
const horn: Painting = (c, t) => {
  const p = phase(t, .18, 1.1);
  const x = mix(200, target, p * p);
  line(c, [[x - 100, 144], [x, 111], [x - 53, 142]], '#ffdea0', 9);
  if (p === 1) {
    for (let i = -2; i <= 2; i++) line(c, [[target, 111], [target + 50, 111 + i * 27]], '#fff0c4', 4);
  }
};
const echo: Painting = (c, t) => {
  for (let i = 0; i < 3; i++) {
    const p = phase(t, i * .19, .92);
    if (!p) continue;
    const x = mix(205, target, p);
    const y = 118 + (i - 1) * 36 * Math.sin(p * Math.PI);
    orbit(c, x, y, 12 + 12 * p, 20 + 35 * p, ['#c4a1ff', '#f2c6fa', '#96dfdf'][i], 5);
  }
};
const surge: Painting = (c, t) => {
  const p = phase(t, .06, 1.22);
  const x = mix(215, target, p);
  c.beginPath(); c.moveTo(x - 140, 166);
  c.bezierCurveTo(x - 60, 164, x - 48, 59, x + 25, 68);
  c.bezierCurveTo(x - 7, 84, x + 2, 142, x + 45, 158);
  c.closePath(); c.fillStyle = '#319eb4'; c.fill(); c.strokeStyle = '#b7faf4'; c.lineWidth = 4; c.stroke();
  if (p === 1) for (let i = 0; i < 6; i++) disc(c, x + i * 10, 116 - Math.sin(i * .6) * 45, 4 + i % 3, '#c0f8ff');
};

const designs: Record<Signature, { color: string; paint: Painting }> = {
  fire: { color: '#ff9666', paint: fire }, ice: { color: '#91e8ff', paint: ice },
  thunder: { color: '#ffe079', paint: thunder }, steel: { color: '#8de6d8', paint: steel },
  'tang-cat': { color: '#ffd67b', paint: starPaw },
  leaf: { color: '#bdeb88', paint: garden }, star: { color: '#e4b3ff', paint: stars },
  water: { color: '#83d9ff', paint: water }, wind: { color: '#93f5d6', paint: wind },
  sand: { color: '#eac184', paint: sand }, moon: { color: '#a8e4ff', paint: moonlight },
  dune: { color: '#eac184', paint: sand }, ink: { color: '#dfa7ef', paint: ink },
  chime: { color: '#ffdf7d', paint: chime }, luna: { color: '#a8e4ff', paint: moonlight },
  staff: { color: '#ffd06b', paint: staff }, rake: { color: '#ffb3c6', paint: rake },
  beads: { color: '#89eee0', paint: beads }, dragon: { color: '#9eeaff', paint: dragon },
  fan: { color: '#88f5be', paint: fan }, axe: { color: '#ffb278', paint: axe },
  dance: { color: '#ffe29b', paint: dance },
  horn: { color: '#fff2c9', paint: horn },
  echo: { color: '#e2c3ff', paint: echo },
  surge: { color: '#abf6ff', paint: surge },
  claw: { color: '#ffc366', paint: tailSeal }, plume: { color: '#ff945f', paint: featherRain },
  pebble: { color: '#ffd89a', paint: causeway }, drum: { color: '#76e8df', paint: thunderStomp },
  lotus: { color: '#ff8a80', paint: lotus },
  halberd: { color: '#9cc8ff', paint: halberd },
};

export function signatureFor(character: CharacterDef): Signature {
  if (character.id === 'pet-p1' || character.id === 'pet-p2') {
    const preset = loadCharacterPreset(character.id);
    if (preset) return preset.id;
  }
  return character.element;
}

export function signatureColor(signature: Signature): string { return designs[signature].color; }

// 两侧采用同一局部坐标系。前半段在各自半场凝聚，最后 0.5 秒越过中线。
const lion = sprite('M-41 -23L-38 -44L-17 -33Q0 -42 17 -33L38 -44L41 -23L32 5L28 28L0 43L-28 28L-32 5Z',
  '#ef7f21', '#fff0a1', 'M-27 -17L-9 -10L-6 4 M27 -17L9 -10L6 4 M-13 19L0 13L13 19 M-8 27L8 27', 42);

function starFinale(c: Brush, t: number, flame: boolean) {
  const launch = phase(t, .8, .5);
  const burst = phase(t, 1.3, .34);
  const x = mix(267, target, launch * launch);
  const y = 138 - 16 * Math.sin(launch * Math.PI);
  const light = flame ? '#ffda6a' : '#b2ffff';
  const color = flame ? '#ff6c23' : '#46afff';
  c.save();
  c.translate(x, y);
  const glow = c.createRadialGradient(0, 0, 4, 0, 0, 104);
  glow.addColorStop(0, light); glow.addColorStop(.5, color); glow.addColorStop(1, 'transparent');
  c.save(); c.globalAlpha *= .55; disc(c, 0, 0, 104, glow); c.restore();
  for (let i = -2; i <= 2; i++) {
    const tail = 264 * launch;
    c.beginPath();
    c.moveTo(-tail, i * 26 + 12 * Math.sin(t * 17 + i));
    c.quadraticCurveTo(-tail * .5, -i * 12, 0, i * 14);
    c.lineWidth = 10 - 3 * Math.abs(i);
    c.strokeStyle = i % 2 ? color : light;
    c.stroke();
  }
  const r = 82 * (1 - phase(t, 0, .64)) + 48 + 126 * burst;
  for (let i = 0; i < 18; i++) {
    const a = i * tau / 18 + t * (flame ? 2 : -1.2);
    const distance = r + 9 * Math.sin(i * 13 + t * 10);
    const px = Math.cos(a) * distance;
    const py = Math.sin(a) * distance * .7;
    if (flame) disc(c, px, py, 2 + i % 3, light);
    else star(c, px, py, .12 + (i % 3) * .05, a);
  }
  c.save();
  c.globalAlpha *= 1 - burst;
  const size = .24 + .76 * phase(t, .05, .55) + .3 * burst;
  c.scale(size, size);
  if (flame) {
    for (let i = 0; i < 16; i++) {
      c.rotate(tau / 16);
      const tip = 72 + 9 * Math.sin(t * 18 + i);
      c.beginPath(); c.moveTo(-15, -28); c.quadraticCurveTo(-22, -54, 6, -tip);
      c.lineTo(16, -30); c.fillStyle = i % 2 ? color : light; c.fill();
    }
    lion(c, 0, 0);
    for (const side of [-1, 1]) line(c, [[side * 21, -9], [side * 13, -5]], '#472429', 4);
    line(c, [[-5, 6], [0, 10], [5, 6]], '#472429', 5);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = i * tau / 6 + .6 * t;
      crystal(c, 38 * Math.cos(a), 38 * Math.sin(a), .88, a);
    }
    star(c, 0, 0, 1.05, t);
  }
  c.restore();
  if (burst) {
    orbit(c, 0, 0, burst * 135, burst * 85, light, 6 * (1 - burst));
    for (let i = -3; i <= 3; i++) {
      if (flame) line(c, [[0, 0], [i * 36 * burst, -90 * burst + i * i * 5]], light, 5);
      else crystal(c, i * 20, 75 - 46 * burst, 1.3 * burst, -Math.PI / 2 + i * .22);
    }
  }
  c.restore();
}

// 瑞兽的标志物围绕出招立绘运动，坐标随左右战场一起镜像。
function beastMotif(c: Brush, id: string, t: number, a: number, i: number) {
  c.save();
  c.rotate(a);
  c.translate(94, 0);
  switch (id) {
    case 'pixiu':
      c.translate(155 * (1 - phase(t,0,.55)) - 56 * phase(t,0,.55),0);
      c.scale(.65 + .35*Math.cos(t*14+i),1);
      disc(c,0,0,15,'#be6414');
      disc(c,0,-2,13,'#ffdb49');
      c.fillStyle = '#8b4512';
      c.fillRect(-4,-6,8,8);
      break;
    case 'qilin':
      c.fillStyle = '#ffda66';
      c.beginPath();
      c.ellipse(0,0,25,8,0,0,tau);
      c.fill();
      break;
    case 'baize':
      c.rotate(-a);
      c.fillStyle = '#eafaff';
      c.fillRect(-13,-17,26,34);
      c.fillStyle = '#2167ad';
      for (let j = -1; j <= 1; j++) c.fillRect(-8,j*7,16,3);
      break;
    case 'jiuwei':
      disc(c,0,0,16,'#ffeaf7');
      disc(c,-6,-4,14,'#bb599d');
      break;
    case 'suanni':
    case 'diting':
      if (i < 3) {
        c.strokeStyle = id === 'suanni' ? '#ff9933' : '#b092ff';
        c.lineWidth = 5;
        c.beginPath();
        c.arc(-94,0,54+((i*38+t*105)%114),0,tau);
        c.stroke();
      }
      break;
    case 'xiezhi':
    case 'yinglong':
      c.strokeStyle = id === 'xiezhi' ? '#ffc445' : '#aeecff';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(-20,0); c.lineTo(10,-9); c.lineTo(5,5); c.lineTo(58,0);
      c.stroke();
      break;
  }
  c.restore();
}

export function animateSignature(canvas: HTMLCanvasElement, signature: Signature, starDuel = false, actor?: CharacterDef) {
  const render: Painting = starDuel
    ? (brush, t) => starFinale(brush, t, signature === 'fire')
    : designs[signature].paint;
  canvas.width = 1440;
  canvas.height = 348;
  const c = canvas.getContext('2d');
  if (!c) return () => {};
  c.scale(1.5, 1.5);
  c.lineJoin = 'round'; c.lineCap = 'round';
  const hero = actor && guardian(actor.id);
  const image = hero ? new Image() : null;
  if (image && actor) image.src = actor.attack;
  const draw = (t: number) => {
    render(c, t);
    if (!image?.naturalWidth || !hero) return;
    const progress = phase(t, .52, .78);
    const angle = progress * tau;
    const x = 130 + 600 * progress;
    const y = 128 - 40 * Math.sin(progress * Math.PI);
    c.save();
    c.translate(x,y);
    const count = hero.id === 'jiuwei' ? 9 : 8;
    for (let i = 0; i < count; i++) {
      const a = angle + tau * i / count;
      if (hero.series.startsWith('上古瑞兽')) {
        beastMotif(c, hero.id, t, a, i);
        continue;
      }
      const r = 78 + phase(t,1.25,.25) * 130;
      star(c, Math.cos(a)*r, Math.sin(a)*r, .5, a);
    }
    if (hero.id === 'tuantuan') c.rotate(angle*2);
    c.drawImage(image, -83, -83, 166, 166);
    c.restore();
  };
  const reduced = simpleFx();
  const start = performance.now();
  if (reduced) {
    draw(1.32);
    return () => {};
  }
  const paint = (now: number) => {
    const t = Math.max(0, now - start) / 1000;
    c.clearRect(0, 0, 960, 232);
    c.globalAlpha = 1 - phase(t, SUPER_HIT_MS / 1000 + .06, .30);
    draw(t);
  };
  paint(start);
  return paint;
}
