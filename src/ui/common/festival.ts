import { COSTUMES, PARTY_EVERY, SURPRISES } from '../../core/progression/festival';
import { h, onTap } from './dom';

let suitSeq = 0;

function costumeSvg(index: number, p: string): string {
  switch (index) {
    case 0: // 恐龙睡衣：柔光绒感草绿恐龙帽兜与背棘
      return `<svg viewBox="0 0 370 438" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="${p}-d" cx="38%" cy="28%" r="72%"><stop offset="0%" stop-color="#9ee878"/><stop offset="58%" stop-color="#37a86b"/><stop offset="100%" stop-color="#175946"/></radialGradient>
          <linearGradient id="${p}-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffe580"/><stop offset="100%" stop-color="#e38624"/></linearGradient>
        </defs>
        <path d="M132 76 L92 22 L88 86 L28 70 L54 132 L10 144 L56 204 L18 232 L76 274 L48 320 L118 350 L176 168 Z" fill="url(#${p}-s)"/>
        <path d="M104 184 Q76 250 92 330 Q30 340 12 296 Q14 388 130 390 L214 358 L230 164 Z" fill="url(#${p}-d)"/>
        <path d="M118 248 Q18 214 48 104 C74 28 158 10 230 28 C280 40 318 68 338 110 C252 68 164 110 118 248 Z" fill="url(#${p}-d)"/>
        <circle cx="192" cy="64" r="24" fill="#fffdf6"/><circle cx="201" cy="64" r="10.5" fill="#182a3d"/><circle cx="204" cy="60" r="3.5" fill="#fff"/>
        <path d="M248 102 L264 122 L274 106 M288 108 L302 128 L314 114" fill="#fffdf6"/>
        <circle cx="96" cy="108" r="13" fill="#fff" opacity=".24"/><circle cx="76" cy="144" r="8" fill="#fff" opacity=".2"/>
      </svg>`;
    case 1: // 太空头盔：弧面透明玻璃罩 + 鎏金颈环与星光反光（紧裁头部视野框，按角色头锚点精准套头）
      return `<svg viewBox="45 6 280 296" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="${p}-gl" cx="34%" cy="26%" r="68%"><stop offset="0%" stop-color="#ffffff" stop-opacity=".46"/><stop offset="55%" stop-color="#9cf2ff" stop-opacity=".16"/><stop offset="100%" stop-color="#3c98e8" stop-opacity=".36"/></radialGradient>
          <linearGradient id="${p}-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e8fdff"/><stop offset="50%" stop-color="#76d8ff"/><stop offset="100%" stop-color="#3c73c4"/></linearGradient>
          <linearGradient id="${p}-col" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#d49635"/><stop offset="50%" stop-color="#fff0a8"/><stop offset="100%" stop-color="#b5701c"/></linearGradient>
        </defs>
        <circle cx="185" cy="146" r="132" fill="url(#${p}-gl)" stroke="url(#${p}-rim)" stroke-width="8"/>
        <path d="M96 92 A106 106 0 0 1 178 40" stroke="#ffffff" stroke-width="10" stroke-linecap="round" opacity=".68"/>
        <circle cx="114" cy="118" r="7" fill="#fff" opacity=".65"/>
        <path d="M98 256 Q185 288 272 256 L264 274 Q185 304 106 274 Z" fill="url(#${p}-col)"/>
        <circle cx="185" cy="280" r="8" fill="#7ff7ff"/>
      </svg>`;
    case 2: // 海盗帽：立挺深蓝绒帽 + 鎏金帽檐 + 星锚纹章（去 Emoji）
      return `<svg viewBox="0 0 370 220" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="${p}-hat" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3f3a6e"/><stop offset="65%" stop-color="#221e44"/><stop offset="100%" stop-color="#131029"/></linearGradient>
          <linearGradient id="${p}-gld" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff4b8"/><stop offset="52%" stop-color="#f2b846"/><stop offset="100%" stop-color="#9e5c14"/></linearGradient>
          <linearGradient id="${p}-pl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff8c7a"/><stop offset="100%" stop-color="#c42c44"/></linearGradient>
        </defs>
        <path d="M254 58 C294 20 332 22 346 46 C318 52 296 70 278 96 Z" fill="url(#${p}-pl)"/>
        <path d="M46 138 C64 42 126 16 185 24 C244 16 306 42 324 138 Q185 170 46 138 Z" fill="url(#${p}-hat)" stroke="url(#${p}-gld)" stroke-width="7" stroke-linejoin="round"/>
        <path d="M38 134 Q185 178 332 134 Q316 166 185 184 Q54 166 38 134 Z" fill="url(#${p}-gld)"/>
        <path d="M185 62 L192 84 L214 91 L192 98 L185 120 L178 98 L156 91 L178 84 Z" fill="#fff4bd"/>
        <circle cx="185" cy="91" r="7" fill="#f0b23c"/>
      </svg>`;
    case 3: // 魔法披风：深紫天鹅绒星图斗篷 + 鎏金星扣
      return `<svg viewBox="0 0 370 438" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="${p}-cp" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#6b38b8"/><stop offset="55%" stop-color="#3b1d7a"/><stop offset="100%" stop-color="#1b0e42"/></linearGradient>
          <linearGradient id="${p}-tr" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff2b0"/><stop offset="100%" stop-color="#d48e28"/></linearGradient>
        </defs>
        <path d="M104 146 Q185 128 266 146 L354 398 Q266 426 185 390 Q104 426 16 398 Z" fill="url(#${p}-cp)" stroke="url(#${p}-tr)" stroke-width="6" stroke-linejoin="round"/>
        <path d="M84 260 L88 271 L99 275 L88 279 L84 290 L80 279 L69 275 L80 271 Z" fill="#ffe799" opacity=".88"/>
        <path d="M294 294 L298 304 L308 308 L298 312 L294 322 L290 312 L280 308 L290 304 Z" fill="#c7f6ff" opacity=".85"/>
        <circle cx="62" cy="346" r="5" fill="#ffe799" opacity=".7"/>
        <circle cx="312" cy="358" r="5" fill="#ffe799" opacity=".7"/>
      </svg>`;
    case 4: // 黄金皇冠：立体鎏金宝石王冠（去 Emoji）
      return `<svg viewBox="0 0 260 140" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="${p}-cr" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff8cf"/><stop offset="48%" stop-color="#f5c04a"/><stop offset="100%" stop-color="#a86214"/></linearGradient>
          <linearGradient id="${p}-gm" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffd4e5"/><stop offset="50%" stop-color="#ff4d7d"/><stop offset="100%" stop-color="#9e1441"/></linearGradient>
        </defs>
        <path d="M40 108 L52 44 L96 76 L130 22 L164 76 L208 44 L220 108 Q130 126 40 108 Z" fill="url(#${p}-cr)" stroke="#703d0c" stroke-width="4" stroke-linejoin="round"/>
        <path d="M48 106 Q130 122 212 106 L208 122 Q130 136 52 122 Z" fill="#cf8624" stroke="#703d0c" stroke-width="3"/>
        <path d="M130 56 L142 78 L130 98 L118 78 Z" fill="url(#${p}-gm)" stroke="#fff2b8" stroke-width="2.5"/>
        <circle cx="52" cy="38" r="8" fill="#fff6c7" stroke="#8f5012" stroke-width="2.5"/>
        <circle cx="130" cy="18" r="10" fill="#fffbe0" stroke="#8f5012" stroke-width="2.5"/>
        <circle cx="208" cy="38" r="8" fill="#fff6c7" stroke="#8f5012" stroke-width="2.5"/>
      </svg>`;
    case 5: // 彩虹翅膀：柔光羽毛彩虹双翼
      return `<svg viewBox="0 0 540 320" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="${p}-rb" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ff7ea8"/>
            <stop offset="28%" stop-color="#ffe175"/>
            <stop offset="56%" stop-color="#7ef2a6"/>
            <stop offset="80%" stop-color="#73d5ff"/>
            <stop offset="100%" stop-color="#c994ff"/>
          </linearGradient>
        </defs>
        <path d="M242 206 C172 192 92 124 22 46 C76 58 134 94 176 132 C112 108 62 110 34 134 C90 156 144 176 196 190 C138 194 98 214 78 242 C142 252 198 244 244 228 Z" fill="url(#${p}-rb)" opacity=".92"/>
        <path d="M298 206 C368 192 448 124 518 46 C464 58 406 94 364 132 C428 108 478 110 506 134 C450 156 396 176 344 190 C402 194 442 214 462 242 C398 252 342 244 296 228 Z" fill="url(#${p}-rb)" opacity=".92"/>
        <path d="M230 206 C176 184 124 138 78 88 C126 116 174 152 222 184 Z" fill="#ffffff" opacity=".4"/>
        <path d="M310 206 C364 184 416 138 462 88 C414 116 366 152 318 184 Z" fill="#ffffff" opacity=".4"/>
      </svg>`;
    default: // 6: 熊猫套装：毛绒熊猫兜帽 + 嫩竹围巾背影
      return `<svg viewBox="0 0 370 438" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="${p}-pd" cx="40%" cy="28%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="72%" stop-color="#eef2f8"/><stop offset="100%" stop-color="#c3cedd"/></radialGradient>
          <radialGradient id="${p}-er" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#48556e"/><stop offset="100%" stop-color="#182030"/></radialGradient>
        </defs>
        <circle cx="84" cy="64" r="46" fill="url(#${p}-er)"/>
        <circle cx="286" cy="64" r="46" fill="url(#${p}-er)"/>
        <path d="M56 172 C56 64 112 24 185 24 C258 24 314 64 314 172 L322 368 Q185 416 48 368 Z" fill="url(#${p}-pd)" stroke="#232c42" stroke-width="8"/>
        <path d="M48 272 Q185 304 322 272 L326 322 Q185 352 44 322 Z" fill="url(#${p}-er)"/>
        <path d="M294 252 Q336 226 346 196 Q314 210 294 236 Z" fill="#5cc973"/>
      </svg>`;
  }
}

export function costume(index?: number) {
  if (index === undefined || !COSTUMES[index]) return null;
  const scope = 'ft' + (++suitSeq);
  const back = index === 0 || index === 3 || index === 5 || index === 6;
  return h('div', {
    class: 'ft-suit ft-suit-' + index + (back ? ' ft-suit-back' : ' ft-suit-front'),
    'aria-hidden': 'true',
    html: costumeSvg(index, scope),
  });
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
