import { REWARDS, type Reward } from '../../core/collection';
import { h } from './dom';
import { icon } from './icons';

// 装饰只附在角色容器上，沿用原有出招和胜负状态，不修改任何战斗参数。
export function decorateHero(actor: HTMLElement, level: number, preview?: Reward, tangCat = false) {
  if (preview) actor.classList.add('look-preview-' + preview.id);
  if (tangCat) return decorateTang(actor, level);
  for (const reward of REWARDS) {
    if (reward.level > level || reward.id === 'base') continue;
    actor.classList.add('look-' + reward.id);
    if (reward.id === 'tint') continue;
    const layer = h('div', { class: 'look-fx look-fx-' + reward.id, 'aria-hidden': 'true' });
    switch (reward.id) {
      case 'smile':
        layer.appendChild(h('span', null, '★ᴗ★'));
        break;
      case 'royal':
        layer.appendChild(icon('crown', 76));
        for (let i = 0; i < 8; i++) {
          layer.appendChild(h('i', { style: { transform: 'rotate(' + (i * 45) + 'deg)' } }));
        }
        break;
      case 'trail':
      case 'jump':
        for (let i = 0; i < 3; i++) layer.appendChild(h('i'));
        break;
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
