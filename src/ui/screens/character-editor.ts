import { CHARACTERS, CHARACTER_IDS } from '../../characters';
import { loadCustomCharacter, saveCustomCharacter } from '../../core/custom-character';
import type { BuiltinCharacterId, CustomCharacterId } from '../../core/types';
import { h, onTap } from '../common/dom';

// 保留原图比例和透明通道，限制本地存储占用。
async function prepareArtwork(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 512 / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const g = canvas.getContext('2d');
    if (!g) throw new Error('canvas');
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function editCharacter(root: HTMLElement, id: CustomCharacterId, done: () => void): void {
  const previous = loadCustomCharacter(id);
  let base: BuiltinCharacterId = previous?.base || (id === 'pet-p1' ? 'blaze' : 'frost');
  const images = { image: previous?.image || '', attack: previous?.attack || '',
    hit: previous?.hit || '', win: previous?.win || '', portrait: previous?.portrait || '' };
  let pending = 0;
  const preview = h('img', { class: 'custom-photo', alt: '角色预览' });
  const caption = h('strong', { class: 'custom-caption' });
  const name = h('input', { class: 'custom-name', maxlength: 6, placeholder: '角色名字', value: previous?.name || '', 'aria-label': '角色名字' });
  const move = h('input', { class: 'custom-name', maxlength: 8, placeholder: '大招名字（选填）',
    value: previous?.moveName || '', 'aria-label': '大招名字' });
  const message = h('p', { class: 'custom-status', 'aria-live': 'polite' });
  const save = h('button', { class: 'custom-confirm', type: 'button' }, '保存并出战');
  const stage = h('div', { class: 'custom-stage' }, preview, caption);
  const refresh = () => {
    caption.textContent = name.value.trim() || '我的角色';
    stage.style.setProperty('--custom-tint', CHARACTERS[base].color);
    save.disabled = !!pending || !images.image || !name.value.trim();
  };
  name.addEventListener('input', refresh);
  const show = (src: string) => { preview.src = src || CHARACTERS[base].portrait; };
  function picker(key: keyof typeof images, label: string) {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': label });
    const title = h('span', null, label);
    const state = h('small', null, images[key] ? '已添加 · 更换' : key === 'image' ? '选择图片' : '可选');
    const wrap = h('label', { class: 'custom-upload' + (images[key] ? ' is-filled' : '') }, title, state, file);
    file.addEventListener('change', async () => {
      const chosen = file.files && file.files[0];
      if (!chosen) return;
      file.disabled = true;
      pending++;
      refresh();
      try {
        const src = await prepareArtwork(chosen);
        images[key] = src;
        show(src);
        state.textContent = '已添加 · 更换';
        wrap.classList.add('is-filled');
        message.textContent = '';
      } catch {
        message.textContent = '图片无法读取，请选择 JPG、PNG 或 WebP。';
      } finally {
        pending--;
        file.value = '';
        file.disabled = false;
        refresh();
      }
    });
    return wrap;
  }
  const elements = h('div', { class: 'custom-elements', role: 'group', 'aria-label': '角色属性' });
  const labels = ['火', '冰', '雷', '钢', '叶', '星'];
  CHARACTER_IDS.forEach((value, i) => {
    const btn = h('button', { type: 'button', 'aria-pressed': String(base === value) }, labels[i]);
    btn.style.setProperty('--custom-tint', CHARACTERS[value].color);
    onTap(btn, () => {
      base = value;
      Array.from(elements.children).forEach(node => node.setAttribute('aria-pressed', String(node === btn)));
      show(images.image);
      refresh();
    });
    elements.appendChild(btn);
  });
  const cancel = h('button', { type: 'button', class: 'custom-cancel' }, '取消');
  const panel = h('section', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '自定义角色', class: 'custom-editor' },
    stage, h('div', { class: 'custom-form' },
      h('h2', null, '自定义角色'), h('p', null, '上传一张立绘即可出战，透明 PNG 或 WebP 可保留角色轮廓。'),
      h('div', { class: 'custom-fields' }, name, move),
      h('div', { class: 'custom-uploads' }, picker('image', '角色立绘'), picker('portrait', '选角头像'),
        picker('attack', '攻击'), picker('hit', '受击'), picker('win', '胜利')),
      h('p', null, '选择招式属性'), elements, message, h('div', { class: 'custom-actions' }, cancel, save)));
  const mask = h('div', { class: 'sc-roster-mask' }, panel);
  onTap(cancel, () => mask.remove());
  onTap(save, () => {
    if (save.disabled) return;
    try {
      saveCustomCharacter(id, { name: name.value.trim(), base, image: images.image, attack: images.attack || undefined,
        hit: images.hit || undefined, win: images.win || undefined, portrait: images.portrait || undefined,
        moveName: move.value.trim() || undefined });
    } catch {
      message.textContent = '本地空间不足或存储被禁用，请释放空间或开启本地存储再保存。';
      return;
    }
    mask.remove();
    done();
  });
  show(images.image);
  refresh();
  root.appendChild(mask);
}
