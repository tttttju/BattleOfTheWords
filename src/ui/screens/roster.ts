import { loadRoster, saveRoster } from '../../core/platform/storage';
import { h, onTap } from '../common/dom';

export function rosterButton(label: string, action: () => void): HTMLButtonElement {
  const button = h('button', { type: 'button', class: 'btn btn-ghost' }, label);
  onTap(button, action);
  return button;
}

export function selectPlayer(root: HTMLElement, title: string, excluded: string, choose: (name: string) => void, archives?: string[]): void {
  const grid = h('div', { class: 'sc-roster-grid' });
  const input = h('input', { class: 'sc-name-input', maxlength: 8, placeholder: '输入名字' });
  const panel = h('section', { class: 'panel sc-roster-panel', role: 'dialog', 'aria-label': title });
  const mask = h('div', { class: 'sc-roster-mask' }, panel);
  const done = (name: string) => {
    if ((!name && !archives) || name === excluded) return;
    mask.remove();
    choose(name);
  };
  const confirm = rosterButton('确定', () => done(input.value.trim()));
  const validate = () => { confirm.disabled = !input.value.trim() || input.value.trim() === excluded; };
  input.addEventListener('input', validate);
  validate();
  let page = 0;
  const render = () => {
    grid.textContent = '';
    const names = Array.from(new Set([...(archives ?? []), ...loadRoster()]));
    const size = archives ? 9 : Math.max(names.length, 1);
    const pages = Math.ceil(names.length / size);
    page = Math.max(0, Math.min(pages - 1, page));
    for (const name of names.slice(page * size, (page+1) * size)) {
      const button = rosterButton(name || '游客', () => done(name));
      button.disabled = name === excluded;
      grid.appendChild(button);
    }
    panel.textContent = '';
    panel.appendChild(h('div', { class: 'sc-roster-head' }, h('h2', null, title),
      rosterButton('编辑名单', edit), rosterButton('关闭', () => mask.remove())));
    panel.appendChild(grid);
    if (pages > 1) {
      const prev = rosterButton('上一页', () => { page--; render(); });
      const next = rosterButton('下一页', () => { page++; render(); });
      prev.disabled = page === 0;
      next.disabled = page === pages - 1;
      panel.appendChild(h('div', { class: 'sc-roster-head' }, prev, (page+1) + ' / ' + pages, next));
    }
    panel.appendChild(h('div', { class: 'sc-roster-head' }, input, confirm));
  };
  const edit = () => {
    panel.textContent = '';
    const field = h('textarea', { placeholder: '每行一个名字，可从 Excel 或 WPS 粘贴一列', 'aria-label': '玩家名单' });
    field.value = loadRoster().join('\n');
    panel.appendChild(h('h2', null, '编辑玩家名单'));
    panel.appendChild(field);
    panel.appendChild(h('div', { class: 'sc-roster-head' }, rosterButton('保存名单', () => {
      saveRoster(field.value);
      render();
    }), rosterButton('取消', render)));
    field.focus();
  };
  render();
  root.appendChild(mask);
}
