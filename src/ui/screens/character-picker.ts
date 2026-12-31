import { CHARACTERS } from '../../characters';
import { loadCharacterPreset, loadUploadedCharacter, selectCharacterPreset } from '../../core/progression/custom-character';
import type { CustomCharacterId } from '../../core/types';
import { CHARACTER_PRESETS } from '../../data/character-presets';
import { h, onTap } from '../common/dom';
import { editCharacter } from './character-editor';

export function pickExtraCharacter(root: HTMLElement, slot: CustomCharacterId, active: boolean, done: () => void): void {
  const current = active ? loadCharacterPreset(slot) : null;
  const uploaded = loadUploadedCharacter(slot);
  const title = `${slot === 'pet-p1' ? 'P1' : 'P2'} 更多角色`;
  const close = h('button', { type: 'button', class: 'btn btn-ghost' }, '关闭');
  const edit = h('button', { type: 'button', class: 'btn btn-ghost' }, uploaded ? '修改自建角色' : '上传照片做角色');
  const saved = uploaded ? h('button', { type: 'button', class: 'btn btn-ghost', 'aria-pressed': String(active && !current) },
    `使用「${uploaded.name}」`) : null;
  const panel = h('section', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, class: 'panel sc-preset-picker' },
    h('div', { class: 'sc-preset-head' }, h('h2', { class: 'cn-strong' }, title), close),
    h('div', { class: 'sc-preset-roster' }, CHARACTER_PRESETS.map(preset => {
      const card = h('button', {
        class: 'sc-preset-card', type: 'button', 'aria-pressed': String(current?.id === preset.id),
      },
      h('img', { src: preset.image, alt: '', draggable: 'false' }),
      h('strong', { class: 'cn-strong' }, preset.name),
      h('span', null, preset.title),
      h('small', null, preset.moveName));
      card.style.setProperty('--preset-accent', CHARACTERS[preset.base].color);
      onTap(card, () => {
        selectCharacterPreset(slot, preset.id);
        mask.remove();
        done();
      });
      return card;
    })),
    h('div', { class: 'sc-preset-custom' }, saved, edit));
  const mask = h('div', { class: 'sc-roster-mask' }, panel);
  onTap(close, () => mask.remove());
  onTap(edit, () => {
    mask.remove();
    editCharacter(root, slot, done);
  });
  if (saved) onTap(saved, () => {
    selectCharacterPreset(slot, null);
    mask.remove();
    done();
  });
  root.appendChild(mask);
}
