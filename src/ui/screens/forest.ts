import { bossArt } from '../common/legend';
import { guideButton } from '../common/guide';
import type { MountFn } from '../../app';
import { ACADEMY_SIZE, FOREST_ACCURACY, FOREST, forestProgress, stageView, unlocked } from '../../core/modes/forest';
import { h, onTap } from '../common/dom';
import { backButton } from '../common/back-button';
import { icon } from '../common/icons';
import chest from '../../assets/coop/starlight-chest.webp';
import dragon from '../../assets/coop/cloud-dragon.webp';
import campMapUrl from '../../assets/forest-camp-map.webp';
import { campStage, loadCampKeepsakes, loadCampRun, restartCampRun } from '../../core/modes/forest-camp';
import { FEAT_CAMP } from '../../core/platform/features';
import { getPlaytimeStatus } from '../../core/learning/playtime';
import { quickForestBattle } from '../../core/battle/quick';
import { openRestLockModal } from '../modals/playtime-modal';

export const mountForest: MountFn = (root, ctx, params) => {
  ctx.audio.startBgm('lobby');
  const progress = forestProgress();
  const total = progress.reduce((n, row) => n + row.filter(Boolean).length, 0);
  const next = progress.findIndex(row => !row[0]);
  let level = unlocked(params?.level, progress) ? Number(params.level) : next === -1 ? FOREST.length - 1 : next;
  let solo = Boolean(params?.solo);
  let storyOpen = FEAT_CAMP && Boolean(params?.story);
  let storyConfirm = false;
  const storyLayer = h('div', { class: 'fr-story-layer', hidden: true });
  const back = backButton('回大厅');
  const start = h('button', { class: 'btn btn-primary', type: 'button' }, '直接出发') as HTMLButtonElement;
  const pickSetup = h('button', { class: 'btn btn-ghost fr-pick-btn', type: 'button' }, '换题 / 换人') as HTMLButtonElement;
  const coopBtn = h('button', { class: 'fr-mode-btn cn-strong', type: 'button' }, '双人合作') as HTMLButtonElement;
  const soloBtn = h('button', { class: 'fr-mode-btn cn-strong', type: 'button' }, '单人闯关') as HTMLButtonElement;
  const modeSwitch = h('div', { class: 'fr-mode-switch', role: 'group', 'aria-label': '闯关人数' }, coopBtn, soloBtn);
  onTap(coopBtn, () => { if (!solo) return; ctx.audio.play('tap'); solo = false; refresh(); });
  onTap(soloBtn, () => { if (solo) return; ctx.audio.play('tap'); solo = true; refresh(); });
  onTap(pickSetup, () => {
    if (pickSetup.disabled) return;
    ctx.audio.play('tap');
    ctx.go('setup', { level, solo });
  });
  onTap(start, () => {
    if (start.disabled) return;
    ctx.audio.play('tap');
    const launch = () => ctx.go('battle', quickForestBattle(ctx.settings, level, solo));
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onUnlocked: launch,
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    launch();
  });
  const actionBtn = (label: string, cls: string, fn: () => void) => {
    const b = h('button', { type: 'button', class: 'btn ' + cls }, label);
    onTap(b, () => { ctx.audio.play('tap'); fn(); });
    return b;
  };
  const storyBtn = FEAT_CAMP
    ? actionBtn('探索故事', 'fr-story-open', () => { storyOpen = true; storyConfirm = false; renderStory(); })
    : null;
  const sparkRunBtn = actionBtn('星火奇遇', 'fr-spark-open', () => { ctx.go('spark-run'); });
  onTap(back, () => { ctx.audio.play('tap'); ctx.go('home'); });
  function closeStory(): void {
    storyOpen = false;
    storyConfirm = false;
    storyLayer.hidden = true;
    storyLayer.textContent = '';
  }
  function launchStory(restart: boolean): void {
    const launch = () => {
      if (restart) restartCampRun();
      closeStory();
      ctx.go('camp');
    };
    if (getPlaytimeStatus().locked) {
      openRestLockModal(root, ctx, {
        onUnlocked: launch,
        restLabel: '好的，回大厅',
        onRest: () => ctx.go('home'),
      });
      return;
    }
    launch();
  }
  function renderStory(): void {
    if (!FEAT_CAMP || !storyOpen) return;
    storyLayer.hidden = false;
    storyLayer.textContent = '';
    const loaded = loadCampRun();
    const keepsake = loadCampKeepsakes()[0] || null;
    const cover = h('div', { class: 'fr-story-cover', style: { backgroundImage: `url(${campMapUrl})` } });
    const close = actionBtn('关闭', 'fr-story-close', closeStory);
    if (storyConfirm) {
      cover.appendChild(h('div', { class: 'fr-story-kicker' }, '探索故事 · 第一关'));
      cover.appendChild(h('h2', { class: 'fr-story-title cn-strong' }, '重新开始探索？'));
      cover.appendChild(h('p', { class: 'fr-story-lead' }, '会重新开始一轮，不影响别的玩家；之前的营地回信纪念会保留下来。'));
      cover.appendChild(h('div', { class: 'fr-story-actions' },
        actionBtn('取消', 'fr-story-cancel', () => { storyConfirm = false; renderStory(); }),
        actionBtn('确定重新开始', 'btn-primary fr-story-go', () => launchStory(true))));
      cover.appendChild(close);
      storyLayer.appendChild(cover);
      return;
    }
    cover.appendChild(h('div', { class: 'fr-story-kicker' }, '探索故事 · 第一关'));
    cover.appendChild(h('h2', { class: 'fr-story-title cn-strong' }, '消失的森林营地'));
    cover.appendChild(h('p', { class: 'fr-story-lead' }, '雾里有三座小屋，屋顶的灯轮流闪烁。芽的营地搬去了哪一座？找来证据，换零件试灯，再把修灯的零件送到湖上。'));
    cover.appendChild(h('div', { class: 'fr-story-tags' },
      h('span', null, '找线索'),
      h('span', null, '换零件试灯'),
      h('span', null, '小船与吊篮'),
      h('span', null, '新任务')));
    if (keepsake) {
      cover.appendChild(h('div', { class: 'fr-story-keepsake' },
        h('strong', null, '营地回信 · 通关纪念'),
        ...keepsake.lines.map((line) => h('p', null, line)),
        keepsake.letter ? h('em', null, keepsake.letter) : null));
    }
    const actions = h('div', { class: 'fr-story-actions' });
    if (loaded) {
      const stageText = campStage(loaded.run) === 'commission-done' ? '上次已经走完了送修塔灯和新任务。'
        : loaded.run.transport.mainDelivered ? '上次塔灯已经亮了，新任务还在等你。'
        : '上次的探索已经存好，接着找营地。';
      cover.appendChild(h('p', { class: 'fr-story-progress' }, stageText));
      actions.appendChild(actionBtn('继续探索', 'btn-primary fr-story-go', () => launchStory(false)));
      actions.appendChild(actionBtn('重新开始', 'fr-story-restart', () => { storyConfirm = true; renderStory(); }));
    } else {
      actions.appendChild(actionBtn('去找营地', 'btn-primary fr-story-go', () => launchStory(false)));
    }
    cover.appendChild(actions);
    cover.appendChild(close);
    storyLayer.appendChild(cover);
  }
  const onStoryKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    if (!storyOpen) return;
    if (storyConfirm) { storyConfirm = false; renderStory(); }
    else closeStory();
  };
  document.addEventListener('keydown', onStoryKey);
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
    pickSetup.disabled = !stage;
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
    ['通关', (solo ? '正确率达到 ' : '全队正确率达到 ') + FOREST_ACCURACY + '%', stage.challenge].forEach((task,i) => {
      tasks.appendChild(h('span', { class: progress[level][i] ? 'earned' : '' }, (progress[level][i] ? '★ ' : '☆ ') + task));
    });
    start.textContent = progress[level][0] ? '再闯一次' : '直接出发';
  }
  refresh();
  root.appendChild(map);
  root.appendChild(storyLayer);
  renderStory();
  map.append(
    h('div', { class: 'fr-head cn-strong' },
      h('div', { class: 'fr-head-left' }, back, guideButton(root, ctx, 'forest', { get level() { return Math.max(0, level); } })),
      heading,
      h('div', { class: 'fr-head-right' }, sparkRunBtn, storyBtn, h('span', { class: 'fr-star-count' }, '★ ' + total + ' / ' + FOREST.length * 3))),
    ...nodes, prev, more,
    h('div', { class: 'fr-info' },
      h('div', { class: 'fr-info-copy' }, title, goal, tasks),
      h('div', { class: 'fr-info-actions' }, modeSwitch, pickSetup, start)));
  return () => { document.removeEventListener('keydown', onStoryKey); };
};
