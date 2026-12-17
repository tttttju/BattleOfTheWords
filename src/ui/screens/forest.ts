import { bossArt } from '../common/legend';
import { guideButton } from '../common/guide';
import type { MountFn } from '../../app';
import { ACADEMY_SIZE, FOREST_ACCURACY, FOREST, forestProgress, stageView, unlocked } from '../../core/forest';
import { h, onTap } from '../common/dom';
import { icon } from '../common/icons';
import chest from '../battle/chest.svg';
import dragon from '../battle/cloud-dragon.svg';

export const mountForest: MountFn = (root, ctx, params) => {
  ctx.audio.startBgm('lobby');
  const progress = forestProgress();
  const total = progress.reduce((n, row) => n + row.filter(Boolean).length, 0);
  const next = progress.findIndex(row => !row[0]);
  let level = unlocked(params?.level, progress) ? Number(params.level) : next === -1 ? FOREST.length - 1 : next;
  let solo = Boolean(params?.solo);
  const back = h('button', { class: 'btn', type: 'button' }, icon('arrowLeft'), '回大厅');
  const start = h('button', { class: 'btn btn-primary', type: 'button' }, '选题出发');
  const coopBtn = h('button', { class: 'fr-mode-btn cn-strong', type: 'button' }, '双人合作') as HTMLButtonElement;
  const soloBtn = h('button', { class: 'fr-mode-btn cn-strong', type: 'button' }, '单人闯关') as HTMLButtonElement;
  const modeSwitch = h('div', { class: 'fr-mode-switch', role: 'group', 'aria-label': '闯关人数' }, coopBtn, soloBtn);
  onTap(coopBtn, () => { if (!solo) return; ctx.audio.play('tap'); solo = false; refresh(); });
  onTap(soloBtn, () => { if (solo) return; ctx.audio.play('tap'); solo = true; refresh(); });
  onTap(back, () => { ctx.audio.play('tap'); ctx.go('home'); });
  onTap(start, () => { ctx.audio.play('tap'); ctx.go('setup', { level, solo }); });
  const title = h('strong', { class: 'cn-strong' });
  const goal = h('div', null);
  const tasks = h('div', { class: 'fr-tasks' });
  const pages = [0, ACADEMY_SIZE, ACADEMY_SIZE + 4, FOREST.length];
  const pageOf = (index: number) => pages.findIndex(end => end > index) - 1;
  let page = pageOf(level);
  const heading = h('div', null);
  const map = h('div', { class: 'fr-map' });
  const prev = h('button', { class: 'fr-page fr-prev' }, '上一页');
  const more = h('button', { class: 'fr-page fr-next' }, '下一页');
  function flip(delta: number) {
    if (page + delta < 0 || page + delta >= pages.length - 1) return;
    page += delta;
    const first = pages[page];
    level = unlocked(first, progress) ? first : -1;
    ctx.audio.play('tap');
    refresh();
  }
  onTap(prev, () => flip(-1));
  onTap(more, () => flip(1));
  const nodes = FOREST.map((stage, i) => {
    const locked = !unlocked(i, progress);
    const art = bossArt(i, stage.world) ?? (stage.kind === 'chest' ? chest : stage.kind === 'dragon' ? dragon : null);
    const sheet = pageOf(i);
    const slot = i - pages[sheet];
    const count = pages[sheet + 1] - pages[sheet];
    const node = h('button', {
      type: 'button', class: 'fr-node cn-strong', disabled: locked,
      style: { left: (800 + (slot - (count - 1) / 2) * 360) + 'px', top: (i % 2 ? 193 : 403) + 'px' },
    },
    h('span', { class: 'fr-medal' }, art ? h('img', { src: art, alt: '' }) : icon((['sparkle','bolt','shield'] as const)[i], 92)),
    h('span', { class: 'fr-name' }, (i + 1) + ' · ' + stage.name),
    h('span', { class: 'fr-stars' }, locked ? '待解锁' : progress[i].map(s => s ? '★' : '☆').join(' ')));
    onTap(node, () => { ctx.audio.play('tap'); level = i; refresh(); });
    return node;
  });
  function refresh() {
    prev.disabled = page === 0;
    more.disabled = page === pages.length - 2;
    nodes.forEach((node,i) => { node.hidden = pageOf(i) !== page; });
    heading.textContent = '';
    heading.append(h('small', null, '星火远征　/　第 ' + (page+1) + ' 页'), ['森林学院','奇幻群岛','云端之路'][page]);
    coopBtn.classList.toggle('on', !solo);
    soloBtn.classList.toggle('on', solo);
    coopBtn.setAttribute('aria-pressed', String(!solo));
    soloBtn.setAttribute('aria-pressed', String(solo));
    const stage = stageView(level, solo);
    map.style.setProperty('--realm', stage?.world?.color ?? 'transparent');
    start.disabled = !stage;
    if (!stage) {
      title.textContent = '前方还有新世界！';
      goal.textContent = '先通关第 ' + (next + 1) + ' 关，再来探险吧';
      tasks.textContent = '';
      start.textContent = '待解锁';
      return;
    }
    nodes.forEach((node,i) => node.setAttribute('aria-pressed', String(level === i)));
    title.textContent = '第 ' + (level + 1) + ' 关　' + stage.name + (solo ? ' · 单人' : '');
    goal.textContent = stage.goal + (stage.world ? (progress[level][0] ? '　已收集 · ' : '　通关得 · ') + stage.world.prize : '');
    tasks.textContent = '';
    ['通关', (solo ? '正确率 ≥ ' : '全队正确率 ≥ ') + FOREST_ACCURACY + '%', stage.challenge].forEach((task,i) => {
      tasks.appendChild(h('span', { class: progress[level][i] ? 'earned' : '' }, (progress[level][i] ? '★ ' : '☆ ') + task));
    });
    start.textContent = progress[level][0] ? '再闯一次' : '选题出发';
  }
  refresh();
  root.appendChild(map);
  map.append(
    h('div', { class: 'fr-head cn-strong' }, back,
      heading,
      h('span', null, '★ ' + total + ' / ' + FOREST.length * 3)),
    guideButton(root, ctx, 'forest', { get level() { return Math.max(0, level); } }),
    ...nodes, prev, more,
    h('div', { class: 'fr-info' },
      h('div', { class: 'fr-info-copy' }, title, goal, tasks),
      h('div', { class: 'fr-info-actions' }, modeSwitch, start)));
};
