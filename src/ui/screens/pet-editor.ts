import { CHARACTERS, CHARACTER_IDS } from '../../characters';
import { loadPet, savePet } from '../../core/pets';
import type { BuiltinCharacterId, PetId } from '../../core/types';
import { h, onTap } from '../common/dom';

// 将照片裁成透明底的伙伴徽章，各姿态共用同一尺寸和锚点。
async function makePortrait(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 384;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('canvas');
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    g.beginPath();
    g.arc(192, 192, 184, 0, Math.PI * 2);
    g.fillStyle = '#e6dbc6';
    g.fill();
    g.clip();
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 12, 12, 360, 360);
    g.lineWidth = 12;
    g.strokeStyle = '#fff0ce';
    g.stroke();
    return canvas.toDataURL('image/webp', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function editPet(root: HTMLElement, id: PetId, done: () => void): void {
  const previous = loadPet(id);
  let base: BuiltinCharacterId = previous?.base || (id === 'pet-p1' ? 'blaze' : 'frost');
  const images = { image: previous?.image || '', attack: previous?.attack || '' };
  let pending = 0;
  const preview = h('img', { class: 'pet-photo', alt: '宠物头像预览' });
  const caption = h('strong', { class: 'pet-caption' });
  const name = h('input', { class: 'pet-name', maxlength: 6, placeholder: '给伙伴起个名字', value: previous?.name || '', 'aria-label': '伙伴名字' });
  const message = h('p', { class: 'pet-status', 'aria-live': 'polite' });
  const save = h('button', { class: 'pet-confirm', type: 'button' }, '保存并出战');
  const stage = h('div', { class: 'pet-stage' }, preview, caption);
  const refresh = () => {
    caption.textContent = name.value.trim() || '我的宠物';
    stage.style.setProperty('--pet-tint', CHARACTERS[base].color);
    save.disabled = !!pending || !images.image || !name.value.trim();
  };
  name.addEventListener('input', refresh);
  const show = (src: string) => { preview.src = src || CHARACTERS[base].portrait; };
  function picker(key: keyof typeof images, label: string) {
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp', 'aria-label': label });
    const title = h('span', null, label);
    const state = h('small', null, images[key] ? '已添加 · 更换' : key === 'image' ? '选择照片' : '可选');
    file.addEventListener('change', async () => {
      const chosen = file.files && file.files[0];
      if (!chosen) return;
      file.disabled = true;
      pending++;
      refresh();
      try {
        const src = await makePortrait(chosen);
        images[key] = src;
        show(src);
        state.textContent = '已添加 · 更换';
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
    return h('label', { class: 'pet-upload' }, title, state, file);
  }
  const elements = h('div', { class: 'pet-elements', role: 'group', 'aria-label': '伙伴属性' });
  const labels = ['火', '冰', '雷', '钢', '叶', '星'];
  CHARACTER_IDS.forEach((value, i) => {
    const btn = h('button', { type: 'button', 'aria-pressed': String(base === value) }, labels[i]);
    btn.style.setProperty('--pet-tint', CHARACTERS[value].color);
    onTap(btn, () => {
      base = value;
      Array.from(elements.children).forEach(node => node.setAttribute('aria-pressed', String(node === btn)));
      show(images.image);
      refresh();
    });
    elements.appendChild(btn);
  });
  const cancel = h('button', { type: 'button', class: 'pet-cancel' }, '取消');
  const panel = h('section', { role: 'dialog', 'aria-modal': 'true', 'aria-label': '定制宠物伙伴', class: 'pet-editor' },
    stage, h('div', { class: 'pet-form' },
      h('h2', null, '定制宠物伙伴'), h('p', null, '照片仅保存在这个浏览器。'),
      name, h('div', { class: 'pet-uploads' }, picker('image', '伙伴照片'), picker('attack', '出招照片')),
      h('p', null, '选择招式属性'), elements, message, h('div', { class: 'pet-actions' }, cancel, save)));
  const mask = h('div', { class: 'sc-roster-mask' }, panel);
  onTap(cancel, () => mask.remove());
  onTap(save, () => {
    if (save.disabled) return;
    try {
      savePet(id, { name: name.value.trim(), base, image: images.image, attack: images.attack || undefined });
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
