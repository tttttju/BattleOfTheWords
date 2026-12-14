import { COSTUMES, PARTY_EVERY, SURPRISES } from '../../core/festival';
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
