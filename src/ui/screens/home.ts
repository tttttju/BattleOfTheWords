import { openCollection } from './collection';
import { guideButton } from '../common/guide';
import { REVIEW_MIN } from '../../core/modes';
import { lastGame } from '../../core/last-game';
import { readKey, writeKey } from '../../core/kv';
import { icon, titleCrestSvg, type IconName } from '../common/icons';
import type { MountFn } from '../../app';
import { characterFor, type CharacterDef } from '../../characters';
import type { ThemeId } from '../../core/types';
import { h, onTap } from '../common/dom';
import { openHistoryModal } from '../common/history-modal';
import { openPlaytimeModal, openRestLockModal } from '../common/playtime-modal';
import { openSoundModal } from '../common/sound-modal';
import { buildReviewBattle, reviewStatus } from '../common/review';
import { formatRemainingBadge, getPlaytimeStatus } from '../../core/playtime';

const WORLDS: { id: ThemeId; label: string; symbol: IconName }[] = [
  { id: 'night', label: '星夜', symbol: 'moonStar' },
  { id: 'academy', label: '学院', symbol: 'sun' },
  { id: 'sunset', label: '黄昏', symbol: 'sunsetCloud' },
];

export const mountHome: MountFn = (root, ctx) => {
  root.classList.add('bg-stripes', 'sc-home');

  const p1 = characterFor(ctx.settings.chars.p1);
  const p2 = characterFor(ctx.settings.chars.p2);
  const timers: number[] = [];

  /* 左上角：三世界一眼直选分段胶囊 */
  const worldSwitch = h('div', { class: 'sc-world-switch', role: 'group', 'aria-label': '切换场景主题' });
  const worldBtns: { id: ThemeId; btn: HTMLButtonElement }[] = [];
  const syncWorlds = () => {
    const cur = ctx.settings.theme || 'night';
    for (let i = 0; i < worldBtns.length; i++) {
      const active = worldBtns[i].id === cur;
      worldBtns[i].btn.classList.toggle('on', active);
      worldBtns[i].btn.setAttribute('aria-pressed', String(active));
    }
  };
  for (let i = 0; i < WORLDS.length; i++) {
    const w = WORLDS[i];
    const btn = h(
      'button',
      { class: 'sc-world-btn', type: 'button', title: '切换到' + w.label + '主题' },
      icon(w.symbol, 26),
      h('span', null, w.label),
    ) as HTMLButtonElement;
    onTap(btn, () => {
      if ((ctx.settings.theme || 'night') === w.id) return;
      ctx.audio.play('tap');
      ctx.updateSettings({ theme: w.id });
      syncWorlds();
    });
    worldBtns.push({ id: w.id, btn });
    worldSwitch.appendChild(btn);
  }
  syncWorlds();

  /* 右上角：功能工具坞 */
  const muteBtn = h(
    'button',
    { class: 'icon-btn sc-tool-icon', type: 'button', title: ctx.settings.muted ? '开启声音' : '静音' },
    icon(ctx.settings.muted ? 'volumeOff' : 'volumeOn', 30),
  );
  const fsBtn = h('button', { class: 'icon-btn sc-tool-icon', type: 'button', title: '全屏' }, icon('fullscreen', 28));
  onTap(muteBtn, () => {
    const next = !ctx.settings.muted;
    if (next) ctx.audio.play('tap');
    ctx.updateSettings({ muted: next });
    if (!next) ctx.audio.play('tap');
    muteBtn.textContent = '';
    muteBtn.appendChild(icon(next ? 'volumeOff' : 'volumeOn', 30));
    muteBtn.title = next ? '开启声音' : '静音';
  });
  onTap(fsBtn, () => {
    ctx.audio.play('tap');
    ctx.toggleFullscreen();
  });

  let closeSound: (() => void) | null = null;
  let closeHistory: (() => void) | null = null;
  let closePlaytime: (() => void) | null = null;
  const playtimeBtn = h('button', { class: 'btn sc-theme sc-pt-btn', type: 'button', title: '护眼游玩限时' });
  const syncPlaytimeBtn = () => {
    const st = getPlaytimeStatus();
    playtimeBtn.textContent = '';
    playtimeBtn.appendChild(icon('clock', 28));
    playtimeBtn.appendChild(document.createTextNode(formatRemainingBadge(st)));
    playtimeBtn.classList.toggle('is-active', st.enabled && !st.locked);
    playtimeBtn.classList.toggle('is-locked', st.locked);
  };
  syncPlaytimeBtn();
  onTap(playtimeBtn, () => {
    ctx.audio.play('tap');
    closePlaytime = openPlaytimeModal(root, ctx, syncPlaytimeBtn);
  });
  const historyBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '高频错词与战绩' }, icon('trophy', 28), '战绩');
  onTap(historyBtn, () => {
    ctx.audio.play('tap');
    closeHistory = openHistoryModal(root, ctx);
  });
  const soundBtn = h('button', { class: 'btn sc-theme', type: 'button', title: '音效设置' }, icon('music', 28), '音效');
  onTap(soundBtn, () => {
    ctx.audio.play('tap');
    closeSound = openSoundModal(root, ctx);
  });

  const startBtn = h('button', { class: 'btn btn-primary sc-home-start', type: 'button' }, icon('swords', 42), '开始对战');
  const listsBtn = h('button', { class: 'btn btn-ghost sc-home-lists', type: 'button' }, icon('book', 34), '词表管理');
  const coopBtn = h('button', {class:'btn',type:'button'},icon('shield',34),'双人合作');
  const setup = (mode?: 'duel' | 'coop' | 'dragon') => {
    ctx.audio.play('tap');
    const launch = () => ctx.go('setup', { mode });
    if (getPlaytimeStatus().locked) {
      closePlaytime = openRestLockModal(root, ctx, { onUnlocked: launch });
    } else launch();
  };
  onTap(startBtn, () => setup());
  onTap(coopBtn, () => setup('coop'));
  onTap(listsBtn, () => {
    ctx.audio.play('tap');
    ctx.go('lists');
  });

  const forestBtn = h('button', { class: 'btn fr-open', type: 'button' }, icon('sparkle', 38), '星火远征');
  onTap(forestBtn, () => { ctx.audio.play('tap'); ctx.go('forest'); });
  const daily = () => ctx.go('daily');
  const dailyBtn = h('button', { class: 'btn dy-open', type: 'button' }, icon('moonStar', 38), '每日修炼');
  onTap(dailyBtn, () => { ctx.audio.play('tap'); daily(); });
  const replay = lastGame();
  const replayBtn = h('button', { class:'btn sc-home-replay', type:'button' }, icon('replay',34), '上次配置再玩');
  onTap(replayBtn, () => {
    ctx.audio.play('tap');
    ctx.go('setup', {replay});
  });
  const teacher = h('button', { class:'btn sc-teacher', type:'button' },icon('userPick',34),'教师工具');
  const motionKey = 'wordarena.lobby-still';
  root.classList.toggle('is-still', readKey(motionKey) === '1');
  const openTeacher = () => {
    ctx.audio.play('tap');
    const tools = h('div', {class:'modal sc-teacher-box'}, h('h2',null,'教师工具'));
    const mask = h('div', {class:'modal-mask'},tools);
    const grid = h('div', {class:'sc-teacher-grid'});
    const add = (name:string, symbol:IconName, fn:()=>void) => {
      const b = h('button', {type:'button',class:'btn'}, icon(symbol,36), name);
      onTap(b,()=>{ctx.audio.play('tap'); mask.remove(); fn();});
      grid.appendChild(b);
    };
    add('双人试玩','swords',()=>ctx.go('trial'));
    add('题库管理','book',()=>ctx.go('packs'));
    add('护眼限时','clock',()=>{closePlaytime = openPlaytimeModal(root,ctx,syncPlaytimeBtn);});
    add('错词与战绩','trophy',()=>{closeHistory = openHistoryModal(root,ctx);});
    add('音效设置','music',()=>{closeSound = openSoundModal(root,ctx);});
    add(root.classList.contains('is-still') ? '开启大厅动效' : '关闭大厅动效','sparkle',()=>{
      writeKey(motionKey,root.classList.toggle('is-still') ? '1' : '0');
    });
    const close = h('button',{class:'btn btn-ghost',type:'button'},'返回大厅');
    onTap(close,()=>mask.remove());
    tools.appendChild(grid);
    tools.appendChild(close);
    root.appendChild(mask);
  };
  onTap(teacher, openTeacher);

  const reviewInfo = reviewStatus(ctx.settings);
  const reviewBtn = h('button', { class: 'btn sc-home-review', type: 'button' }) as HTMLButtonElement;
  const syncReviewBtn = () => {
    if (reviewInfo.due.length >= REVIEW_MIN) {
      reviewBtn.hidden = false;
      reviewBtn.disabled = false;
      reviewBtn.textContent = '今日复习 · ' + reviewInfo.due.length + ' 词';
    } else if (reviewInfo.done && reviewInfo.due.length === 0) {
      reviewBtn.hidden = false;
      reviewBtn.disabled = true;
      reviewBtn.textContent = '今日复习 · 完成';
    } else {
      reviewBtn.hidden = true;
    }
  };
  syncReviewBtn();
  onTap(reviewBtn, () => {
    if (reviewBtn.disabled || reviewInfo.due.length < REVIEW_MIN) return;
    ctx.audio.play('tap');
    const launch = () => ctx.go('battle', buildReviewBattle(ctx.settings, reviewInfo.due));
    if (getPlaytimeStatus().locked) {
      closePlaytime = openRestLockModal(root, ctx, {
        onUnlocked: () => {
          syncPlaytimeBtn();
          launch();
        },
      });
      return;
    }
    launch();
  });

  /* 可互动角色展台（轻点触发动作与星花回应） */
  function makeShowcase(side: 'p1' | 'p2', ch: CharacterDef, cheerLine: string): HTMLElement {
    let busy = false;
    const img = h('img', {
      class: 'sc-home-char-img',
      src: ch.idle,
      alt: ch.nameZh,
      draggable: 'false',
    }) as HTMLImageElement;
    const bubble = h('div', { class: 'sc-home-cheer' }, cheerLine);
    const badge = h(
      'div',
      { class: 'sc-home-badge' },
      h('span', { class: 'sc-home-dot' }),
      h('strong', null, ch.nameZh),
      h('small', { class: 'display' }, ch.nameEn),
    );
    const box = h(
      'div',
      { class: 'sc-home-char sc-home-char-' + side, title: '点点 ' + ch.nameZh + ' 打个招呼' },
      h('div', { class: 'sc-home-pedestal' }),
      bubble,
      img,
      badge,
    );
    box.style.setProperty('--char-accent', ch.color);
    box.style.setProperty('--char-glow', ch.glow);

    onTap(box, () => {
      if (busy) return;
      busy = true;
      ctx.audio.play('correct');
      img.src = side === 'p1' ? ch.attack : ch.win;
      box.classList.add('is-emote');
      const id = window.setTimeout(() => {
        img.src = ch.idle;
        box.classList.remove('is-emote');
        busy = false;
      }, 650);
      timers.push(id);
    });
    return box;
  }

  const sky = h('div', {class:'sc-sky', 'aria-hidden':'true'});
  for (let i = 0; i < 18; i++) {
    const light = h('i');
    light.style.left = (3 + (i * 37) % 95) + '%';
    light.style.top = (17 + (i * 67) % 65) + '%';
    light.style.animationDelay = (-i * 0.83) + 's';
    sky.appendChild(light);
  }
  root.appendChild(sky);
  root.appendChild(worldSwitch);
  const collection = () => openCollection(root, ctx, ctx.settings);
  const room = h('button', { class: 'btn cl-open', type: 'button' }, icon('trophy', 38), '收藏室');
  onTap(room, collection);
  root.appendChild(room);
  root.appendChild(guideButton(root, ctx, 'home', { actions: {
    duel: { label: '去开局', run: () => setup('duel') },
    setup: { label: '去选题', run: () => setup() },
    advanced: { label: '去设规则', run: () => setup('duel') },
    coop: { label: '去合作', run: () => setup('coop') },
    dragon: { label: '挑战巨龙', run: () => setup('dragon') },
    forest: { label: '去远征', run: () => ctx.go('forest') },
    daily: { label: '去修炼', run: daily },
    collection: { label: '去收藏室', run: collection },
    teacher: { label: '打开工具', run: openTeacher },
    review: { label: '看战绩', run: () => { closeHistory = openHistoryModal(root, ctx); } },
  } }));
  root.appendChild(h('div', { class: 'sc-home-tools' }, playtimeBtn, historyBtn, soundBtn, muteBtn, fsBtn));
  root.appendChild(makeShowcase('p1', p1, '准备出招！'));
  root.appendChild(makeShowcase('p2', p2, '来比一局！'));
  root.appendChild(
    h(
      'div',
      { class: 'sc-halo' },
      h('div', { class: 'sc-halo-spin' }),
      h('div', { class: 'sc-halo-ring' }),
      h('div', { class: 'sc-halo-inner' }),
    ),
  );
  root.appendChild(
    h(
      'div',
      { class: 'sc-home-center' },
      titleCrestSvg(),
      h(
        'div',
        { class: 'sc-logo-zh' },
        h('span', { class: 'sc-logo-shadow' }, '单词擂台'),
        h('span', { class: 'sc-logo-fill' }, '单词擂台'),
      ),
      h(
        'div',
        { class: 'sc-logo-en display' },
        h('span', { class: 'sc-slash' }, '✦'),
        'WORD ARENA',
        h('span', { class: 'sc-slash' }, '✦'),
      ),
      h('div', { class: 'sc-home-actions' }, startBtn,
        h('div', { class: 'sc-home-travel' }, forestBtn, dailyBtn, replay ? replayBtn : null),
        h('div',{class:'sc-home-secondary'},coopBtn,listsBtn,teacher)),
      reviewBtn,
    ),
  );
  root.appendChild(
    h('div', { class: 'sc-home-note' }, '双人对战 · 云海巨龙 · AI 陪练 · 离线可玩'),
  );

  return () => {
    for (let i = 0; i < timers.length; i++) window.clearTimeout(timers[i]);
    if (closeSound) {
      closeSound();
      closeSound = null;
    }
    if (closeHistory) {
      closeHistory();
      closeHistory = null;
    }
    if (closePlaytime) {
      closePlaytime();
      closePlaytime = null;
    }
  };
};
