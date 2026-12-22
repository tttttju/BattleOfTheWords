import { REWARDS, type Reward } from '../../core/progression/collection';
import { h } from './dom';

const SMILE_SVG = `<svg viewBox="0 0 120 120" fill="none" aria-hidden="true">
  <defs>
    <radialGradient id="lk-s" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#fffef0"/>
      <stop offset="55%" stop-color="#ffe17a"/>
      <stop offset="100%" stop-color="#f5a623" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="52" cy="52" r="36" fill="url(#lk-s)" opacity=".55"/>
  <path d="M52 14 L59 44 L89 52 L59 60 L52 90 L45 60 L15 52 L45 44 Z" fill="#fff8d6" stroke="#f3b644" stroke-width="2" stroke-linejoin="round"/>
  <path d="M92 22 L95 33 L106 36 L95 39 L92 50 L89 39 L78 36 L89 33 Z" fill="#fff3b0"/>
  <path d="M24 78 L27 86 L35 89 L27 92 L24 100 L21 92 L13 89 L21 86 Z" fill="#c9fbff"/>
  <circle cx="88" cy="78" r="3.5" fill="#ffe794"/>
</svg>`;

const JUMP_SVG = `<svg viewBox="0 0 240 90" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="lk-j" x1="0" y1="1" x2="0" y2="0">
      <stop offset="0%" stop-color="#ffd56b" stop-opacity="0"/>
      <stop offset="55%" stop-color="#ffe999" stop-opacity=".85"/>
      <stop offset="100%" stop-color="#fffef0"/>
    </linearGradient>
  </defs>
  <path d="M26 76 Q120 42 214 76" stroke="url(#lk-j)" stroke-width="4" stroke-linecap="round"/>
  <path d="M52 56 L56 67 L67 71 L56 75 L52 86 L48 75 L37 71 L48 67 Z" fill="#fff2b2"/>
  <path d="M120 14 L125 28 L139 33 L125 38 L120 52 L115 38 L101 33 L115 28 Z" fill="#fff9dc" stroke="#f5b841" stroke-width="1.5"/>
  <path d="M188 50 L192 61 L203 65 L192 69 L188 80 L184 69 L173 65 L184 61 Z" fill="#b8f7ff"/>
  <circle cx="86" cy="40" r="3.5" fill="#ffe58c"/>
  <circle cx="156" cy="36" r="3" fill="#fff4c4"/>
</svg>`;

const TRAIL_SVG = `<svg viewBox="0 0 220 140" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="lk-t1" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#7ef5ff" stop-opacity="0"/>
      <stop offset="65%" stop-color="#9cf7ff" stop-opacity=".75"/>
      <stop offset="100%" stop-color="#fffbe0"/>
    </linearGradient>
    <linearGradient id="lk-t2" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#ffd36e" stop-opacity="0"/>
      <stop offset="60%" stop-color="#ffe494" stop-opacity=".8"/>
      <stop offset="100%" stop-color="#fffdf2"/>
    </linearGradient>
  </defs>
  <path d="M22 36 Q116 26 208 24 L208 32 Q116 36 22 40 Z" fill="url(#lk-t1)"/>
  <path d="M4 72 Q110 66 216 64 L216 74 Q110 78 4 76 Z" fill="url(#lk-t2)"/>
  <path d="M36 108 Q120 104 202 102 L202 109 Q120 112 36 112 Z" fill="url(#lk-t1)" opacity=".85"/>
  <path d="M186 18 L189 27 L198 30 L189 33 L186 42 L183 33 L174 30 L183 27 Z" fill="#fff9d8"/>
  <path d="M142 86 L144 92 L150 94 L144 96 L142 102 L140 96 L134 94 L140 92 Z" fill="#c2fbff"/>
  <circle cx="96" cy="54" r="3" fill="#ffe89c"/>
</svg>`;

const TINT_SVG = `<svg viewBox="0 0 260 260" fill="none" aria-hidden="true">
  <defs>
    <radialGradient id="lk-a1" cx="42%" cy="38%" r="54%">
      <stop offset="0%" stop-color="#7ef8ef" stop-opacity=".34"/>
      <stop offset="56%" stop-color="#b48cff" stop-opacity=".22"/>
      <stop offset="100%" stop-color="#7ef8ef" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="lk-a2" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#9cfdf5" stop-opacity=".8"/>
      <stop offset="50%" stop-color="#e5b8ff" stop-opacity=".65"/>
      <stop offset="100%" stop-color="#ffe799" stop-opacity=".8"/>
    </linearGradient>
  </defs>
  <circle cx="130" cy="132" r="118" fill="url(#lk-a1)"/>
  <path d="M36 156 A102 102 0 0 1 112 32" stroke="url(#lk-a2)" stroke-width="3" stroke-linecap="round" opacity=".72"/>
  <path d="M224 108 A102 102 0 0 1 148 228" stroke="url(#lk-a2)" stroke-width="3" stroke-linecap="round" opacity=".72"/>
  <circle cx="52" cy="84" r="3.5" fill="#c6fff8"/>
  <circle cx="208" cy="176" r="3.5" fill="#f3d4ff"/>
  <circle cx="196" cy="64" r="2.8" fill="#fff0b3"/>
</svg>`;

const ENTRY_SVG = `<svg viewBox="0 0 280 280" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="lk-e" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff8d4"/>
      <stop offset="50%" stop-color="#9ef7ff"/>
      <stop offset="100%" stop-color="#ffd978"/>
    </linearGradient>
  </defs>
  <circle cx="140" cy="140" r="122" stroke="url(#lk-e)" stroke-width="3.5" opacity=".92"/>
  <circle cx="140" cy="140" r="108" stroke="#c8f8ff" stroke-width="1.8" stroke-dasharray="14 10" opacity=".82"/>
  <path d="M140 8 L145 22 L140 30 L135 22 Z M140 272 L145 258 L140 250 L135 258 Z M8 140 L22 145 L30 140 L22 135 Z M272 140 L258 145 L250 140 L258 135 Z" fill="#fff7cc"/>
</svg>`;

const ROYAL_HALO_SVG = `<svg viewBox="0 0 320 320" fill="none" aria-hidden="true">
  <defs>
    <radialGradient id="lk-rg" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#ffe599" stop-opacity=".26"/>
      <stop offset="68%" stop-color="#f2b84b" stop-opacity=".14"/>
      <stop offset="100%" stop-color="#f2b84b" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="lk-rl" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#fff6c7"/>
      <stop offset="50%" stop-color="#f2be5c"/>
      <stop offset="100%" stop-color="#fff2ba"/>
    </linearGradient>
  </defs>
  <circle cx="160" cy="164" r="146" fill="url(#lk-rg)"/>
  <circle cx="160" cy="164" r="134" stroke="url(#lk-rl)" stroke-width="3" opacity=".82"/>
  <circle cx="160" cy="164" r="122" stroke="#ffe59c" stroke-width="1.5" stroke-dasharray="6 14" opacity=".7"/>
  <path d="M40 218 A132 132 0 0 1 82 58" stroke="#fff2bc" stroke-width="2.2" stroke-linecap="round" opacity=".68"/>
  <path d="M280 218 A132 132 0 0 0 238 58" stroke="#fff2bc" stroke-width="2.2" stroke-linecap="round" opacity=".68"/>
  <path d="M160 22 L164 31 L173 35 L164 39 L160 48 L156 39 L147 35 L156 31 Z" fill="#fff9db"/>
  <path d="M255 69 L258 75 L264 78 L258 81 L255 87 L252 81 L246 78 L252 75 Z" fill="#ffe79e"/>
  <path d="M65 69 L68 75 L74 78 L68 81 L65 87 L62 81 L56 78 L62 75 Z" fill="#ffe79e"/>
  <circle cx="294" cy="164" r="4" fill="#fff2bc"/>
  <circle cx="26" cy="164" r="4" fill="#fff2bc"/>
  <circle cx="255" cy="259" r="3" fill="#ffd97a"/>
  <circle cx="65" cy="259" r="3" fill="#ffd97a"/>
</svg>`;

const ROYAL_CROWN_SVG = `<svg viewBox="0 0 132 76" fill="none" aria-hidden="true">
  <defs>
    <linearGradient id="lk-cg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#fff9d6"/>
      <stop offset="48%" stop-color="#f7c85c"/>
      <stop offset="100%" stop-color="#b87320"/>
    </linearGradient>
    <linearGradient id="lk-gem" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#e5ffff"/>
      <stop offset="50%" stop-color="#6ae3ff"/>
      <stop offset="100%" stop-color="#3c8dff"/>
    </linearGradient>
  </defs>
  <path d="M22 54 Q10 42 14 26 Q22 36 30 44" stroke="#f7cb63" stroke-width="4" stroke-linecap="round"/>
  <path d="M110 54 Q122 42 118 26 Q110 36 102 44" stroke="#f7cb63" stroke-width="4" stroke-linecap="round"/>
  <path d="M26 56 L32 24 L52 40 L66 12 L80 40 L100 24 L106 56 Q66 64 26 56 Z" fill="url(#lk-cg)" stroke="#7a4610" stroke-width="2.5" stroke-linejoin="round"/>
  <path d="M30 55 Q66 62 102 55 L100 62 Q66 68 32 62 Z" fill="#d99432" stroke="#7a4610" stroke-width="2"/>
  <path d="M66 30 L72 41 L66 50 L60 41 Z" fill="url(#lk-gem)" stroke="#fff7d6" stroke-width="1.5"/>
  <circle cx="32" cy="21" r="4" fill="#fff7ce" stroke="#a66418" stroke-width="1.5"/>
  <circle cx="66" cy="9" r="5" fill="#fffbe0" stroke="#a66418" stroke-width="1.5"/>
  <circle cx="100" cy="21" r="4" fill="#fff7ce" stroke="#a66418" stroke-width="1.5"/>
</svg>`;

let fxSeq = 0;

function scopedSvg(svg: string, scope: string): string {
  return svg.replace(/lk-/g, scope + '-');
}

// 装饰只附在角色容器上，沿用原有出招和胜负状态，不修改任何战斗参数。
export function decorateHero(actor: HTMLElement, level: number, preview?: Reward, tangCat = false) {
  if (preview) actor.classList.add('look-preview-' + preview.id);
  if (tangCat) return decorateTang(actor, level);
  const scope = 'lk' + (++fxSeq);
  for (const reward of REWARDS) {
    if (reward.level > level || reward.id === 'base') continue;
    actor.classList.add('look-' + reward.id);
    const layer = h('div', { class: 'look-fx look-fx-' + reward.id, 'aria-hidden': 'true' });
    switch (reward.id) {
      case 'smile':
        layer.innerHTML = scopedSvg(SMILE_SVG, scope);
        break;
      case 'jump':
        layer.innerHTML = scopedSvg(JUMP_SVG, scope);
        break;
      case 'trail':
        layer.innerHTML = scopedSvg(TRAIL_SVG, scope);
        break;
      case 'tint':
        layer.innerHTML = scopedSvg(TINT_SVG, scope);
        break;
      case 'entry':
        layer.innerHTML = scopedSvg(ENTRY_SVG, scope);
        break;
      case 'royal':
        layer.appendChild(h('i', { class: 'look-royal-halo', html: scopedSvg(ROYAL_HALO_SVG, scope) }));
        actor.appendChild(layer);
        actor.appendChild(h('div', {
          class: 'look-fx look-fx-royal-crown',
          'aria-hidden': 'true',
          html: scopedSvg(ROYAL_CROWN_SVG, scope),
        }));
        continue;
    }
    actor.appendChild(layer);
  }
}

const fish = '<path fill="#f38b30" d="M32 45 4 26Q12 50 4 74L32 57M46 36Q44 16 28 20L35 43"/><path fill="#ffc651" d="M24 50Q52 6 93 50Q52 94 24 50Z"/><path fill="#fff6dc" d="M51 43Q25 6 18 18Q23 51 51 51Z"/><circle cx="72" cy="46" r="5" fill="#203142"/>';
const paw = '<path d="M24 65Q50 20 76 65Q90 92 50 81Q10 92 24 65"/><ellipse cx="16" cy="44" rx="9" ry="12"/><ellipse cx="38" cy="24" rx="9" ry="13"/><ellipse cx="62" cy="24" rx="9" ry="13"/><ellipse cx="84" cy="44" rx="9" ry="12"/>';
const shield = '<path fill="#134b68" d="M50 5 91 20Q90 74 50 95Q10 74 9 20Z"/><path fill="#fff6ba" d="M62 23A28 28 0 1 0 76 59A26 26 0 0 1 62 23Z"/><path d="m65 31 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z"/>';

function decorateTang(actor: HTMLElement, level: number) {
  actor.classList.add('tang');
  for (const r of REWARDS) {
    if (r.level > level) break;
    const layer = h('div', { class: 'tang-' + r.id, 'aria-hidden': 'true' });
    const emblem = (path: string) => h('i', { html: '<svg viewBox="0 0 100 100" fill="#ffce70" stroke="#fff2bf" stroke-width="3" stroke-linejoin="round">' + path + '</svg>' });
    switch (r.id) {
      case 'smile': layer.appendChild(emblem(fish)); break;
      case 'trail':
        for (let i = 0; i < 3; i++) layer.appendChild(emblem(paw));
        break;
      case 'tint': layer.appendChild(emblem(shield)); break;
      case 'royal':
        for (let i = 0; i < 12; i++) layer.appendChild(h('i', { style: { transform: 'rotate(' + i * 30 + 'deg)' } }));
        break;
      default: continue;
    }
    actor.appendChild(layer);
  }
}
