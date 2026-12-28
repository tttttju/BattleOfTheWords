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

function tangFishSvg(p: string): string {
  return `<svg viewBox="0 0 120 100" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-fg" cx="42%" cy="34%" r="64%">
        <stop offset="0%" stop-color="#fff8d4"/>
        <stop offset="52%" stop-color="#ffc85c"/>
        <stop offset="100%" stop-color="#d66e1a"/>
      </radialGradient>
      <linearGradient id="${p}-fn" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fffdf2" stop-opacity=".95"/>
        <stop offset="100%" stop-color="#9cf2ff" stop-opacity=".72"/>
      </linearGradient>
      <radialGradient id="${p}-fa" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffe599" stop-opacity=".42"/>
        <stop offset="100%" stop-color="#ffe599" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="62" cy="52" r="44" fill="url(#${p}-fa)"/>
    <path d="M38 48 L12 28 Q22 50 12 72 L38 56 Z" fill="url(#${p}-fg)" stroke="#8c420e" stroke-width="2" stroke-linejoin="round"/>
    <path d="M62 34 Q46 10 34 16 Q42 36 52 44 Z" fill="url(#${p}-fn)" stroke="#c7eaff" stroke-width="1.5"/>
    <path d="M30 50 Q62 14 104 50 Q62 86 30 50 Z" fill="url(#${p}-fg)" stroke="#8c420e" stroke-width="2" stroke-linejoin="round"/>
    <path d="M58 46 Q32 16 24 26 Q32 52 56 54 Z" fill="url(#${p}-fn)" stroke="#fff6d6" stroke-width="1.4"/>
    <ellipse cx="72" cy="40" rx="14" ry="5" fill="#fffdf0" opacity=".45" transform="rotate(-12 72 40)"/>
    <circle cx="83" cy="47" r="4.6" fill="#1d2c3f"/><circle cx="84.4" cy="45.6" r="1.6" fill="#ffffff"/>
    <path d="M98 22 L100 27 L105 29 L100 31 L98 36 L96 31 L91 29 L96 27 Z" fill="#fff6c4"/>
  </svg>`;
}

function tangPawSvg(p: string): string {
  return `<svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-pw" cx="40%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#fff8d4"/>
        <stop offset="55%" stop-color="#ffca64"/>
        <stop offset="100%" stop-color="#d97b22"/>
      </radialGradient>
    </defs>
    <path d="M24 65 Q50 22 76 65 Q88 90 50 80 Q12 90 24 65 Z" fill="url(#${p}-pw)" stroke="#fff3c4" stroke-width="2"/>
    <ellipse cx="18" cy="44" rx="8.5" ry="11.5" fill="url(#${p}-pw)" stroke="#fff3c4" stroke-width="1.8"/>
    <ellipse cx="38" cy="25" rx="8.5" ry="12.5" fill="url(#${p}-pw)" stroke="#fff3c4" stroke-width="1.8"/>
    <ellipse cx="62" cy="25" rx="8.5" ry="12.5" fill="url(#${p}-pw)" stroke="#fff3c4" stroke-width="1.8"/>
    <ellipse cx="82" cy="44" rx="8.5" ry="11.5" fill="url(#${p}-pw)" stroke="#fff3c4" stroke-width="1.8"/>
  </svg>`;
}

function tangShieldSvg(p: string): string {
  return `<svg viewBox="0 0 100 110" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-sg" cx="38%" cy="28%" r="72%">
        <stop offset="0%" stop-color="#3a7ab8" stop-opacity=".92"/>
        <stop offset="58%" stop-color="#193b6b" stop-opacity=".92"/>
        <stop offset="100%" stop-color="#0d1e40" stop-opacity=".95"/>
      </radialGradient>
      <linearGradient id="${p}-sr" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff7cc"/>
        <stop offset="52%" stop-color="#e8b858"/>
        <stop offset="100%" stop-color="#9e621c"/>
      </linearGradient>
    </defs>
    <path d="M50 8 L88 22 Q86 74 50 98 Q14 74 12 22 Z" fill="url(#${p}-sg)" stroke="url(#${p}-sr)" stroke-width="4" stroke-linejoin="round"/>
    <path d="M50 16 L80 27 Q78 68 50 88 Q22 68 20 27 Z" stroke="#9cf2ff" stroke-width="1.2" opacity=".48"/>
    <path d="M58 28 A22 22 0 1 0 70 60 A20 20 0 0 1 58 28 Z" fill="#fff2b8"/>
    <path d="M62 34 L64.5 41.5 L72 44 L64.5 46.5 L62 54 L59.5 46.5 L52 44 L59.5 41.5 Z" fill="#ffffff"/>
  </svg>`;
}

function tangAstrolabeSvg(p: string): string {
  return `<svg viewBox="0 0 340 340" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-ag" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#ffe7a3" stop-opacity=".22"/>
        <stop offset="62%" stop-color="#7ee8e2" stop-opacity=".12"/>
        <stop offset="100%" stop-color="#7ee8e2" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${p}-al" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#fff6cc"/>
        <stop offset="50%" stop-color="#e8ba5e"/>
        <stop offset="100%" stop-color="#9df5ef"/>
      </linearGradient>
    </defs>
    <circle cx="170" cy="170" r="158" fill="url(#${p}-ag)"/>
    <circle cx="170" cy="170" r="146" stroke="url(#${p}-al)" stroke-width="2.6" opacity=".82"/>
    <circle cx="170" cy="170" r="134" stroke="#ffe8a8" stroke-width="1.3" stroke-dasharray="6 12" opacity=".68"/>
    <circle cx="170" cy="170" r="122" stroke="#a6f5ef" stroke-width="1" opacity=".42"/>
    ${Array.from({ length: 12 }, (_, i) => {
      const a = (i * 30 - 90) * Math.PI / 180;
      const x = (170 + Math.cos(a) * 146).toFixed(1);
      const y = (170 + Math.sin(a) * 146).toFixed(1);
      if (i % 3 === 0) {
        return `<path d="M${x} ${Number(y) - 8} L${Number(x) + 3} ${Number(y) - 3} L${Number(x) + 8} ${y} L${Number(x) + 3} ${Number(y) + 3} L${x} ${Number(y) + 8} L${Number(x) - 3} ${Number(y) + 3} L${Number(x) - 8} ${y} L${Number(x) - 3} ${Number(y) - 3} Z" fill="#fff7cc"/>`;
      }
      return `<circle cx="${x}" cy="${y}" r="3.2" fill="${i % 2 ? '#aef7f0' : '#ffe49e'}"/>`;
    }).join('')}
  </svg>`;
}

function decorateTang(actor: HTMLElement, level: number) {
  actor.classList.add('tang');
  const scope = 'tg' + (++fxSeq);
  for (const r of REWARDS) {
    if (r.level > level) break;
    const layer = h('div', { class: 'tang-' + r.id, 'aria-hidden': 'true' });
    switch (r.id) {
      case 'smile': layer.appendChild(h('i', { html: tangFishSvg(scope) })); break;
      case 'trail':
        for (let i = 0; i < 3; i++) layer.appendChild(h('i', { html: tangPawSvg(scope + i) }));
        break;
      case 'tint': layer.appendChild(h('i', { html: tangShieldSvg(scope) })); break;
      case 'royal':
        layer.innerHTML = tangAstrolabeSvg(scope);
        break;
      default: continue;
    }
    actor.appendChild(layer);
  }
}
