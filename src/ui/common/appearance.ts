import { REWARDS, type Reward } from '../../core/collection';
import { h } from './dom';
import { icon } from './icons';

// 装饰只附在角色容器上，沿用原有出招和胜负状态，不修改任何战斗参数。
export function decorateHero(actor: HTMLElement, level: number, preview?: Reward) {
  if (preview) actor.classList.add('look-preview-' + preview.id);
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
