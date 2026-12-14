import { COSTUMES, PARTY_EVERY, SURPRISES, WORLDS, type World } from '../../core/festival';
import { h, onTap } from './dom';

export function costume(index?: number) {
  if (index === undefined || !COSTUMES[index]) return null;
  if (index === 0) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 370 438">
      <defs><linearGradient id="d" x2=".4" y2="1"><stop stop-color="#aff969"/><stop offset="1" stop-color="#0aa389"/></linearGradient></defs>
      <g stroke-linejoin="round" stroke-width="7" stroke="#154541" fill="url(#d)">
        <path fill="#ffb333" d="M138 72 L91 15 85 83 22 64 49 130 0 138 49 203 7 227 70 273 39 319 113 352 179 167Z"/>
        <path d="M102 181 Q74 248 91 329 Q26 339 2 292 Q4 386 127 390 L212 360 231 162Z"/>
        <path d="M118 252 Q6 217 43 100 Q80 5 208 24 Q270 24 298 71 Q360 76 342 133 Q181 58 118 252Z"/>
        <circle cx="188" cy="65" r="29" fill="white"/><circle cx="198" cy="65" r="12" fill="#162341"/>
        <path fill="white" d="M246 109 L269 134 278 114 M297 117 L312 144 324 125"/>
      </g>
      <g fill="#ffffff85"><circle cx="96" cy="101" r="14"/><circle cx="77" cy="137" r="8"/><circle cx="117" cy="77" r="7"/></g>
      <ellipse cx="314" cy="96" rx="8" ry="5" fill="#154541"/>
    </svg>`;
    return h('img', { class: 'ft-suit ft-dino', alt: '', src: 'data:image/svg+xml,' + encodeURIComponent(svg) });
  }
  return h('div', { class: 'ft-suit ft-suit-' + index, 'aria-hidden': 'true' }, h('i'), h('i'));
}

// 每张地图共用同一套受击姿势，轮廓和饰物随首领变化。
export function bossArt(world: World): string {
  const index = WORLDS.indexOf(world);
  const shapes = [
    '<path d="M56 260 L90 120 Q100 94 200 94 T310 120 L344 260 Q350 312 200 312 T56 260Z"/><path fill="#be5c29" d="M89 126 Q200 73 311 126 L311 164 Q288 144 266 165 T219 158 T173 163 T127 163 L88 151Z"/>',
    '<path d="M76 195 L20 84 126 122 165 30 210 97 294 48 293 129 382 80 327 228 265 306 118 290Z"/><path fill="#ffdf54" d="M115 103 L188 149 158 174 258 124 205 117 221 72 176 106Z"/>',
    '<path d="M67 168 Q13 79 127 93 Q190 0 254 88 Q371 51 336 179 L375 245 319 237 337 310 247 284 207 349 145 291 65 322 86 248 24 253Z"/><ellipse cx="200" cy="211" rx="120" ry="91" fill="#efffff"/>',
    '<g fill="none" stroke-width="44" stroke="#8581ef"><path d="M131 225 Q50 351 31 242 M174 242 Q128 378 86 320 M227 244 Q283 378 316 313 M274 223 Q355 346 372 248"/></g><circle cx="200" cy="174" r="127"/>',
    '<path d="M62 174 L38 86 127 113 152 43 197 96 264 48 280 110 Q367 146 330 257 L244 311 114 291Z"/><path fill="#ffffcc" d="M128 260 L149 311 173 260 M233 260 L255 311 273 260"/>',
    '<path fill="none" d="M200 113 V47"/><circle cx="200" cy="39" r="23"/><rect x="37" y="158" width="326" height="86" rx="21"/><rect x="69" y="93" width="262" height="212" rx="46"/><rect x="88" y="139" width="224" height="91" rx="34" fill="#27305d"/>',
    '<path d="M141 219 L16 100 37 214 8 252 115 268 M259 219 L384 100 363 214 392 252 285 268"/><path d="M95 118 L105 26 161 101 Q200 72 239 101 L295 26 305 118 Q360 299 200 317 Q40 299 95 118Z"/>',
  ];
  const crown = index === 0 ? '<path fill="#ffdf51" d="M145 97 L130 36 177 68 200 19 223 68 270 36 255 97Z"/>' : '';
  const eye = '<ellipse cy="188" rx="30" ry="38" fill="#fff"/><ellipse cy="195" rx="17" ry="25" fill="#291e48"/><circle cx="-6" cy="183" r="8" stroke="none" fill="white"/>';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 380">
    <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#fff8da"/><stop offset=".35" stop-color="${world.color}"/><stop offset="1" stop-color="#80529e"/></linearGradient></defs>
    <g stroke="#271e4b" stroke-width="9" stroke-linejoin="round" fill="url(#g)">${shapes[index]}${crown}
    <g transform="translate(145)">${eye}</g><g transform="translate(255)">${eye}</g>
    <path d="M167 243 Q200 257 233 243 Q223 292 200 280 Q177 292 167 243" fill="#ff728a"/>
    </g></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

export function party(arena: HTMLElement, later: (fn: () => void, ms: number) => number) {
  let enabled = false;
  let correct = 0;
  let previous = -1;
  let active: HTMLElement | undefined;
  function clear() {
    active?.remove();
    arena.removeAttribute('data-party');
    arena.querySelectorAll('.ft-king').forEach(el => el.classList.remove('ft-king'));
  }
  function celebrate(left: number, right: number) {
    if (!enabled || ++correct % PARTY_EVERY) return;
    clear();
    const i = (previous + 1 + Math.floor(Math.random() * (SURPRISES.length - (previous < 0 ? 0 : 1)))) % SURPRISES.length;
    previous = i;
    arena.dataset.party = String(i);
    if (i === 3) {
      if (left >= right) arena.querySelector('.bt-p1')?.classList.add('ft-king');
      if (right >= left) arena.querySelector('.bt-p2')?.classList.add('ft-king');
    }
    const [title, symbol] = SURPRISES[i];
    const scene = h('div', { class: 'ft-scene', 'aria-hidden': 'true' }, h('strong', null, title),
      Array.from({ length: i === 0 || i === 5 ? 14 : 1 }, (_, n) => h('i', {
        style: { left: (5 + n * 6.8) + '%', animationDelay: (n % 4) * .14 + 's' },
      }, symbol)));
    active = scene;
    arena.appendChild(scene);
    later(() => { if (active === scene) clear(); }, 2300);
  }
  function toggle() {
    const button = h('button', { class: 'btn ft-toggle', type: 'button' });
    function refresh() {
      button.textContent = '欢乐模式 · ' + (enabled ? '开' : '关');
      button.setAttribute('aria-pressed', String(enabled));
    }
    onTap(button, () => { enabled = !enabled; clear(); correct = 0; refresh(); });
    refresh();
    return button;
  }
  return { celebrate, toggle, clear };
}
