import { series } from '../common/hero-series';
import { coloringCards } from '../../core/progression/coloring';
import { FEAT_COLORING } from '../../core/platform/features';
import { coloringButton } from './coloring';
import { portraitStyle } from '../common/portrait';
import { simpleFx } from '../common/legend';
import { speakName, stopAll } from '../../audio/char-voice';
import { paintPixiu, pixiuLevel, PALETTE } from '../common/pixiu';
import { heroBook } from '../common/guardian-book';
import { BOOK_ORDER as GUARDIANS, available, progress, type GuardianId } from '../../core/progression/guardians';
import { costume } from '../common/festival';
import type { AppContext } from '../../app';
import { CHARACTER_GROUPS, CHARACTER_IDS, characterFor } from '../../characters';
import {
  MAX_LEVEL, REWARDS, TROPHIES, XP_PER_LEVEL, levelOf, profileKey, profileKeys,
  profileName, setOriginal, shelfFor, type CollectionResult, type Earned, type Reward,
} from '../../core/progression/collection';
import { loadCustomCharacter, visibleCustomSlots } from '../../core/progression/custom-character';
import { syncLastGame } from '../../core/battle/last-game';
import { loadMastery } from '../../core/learning/mastery';
import { loadRoster } from '../../core/platform/storage';
import { isCelStyleHero, rewardTitleFor } from '../../core/progression/hero-growth';
import type { BattleParams, CharacterId, PlayerId } from '../../core/types';
import { TANG_REWARDS, tangSuit } from '../../core/progression/tang-growth';
import { decorateHero } from '../common/appearance';
import { applyHeadAnchor, COLLECTION_BOX_ASPECT } from '../common/head-anchor';
import {
  renderAchievementsTab,
  renderPetsTab,
  renderStickersTab,
  renderWorkshopTab,
} from '../common/collection-unlocks';
import { h, onTap } from '../common/dom';
import { decorateBackButton } from '../common/back-button';
import { icon } from '../common/icons';
import { petSvg } from '../common/pet-art';
import { openChestModal } from '../modals/unlock-modals';
import { canAffordPet, canAffordWorkshop, getUnlockProfile, SHARDS_PER_SYNTH } from '../../core/progression/unlocks';
import { ACHIEVEMENTS, PETS, STICKERS, TITLES } from '../../data/unlock-catalog';

type Pair = Pick<BattleParams, 'names' | 'chars' | 'ai'>;
type Tab = 'rewards' | 'pets' | 'workshop' | 'stickers' | 'honors';
type HonorSub = 'cups' | 'achievements' | 'badges';

function button(text: string, run: () => void, css = '') {
  const b = h('button', { type: 'button', class: 'cl-btn cn-strong ' + css }, text);
  onTap(b, run);
  return b;
}

export function openCollection(root: HTMLElement, ctx: AppContext, pair: Pair, side: PlayerId = 'p1', onCloseChanged?: () => void, showCards = false) {
  if (root.querySelector('.cl-room')) return;
  ctx.audio.startBgm('study');
  let deployedChanged = false;
  const seats = { p1: profileKey(pair,'p1'), p2: profileKey(pair,'p2') };
  const baseGroups: { label: string; ids: CharacterId[] }[] = CHARACTER_GROUPS.filter(g => g.id !== 'guardians')
    .map(g => ({ label: g.label, ids: [...g.ids] }));
  for (const team of series) {
    baseGroups.push({ label: team[0].series, ids: team.map(g => g.id) });
  }
  let ids: CharacterId[] = [];
  let groups: { label: string; ids: CharacterId[] }[] = [];
  function buildGroups(viewKey: string) {
    const shelf = shelfFor(viewKey);
    const custom = visibleCustomSlots(viewKey, seats, id => Boolean(loadCustomCharacter(id)), Object.keys(shelf.heroes));
    ids = [...CHARACTER_IDS, ...custom];
    groups = baseGroups.map(g => ({ label: g.label, ids: [...g.ids] }));
    if (custom.length) groups.push({ label: '自定义', ids: custom });
  }
  let key = seats[side];
  buildGroups(key);
  let hero = pair.chars[side];
  if (!ids.includes(hero)) hero = 'blaze';
  let group = groups.findIndex(g => g.ids.includes(hero));
  let preview: Reward | undefined;
  let active: Tab = 'rewards';
  let honorSub: HonorSub = 'cups';
  let cup: { name: string; goal: string; earned?: Earned } | undefined;
  let temporary = false;
  const room = h('div', { class: 'cl-room', role: 'dialog', 'aria-modal': 'true', 'aria-label': '英雄收藏室' });
  const head = h('div', { class: 'cl-head' });
  const roster = h('section', { class: 'cl-roster cl-pane' });
  const stand = h('section', { class: 'cl-stand' });
  const rewards = h('section', { class: 'cl-rewards cl-pane' });
  room.appendChild(head);
  room.appendChild(h('div', { class: 'cl-body' }, roster, stand, rewards));
  const behind = Array.from(root.children).filter(el => !el.hasAttribute('inert'));
  behind.forEach(el => el.setAttribute('inert',''));
  root.appendChild(room);

  function choose(player: string) {
    key = player;
    buildGroups(key);
    if (player === seats.p1 || player === seats.p2) {
      const selected = pair.chars[player === seats.p1 ? 'p1' : 'p2'];
      if (ids.includes(selected)) hero = selected;
    } else {
      const shelf = shelfFor(key);
      hero = ids.reduce((best,id) => (shelf.heroes[id]?.xp ?? 0) > (shelf.heroes[best]?.xp ?? 0) ? id : best, 'blaze' as CharacterId);
    }
    group = groups.findIndex(g => g.ids.includes(hero));
    if (group < 0) { hero = 'blaze'; group = groups.findIndex(g => g.ids.includes(hero)); }
    preview = undefined;
    cup = undefined;
    render();
  }

  function profiles() {
    const choices = Array.from(new Set([seats.p1,seats.p2,'p1','p2', ...profileKeys(),
      ...Object.keys(loadMastery().players).concat(loadRoster()).map(n => n.trim()).filter(Boolean).map(n => 'n:' + n)]));
    let page = 0;
    const panel = h('div', { class: 'cl-picker cl-pane' });
    const mask = h('div', { class: 'modal-mask' }, panel);
    function draw() {
      panel.textContent = '';
      const back = button('上一页', () => { page--; draw(); });
      const next = button('下一页', () => { page++; draw(); });
      back.disabled = page === 0;
      next.disabled = (page + 1) * 12 >= choices.length;
      panel.appendChild(h('div', { class: 'cl-line' }, h('strong', null, '查看谁的收藏？'), button('关闭', () => mask.remove())));
      panel.appendChild(h('div', { class: 'cl-names' }, choices.slice(page*12, page*12+12).map(k =>
        button(profileName(k), () => { mask.remove(); choose(k); }, key === k ? 'is-on' : ''))));
      panel.appendChild(h('div', { class: 'cl-line' }, back, '只查看收藏，不换对战玩家', next));
    }
    draw();
    room.appendChild(mask);
  }

  function render() {
    const shelf = shelfFor(key);
    const figure = shelf.heroes[hero];
    const xp = figure?.xp ?? 0;
    const level = levelOf(xp);
    const last = level === MAX_LEVEL;
    const original = figure?.original ?? false;
    const shown = preview?.level ?? (original ? 1 : level);
    const char = characterFor(hero, shown);
    const rewardName = (item: Reward) => rewardTitleFor(item, char.tangCat);
    const earned = cup?.earned;
    head.textContent = '';
    const close = decorateBackButton(button('返回', () => {
      stopAll();
      room.remove();
      behind.forEach(el => el.removeAttribute('inert'));
      ctx.audio.startBgm('lobby');
      if (deployedChanged && onCloseChanged) onCloseChanged();
    }));
    head.appendChild(h('div', { class: 'cl-head-left' }, close, h('div', { class: 'cl-title cn-strong' }, icon('trophy',54), '英雄收藏室')));
    const prof = getUnlockProfile(key);
    const chestQuick = button(`星火 ${prof.sparks} · 宝箱 ${prof.chests}`, () => {
      ctx.audio.play('tap');
      openChestModal(root, ctx, key, render);
    }, 'ul-head-sparks' + (prof.chests > 0 ? ' is-on' : ''));
    chestQuick.insertBefore(icon('chest', 26), chestQuick.firstChild);
    const keys = Array.from(new Set([seats.p1, seats.p2, key]));
    head.appendChild(h('div', { class: 'cl-users' }, keys.map(k =>
      button(profileName(k), () => choose(k), k === key ? 'is-on' : '')), button('更多玩家', profiles), chestQuick));

    roster.textContent = '';
    function turn(delta: number) {
      stopAll();
      group = (group + delta + groups.length) % groups.length;
      select(groups[group].ids[0]);
    }
    function select(id: CharacterId) {
      hero = id;
      preview = undefined;
      cup = undefined;
      ctx.audio.play('tap');
      render();
    }
    const deploySide: PlayerId = key === seats.p2 && !pair.ai ? 'p2' : 'p1';
    const openHeroBook = (bookKey: string, startIndex: number) => {
      heroBook(root, ctx, bookKey, Math.max(0, startIndex), (picked: GuardianId) => {
        hero = picked;
        const nextGroup = groups.findIndex(g => g.ids.includes(picked));
        if (nextGroup >= 0) group = nextGroup;
        preview = undefined;
        cup = undefined;
        if (available(picked, getUnlockProfile(seats[deploySide]).glory.total)) {
          ctx.audio.play('correct');
          const nextChars = { ...ctx.settings.chars, [deploySide]: picked };
          ctx.updateSettings({ chars: nextChars });
          syncLastGame({ chars: nextChars });
          deployedChanged = true;
        } else {
          ctx.audio.play('tap');
        }
        render();
      });
    };
    const previous = button('‹', () => turn(-1), 'cl-arrow');
    const next = button('›', () => turn(1), 'cl-arrow');
    previous.setAttribute('aria-label','上一组英雄');
    next.setAttribute('aria-label','下一组英雄');
    const picker = button(groups[group].label + ' ▾', () => {
      stopAll();
      const menu = h('section', { class: 'gg-mask', role: 'dialog', 'aria-label': '选择系列' });
      function close() {
        menu.remove();
        picker.focus();
      }
      const choices = groups.map((entry, i) => button(entry.label, () => {
        close();
        if (i !== group) turn(i - group);
        roster.querySelector<HTMLButtonElement>('.cl-series')!.focus();
      }, i === group ? 'is-on' : ''));
      menu.appendChild(h('div', { class: 'gg-panel' }, h('strong', null, '选择系列'),
        h('div', { class: 'cl-series-list' }, choices), button('返回', close)));
      root.appendChild(menu);
      choices[group].focus();
    }, 'cl-series');
    picker.setAttribute('aria-label', '选择系列，当前' + groups[group].label);
    roster.appendChild(h('div', { class:'cl-line' }, previous, picker, next));
    roster.appendChild(button('英雄图鉴 · ' + progress(prof.glory.total).rank,
      () => openHeroBook(key, GUARDIANS.findIndex(g => g.id === hero)), 'gg-open'));
    roster.appendChild(h('div', { class:'cl-heroes' }, groups[group].ids.map(id => {
      const owned = shelf.heroes[id];
      const c = characterFor(id, owned && !owned.original ? levelOf(owned.xp) : 1);
      const locked = !available(id, prof.glory.total);
      const b = button('', () => {
        speakName(id, ctx.settings.muted || ctx.settings.charVoice === false);
        if (locked) openHeroBook(key, GUARDIANS.findIndex(g => g.id === id));
        else select(id);
      }, 'cl-hero' + (hero === id ? ' is-on' : ''));
      b.appendChild(h('img', { src: c.portrait, style: portraitStyle(c.id), alt: '', class: locked ? 'gg-shadow' : '' }));
      if (id === 'pixiu') paintPixiu(b.querySelector('img')!,pixiuLevel(key));
      b.appendChild(h('span', null, c.nameZh));
      b.appendChild(h('b', null, String(levelOf(shelf.heroes[id]?.xp ?? 0))));
      if (id === 'pet-p1' || id === 'pet-p2') {
        b.appendChild(h('i', { class: 'cl-hero-slot' }, id === 'pet-p1' ? 'P1' : 'P2'));
        b.title = (id === 'pet-p1' ? 'P1' : 'P2') + ' 自定义角色';
      } else if (/[a-z]/.test(c.nameEn)) {
        b.title = `${c.nameZh}（${c.nameEn}）`;
      }
      return b;
    })));

    stand.textContent = '';
    const art = h('div', { class: 'cl-figure' },
      h('img', { class: 'cl-model', src: preview?.id === 'jump' ? char.win : preview?.id === 'trail' ? char.attack : char.idle, alt: char.nameZh }));
    applyHeadAnchor(art, hero, COLLECTION_BOX_ASPECT, char.tangCat ? tangSuit(shown) : undefined);
    if (isCelStyleHero(hero)) art.dataset.artStyle = 'cel';
    if (hero === 'pixiu') {
      art.classList.add('pixiu');
      paintPixiu(art.querySelector('img')!,preview?.level ?? (original ? 1 : level));
    }
    const suit = costume(prof.equipped.costume);
    if (suit) {
      art.appendChild(suit);
      if (suit.classList.contains('ft-suit-headwear')) art.classList.add('ft-headwear-on');
    }
    decorateHero(art, shown, preview, char.tangCat);
    const msg = char.tangCat
      ? (preview ? '预览 · ' : '奶糖 · ') + rewardName(REWARDS.filter(r => r.level <= shown).slice(-1)[0])
      : hero === 'pixiu' && !preview && !original ? '貔貅 · ' + PALETTE[level-1][0] : preview ? '预览 · ' + preview.name : original || level < REWARDS[1].level ? '初始造型' : '升级特效已开启';
    const caption = h('div', { class: 'cl-caption' }, temporary ? '仅本次有效（设备未记住）' : msg);
    const toggle = button(preview ? '结束预览' : original ? '开启特效' : '变回原貌', () => {
      if (preview) preview = undefined;
      else if (level < REWARDS[1].level) preview = REWARDS[1];
      else if (!setOriginal(key, hero, !original)) temporary = true;
      render();
    }, 'cl-equip');
    if (!preview && level < REWARDS[1].level) {
      toggle.textContent = '预览特效';
    }
    const display = h('div', { class: 'cl-display' }, h('div', { class: 'cl-floor' }), art);
    if (prof.equipped.pet) {
      const petDef = PETS.find(p => p.id === prof.equipped.pet);
      display.appendChild(h('div', { class: 'ul-stand-pet', title: petDef?.name || '' }, petSvg(prof.equipped.pet, 92, prof.counters.totalCorrect)));
    }
    const eqTitle = prof.equipped.title ? TITLES.find(t => t.id === prof.equipped.title)?.name : undefined;
    const hasPinyin = /[a-z]/.test(char.nameEn);
    stand.appendChild(h('div', { class: 'cl-label cn-strong' }, char.nameZh,
      hasPinyin ? h('span', { style: { fontSize: '28px', color: '#b7ddff', marginLeft: '12px' } }, char.nameEn) : null,
      h('span', null, level + ' 级'),
      eqTitle ? h('em', { class: 'ul-title-pill' }, eqTitle) : null));
    stand.appendChild(display);
    if (cup) {
      stand.appendChild(h('div', { class: 'cl-cup-info' }, h('strong', null, cup.name), h('div', null, cup.goal),
        earned ? new Date(earned.at).toLocaleDateString('zh-CN') + ' · ' + earned.mode : '还没获得，试试吧！'));
      stand.appendChild(decorateBackButton(button('返回展台', () => { cup = undefined; render(); }, 'cl-equip')));
    } else {
      stand.appendChild(caption);
      stand.appendChild(h('div', { class: 'cl-xp' }, h('span', null, '已答对 ' + xp + ' 题'),
        h('span', null, last ? '已满级' : '再答对 ' + (level*XP_PER_LEVEL-xp) + ' 题升级')));
      stand.appendChild(h('div', { class: 'cl-track' }, h('i', { style: { width: (last ? 100 : xp % XP_PER_LEVEL / XP_PER_LEVEL * 100) + '%' } })));
      const unlockedForSeat = available(hero, getUnlockProfile(seats[deploySide]).glory.total);
      const isDeployed = ctx.settings.chars[deploySide] === hero;
      const deployBtn = button(
        !unlockedForSeat ? '未解锁' : isDeployed ? (deploySide === 'p2' ? 'P2 已出战 ✓' : '已出战 ✓') : (deploySide === 'p2' ? '派 P2 出战' : '派 TA 出战'),
        () => {
          if (!unlockedForSeat) {
            openHeroBook(seats[deploySide], GUARDIANS.findIndex(g => g.id === hero));
            return;
          }
          if (isDeployed) return;
          ctx.audio.play('correct');
          const nextChars = { ...ctx.settings.chars, [deploySide]: hero };
          ctx.updateSettings({ chars: nextChars });
          syncLastGame({ chars: nextChars });
          deployedChanged = true;
          render();
        },
        'cl-deploy' + (isDeployed && unlockedForSeat ? ' is-done' : unlockedForSeat ? ' is-on' : ''),
      ) as HTMLButtonElement;
      if (isDeployed && unlockedForSeat) deployBtn.disabled = true;
      const book = FEAT_COLORING ? coloringButton(room, key, hero, xp) : null;
      stand.appendChild(h('div', { class: 'cl-stand-actions' + (book ? ' with-book' : '') }, toggle, book?.entry, deployBtn));
      if (showCards && book) {
        showCards = false;
        book.open();
      }
    }

    rewards.textContent = '';
    function tab(value: Tab, label: string, dot = false) {
      const b = button(label, () => { active = value; preview = undefined; cup = undefined; render(); }, active === value ? 'is-on' : '');
      if (dot) b.appendChild(h('i', { class: 'cl-tab-dot', 'aria-label': '有可解锁内容' }));
      return b;
    }
    function inspect(name: string, goal: string, record?: Earned) {
      cup = { name, goal, earned: record };
      if (record && ids.includes(record.hero)) {
        hero = record.hero;
        group = groups.findIndex(g => g.ids.includes(hero));
      }
      render();
    }
    const stickerDot = prof.chests > 0 || (prof.shards >= SHARDS_PER_SYNTH && prof.stickers.length < STICKERS.length);
    rewards.appendChild(h('div', { class: 'cl-tabs ul-tabs-wrap' },
      tab('rewards', '造型'),
      tab('pets', '星灵', canAffordPet(prof)),
      tab('workshop', '装扮屋', canAffordWorkshop(prof)),
      tab('stickers', '贴纸册', stickerDot),
      tab('honors', '荣誉')));
    if (active === 'pets') {
      renderPetsTab(rewards, root, ctx, key, render);
    } else if (active === 'workshop') {
      renderWorkshopTab(rewards, root, ctx, key, render);
    } else if (active === 'stickers') {
      renderStickersTab(rewards, root, ctx, key, render);
    } else if (active === 'honors') {
      const subBtn = (sub: HonorSub, label: string) =>
        button(label, () => { honorSub = sub; cup = undefined; render(); }, honorSub === sub ? 'is-on' : '');
      rewards.appendChild(h('div', { class: 'cl-honor-tabs' },
        subBtn('cups', `奖杯 ${Object.keys(shelf.trophies).length}/${TROPHIES.length}`),
        subBtn('achievements', `成就 ${prof.achievements.length}/${ACHIEVEMENTS.length}`),
        subBtn('badges', `徽章 ${shelf.badges.length}`)));
      if (honorSub === 'achievements') {
        renderAchievementsTab(rewards, key);
      } else if (honorSub === 'badges') {
        rewards.appendChild(h('div', { class: 'cl-badges' }, shelf.badges.map(item => {
          const badge = button(item.title, () => inspect(item.title, item.cheer, item), cup?.name === item.title ? 'is-on' : '');
          badge.insertBefore(icon('medal', 52), badge.firstChild);
          return badge;
        })));
        if (!shelf.badges.length) {
          rewards.appendChild(h('div', { class: 'cl-empty' }, icon('medal', 104),
            '打一局双人对战，答对至少一题，把单局小徽章收进来！'));
        }
      } else {
        TROPHIES.forEach(item => {
          const record = shelf.trophies[item.id];
          const b = button('', () => inspect(item.name, item.goal, record),
            'cl-cup' + (record ? ' earned' : '') + (cup?.name === item.name ? ' is-on' : ''));
          b.appendChild(icon('trophy', 54));
          b.appendChild(h('div', null, item.name, h('small', null, item.goal)));
          if (record) b.appendChild(icon('check', 40));
          rewards.appendChild(b);
        });
      }
    } else {
      REWARDS.forEach(item => {
        const b = button('', () => {
          preview = item;
          ctx.audio.play('tap');
          render();
        }, 'cl-reward' + (item.level <= level ? ' earned' : '') + (item === preview ? ' is-on' : ''));
        b.appendChild(h('b', null, item.level + '级'));
        b.appendChild(h('span', null, rewardName(item)));
        b.appendChild(item.level <= level ? icon('check',40) : h('span', null, '预览'));
        rewards.appendChild(b);
      });
    }
  }
  render();
}

export function resultCollection(root: HTMLElement, ctx: AppContext, battle: BattleParams, result?: CollectionResult) {
  if (!result) return;
  for (const side of ['p1','p2'] as const) {
    const gain = result.players[side];
    const pose = root.querySelector('.sc-score-' + side + ' .sc-score-pose');
    if (!gain || !pose) continue;
    const pixiu = battle.chars[side] === 'pixiu';
    const img = pose.querySelector<HTMLImageElement>('.sc-score-img');
    const upgraded = pixiu && gain.before < gain.level;
    if (pixiu && img) {
      const src = img.src;
      const show = (step: number) => {
        if (!img || !pose?.isConnected) return;
        img.src = src;
        paintPixiu(img,step);
        if (step < gain.level) window.setTimeout(() => show(step+1), 280);
      };
      const start = simpleFx() ? gain.level : gain.before;
      show(start);
    }
    const recent = gain.unlocks[gain.unlocks.length - 1];
    const reward = recent && characterFor(battle.chars[side]).tangCat ? TANG_REWARDS[recent.id] : recent?.kind;
    const count = FEAT_COLORING
      ? coloringCards(battle.chars[side]).filter(card => card.level > gain.before && card.level <= gain.level).length
      : 0;
    const btn = button(gain.level + ' 级 · +' + gain.gained + '题', () => openCollection(root,ctx,battle,side,undefined,count > 0), 'cl-result');
    btn.appendChild(h('span', null, !result.saved ? '仅本次有效' : count ? '涂色卡 +' + count : upgraded ? '升级啦！' + PALETTE[gain.level-1][0] : reward ? '解锁' + reward
      : gain.cups.length ? '新奖杯 ×' + gain.cups.length : '收藏室 ›'));
    btn.setAttribute('aria-label', side.toUpperCase() + ' 收藏室' + (count ? ' 新涂色卡 ' + count + ' 张' : ''));
    pose.classList.add('cl-gain');
    pose.appendChild(btn);
  }
}
