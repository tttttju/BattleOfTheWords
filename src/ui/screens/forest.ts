import { guideButton } from '../common/guide';
import type { MountFn } from '../../app';
import { FOREST_ACCURACY, FOREST, forestProgress, unlocked } from '../../core/forest';
import { h, onTap } from '../common/dom';
import { icon } from '../common/icons';
import chest from '../battle/chest.svg';
import dragon from '../battle/cloud-dragon.svg';

export const mountForest: MountFn = (root, ctx, params) => {
  const progress = forestProgress();
  const total = progress.reduce((n, row) => n + row.filter(Boolean).length, 0);
  const next = progress.findIndex(row => !row[0]);
  let level = unlocked(params?.level, progress) ? Number(params.level) : next === -1 ? FOREST.length - 1 : next;
  const back = h('button', { class: 'btn', type: 'button' }, icon('arrowLeft'), '回大厅');
  const start = h('button', { class: 'btn btn-primary', type: 'button' }, '选题出发');
  onTap(back, () => { ctx.audio.play('tap'); ctx.go('home'); });
  onTap(start, () => { ctx.audio.play('tap'); ctx.go('setup', { level }); });
  const title = h('strong', { class: 'cn-strong' });
  const goal = h('div', null);
  const tasks = h('div', { class: 'fr-tasks' });
  const nodes = FOREST.map((stage, i) => {
    const locked = !unlocked(i, progress);
    const art = stage.kind === 'chest' ? chest : stage.kind === 'dragon' ? dragon : null;
    const node = h('button', {
      type: 'button', class: 'fr-node cn-strong', disabled: locked,
      style: { left: (80 + i * 360) + 'px', top: (i % 2 ? 193 : 403) + 'px' },
    },
    h('span', { class: 'fr-medal' }, art ? h('img', { src: art, alt: '' }) : icon((['sparkle','bolt','shield'] as const)[i], 92)),
    h('span', { class: 'fr-name' }, (i + 1) + ' · ' + stage.name),
    h('span', { class: 'fr-stars' }, locked ? '待解锁' : progress[i].map(s => s ? '★' : '☆').join(' ')));
    onTap(node, () => { ctx.audio.play('tap'); level = i; refresh(); });
    return node;
  });
  function refresh() {
    const stage = FOREST[level];
    nodes.forEach((node,i) => node.setAttribute('aria-pressed', String(level === i)));
    title.textContent = '第 ' + (level + 1) + ' 关　' + stage.name;
    goal.textContent = stage.goal;
    tasks.textContent = '';
    ['通关', '全队正确率 ≥ ' + FOREST_ACCURACY + '%', stage.challenge].forEach((task,i) => {
      tasks.appendChild(h('span', { class: progress[level][i] ? 'earned' : '' }, (progress[level][i] ? '★ ' : '☆ ') + task));
    });
    start.textContent = progress[level][0] ? '再闯一次' : '选题出发';
  }
  refresh();
  root.appendChild(h('div', { class: 'fr-map' },
    h('div', { class: 'fr-head cn-strong' }, back,
      h('div', null, h('small', null, '星火远征　/　第一章'), '森林学院'),
      h('span', null, '★ ' + total + ' / 15')),
    guideButton(root, ctx, 'forest', { get level() { return level; } }),
    nodes,
    h('div', { class: 'fr-info' }, h('div', null, title, goal, tasks), start)));
};
