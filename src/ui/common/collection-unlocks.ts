import { COSTUMES, COSTUME_STEP, canWear } from '../../core/progression/festival';
import { GROWTH, growthStage } from '../../core/battle/awakening';
import themeAuroraUrl from '../../assets/theme-aurora.webp';
import themeAbyssUrl from '../../assets/theme-abyss.webp';
import themeScrollUrl from '../../assets/theme-scroll.webp';
import themeCosmosUrl from '../../assets/theme-cosmos.webp';
import type { AppContext } from '../../app';

const THEME_THUMBS: Record<string, string> = {
  aurora: themeAuroraUrl,
  abyss: themeAbyssUrl,
  scroll: themeScrollUrl,
  cosmos: themeCosmosUrl,
};
import {
  DUP_SPARKS_WHEN_FULL,
  SHARDS_PER_SYNTH,
  buyUnlockItem,
  equipUnlockItem,
  getUnlockProfile,
} from '../../core/progression/unlocks';
import {
  ACHIEVEMENTS,
  HIT_EFFECTS,
  HUD_FRAMES,
  PETS,
  STICKER_GROUPS,
  STICKERS,
  TITLES,
  UNLOCK_THEMES,
  type AchievementCategory,
  type StickerDef,
  type StickerGroup,
} from '../../data/unlock-catalog';
import { h, onTap } from './dom';
import { icon, type IconName } from './icons';
import { petSvg } from './pet-art';
import { openChestModal, showUnlockBanner } from '../modals/unlock-modals';

const COSTUME_ICONS: readonly IconName[] = [
  'costumeDino',
  'planet',
  'costumePirate',
  'sparkle',
  'crown',
  'costumeWings',
  'costumePanda',
];

const CAT_LABEL: Record<AchievementCategory, string> = {
  subject: '学科大师',
  battle: '对战精彩',
  coop: '亲子合作',
  growth: '坚持成长',
};

function makeBtn(label: string, fn: () => void, cls = '', disabled = false): HTMLButtonElement {
  const b = h('button', { type: 'button', class: 'cl-btn cn-strong ' + cls, ...(disabled ? { disabled: 'true' } : {}) }, label) as HTMLButtonElement;
  onTap(b, () => {
    if (!b.disabled) fn();
  });
  return b;
}

/** 渲染「星灵伙伴」页签 */
export function renderPetsTab(
  container: HTMLElement,
  root: HTMLElement,
  ctx: AppContext,
  key: string,
  rerender: () => void,
): void {
  const prof = getUnlockProfile(key);
  const wrap = h('div', { class: 'ul-scroll' });
  const grid = h('div', { class: 'ul-grid' });
  const correct = prof.counters.totalCorrect;
  const stage = growthStage(correct);
  const next = GROWTH[stage + 1];
  const progress = next ? '再答对 ' + (next.goal - correct) + ' 题长大变样' : '已长成最终样子';
  for (let i = 0; i < PETS.length; i++) {
    const pet = PETS[i];
    const owned = prof.pets.includes(pet.id);
    const equipped = prof.equipped.pet === pet.id;
    let action: HTMLButtonElement;
    if (owned) {
      action = makeBtn(equipped ? '取消陪伴' : '陪伴出战', () => {
        ctx.audio.play('tap');
        equipUnlockItem(key, 'pet', equipped ? undefined : pet.id);
        rerender();
      }, equipped ? 'ul-mini-btn is-on' : 'ul-mini-btn');
    } else if (pet.cost > 0) {
      action = makeBtn(`${pet.cost} 星火领养`, () => {
        const res = buyUnlockItem(key, 'pet', pet.id);
        if (res.ok) {
          ctx.audio.play('victory');
          equipUnlockItem(key, 'pet', pet.id);
          showUnlockBanner(root, `领养成功！${pet.name}已陪伴出战！`);
          rerender();
        } else {
          ctx.audio.play('wrong');
          showUnlockBanner(root, res.reason || '星火不足');
        }
      }, 'ul-mini-btn', prof.sparks < pet.cost);
    } else {
      action = makeBtn('待解锁', () => {}, 'ul-mini-btn', true);
    }
    grid.appendChild(
      h(
        'div',
        { class: 'ul-card' + (owned ? ' is-owned' : '') + (equipped ? ' is-eq' : '') },
        h('div', { class: 'ul-card-top' }, petSvg(pet.id, 82, owned ? correct : 0), h('div', { class: 'ul-card-info' }, h('strong', null, pet.name), owned ? h('div', { class: 'sp-progress' }, GROWTH[stage].name + ' · ' + progress) : h('small', null, pet.goal))),
        action,
      ),
    );
  }
  wrap.appendChild(grid);
  container.appendChild(wrap);
}

/** 渲染「装扮工坊」页签（4 套学科主题 + 6 种命中特效 + 4 款血条框 + 15 个头衔） */
export function renderWorkshopTab(
  container: HTMLElement,
  root: HTMLElement,
  ctx: AppContext,
  key: string,
  rerender: () => void,
): void {
  const prof = getUnlockProfile(key);
  const wrap = h('div', { class: 'ul-scroll' });

  wrap.appendChild(h('div', { class: 'ul-group-title cn-strong' }, '英雄装扮 · 累计答对 ' + prof.counters.totalCorrect + ' 题'));
  const wardrobe = h('div', { class: 'ft-wardrobe' });
  COSTUMES.forEach(([name], i) => {
    const worn = prof.equipped.costume === i;
    const open = canWear(i, prof.counters.totalCorrect);
    const label = open ? (worn ? '脱下' : '穿上') : '还差' + (i * COSTUME_STEP - prof.counters.totalCorrect) + '题';
    const btn = makeBtn('', () => {
      equipUnlockItem(key, 'costume', worn ? undefined : String(i));
      ctx.audio.play('tap');
      rerender();
    }, worn ? 'ft-worn' : '', !open);
    btn.appendChild(icon(COSTUME_ICONS[i] || 'sparkle', 30));
    btn.appendChild(h('span', { class: 'ft-costume-text' }, h('strong', null, name), h('small', null, label)));
    wardrobe.appendChild(btn);
  });
  wrap.appendChild(wardrobe);

  // 1. 学科主题场景
  wrap.appendChild(h('div', { class: 'ul-group-title cn-strong' }, '场景主题（4 套特别场景）'));
  const themeGrid = h('div', { class: 'ul-grid' });
  for (let i = 0; i < UNLOCK_THEMES.length; i++) {
    const th = UNLOCK_THEMES[i];
    const owned = prof.themes.includes(th.id);
    const active = ctx.settings.theme === th.id;
    const btn = owned
      ? makeBtn(active ? '使用中' : '换上主题', () => {
          ctx.audio.play('tap');
          ctx.updateSettings({ theme: th.id });
          rerender();
        }, active ? 'ul-mini-btn is-on' : 'ul-mini-btn')
      : makeBtn(`${th.cost} 星火解锁`, () => {
          const res = buyUnlockItem(key, 'theme', th.id);
          if (res.ok) {
            ctx.audio.play('victory');
            ctx.updateSettings({ theme: th.id });
            showUnlockBanner(root, `已解锁并切换到「${th.name}」！`);
            rerender();
          } else {
            ctx.audio.play('wrong');
            showUnlockBanner(root, res.reason || '星火不足');
          }
        }, 'ul-mini-btn', prof.sparks < th.cost);
    const thumb = THEME_THUMBS[th.id];
    const swatch = h('span', {
      class: 'ul-swatch',
      style: {
        background: thumb ? `url(${thumb}) center/cover no-repeat` : th.preview,
      },
    });
    themeGrid.appendChild(
      h('div', { class: 'ul-card' + (owned ? ' is-owned' : '') + (active ? ' is-eq' : '') },
        h('div', { class: 'ul-card-top' }, swatch, h('div', { class: 'ul-card-info' }, h('strong', null, th.name), h('small', null, th.goal))),
        btn),
    );
  }
  wrap.appendChild(themeGrid);

  // 2. 答对出招特效
  wrap.appendChild(h('div', { class: 'ul-group-title cn-strong' }, '答对出招特效'));
  const fxGrid = h('div', { class: 'ul-grid' });
  for (let i = 0; i < HIT_EFFECTS.length; i++) {
    const fx = HIT_EFFECTS[i];
    const owned = prof.effects.includes(fx.id);
    const eq = prof.equipped.effect === fx.id;
    const btn = owned
      ? makeBtn(eq ? '使用中' : '换上', () => {
          ctx.audio.play('tap');
          equipUnlockItem(key, 'effect', fx.id);
          rerender();
        }, eq ? 'ul-mini-btn is-on' : 'ul-mini-btn')
      : makeBtn(`${fx.cost} 星火兑换`, () => {
          const res = buyUnlockItem(key, 'effect', fx.id);
          if (res.ok) {
            ctx.audio.play('victory');
            equipUnlockItem(key, 'effect', fx.id);
            showUnlockBanner(root, `已换上特效「${fx.name}」！`);
            rerender();
          } else {
            ctx.audio.play('wrong');
          }
        }, 'ul-mini-btn', prof.sparks < fx.cost);
    const dot = h('span', { class: 'ul-swatch', style: { background: `linear-gradient(135deg, ${fx.colors[0]}, ${fx.colors[1]})` } });
    fxGrid.appendChild(
      h('div', { class: 'ul-card' + (owned ? ' is-owned' : '') + (eq ? ' is-eq' : '') },
        h('div', { class: 'ul-card-top' }, dot, h('div', { class: 'ul-card-info' }, h('strong', null, fx.name), h('small', null, fx.desc))),
        btn),
    );
  }
  wrap.appendChild(fxGrid);

  // 3. 血条装饰框
  wrap.appendChild(h('div', { class: 'ul-group-title cn-strong' }, '血条装饰框'));
  const frGrid = h('div', { class: 'ul-grid' });
  for (let i = 0; i < HUD_FRAMES.length; i++) {
    const fr = HUD_FRAMES[i];
    const owned = prof.frames.includes(fr.id);
    const eq = prof.equipped.frame === fr.id;
    const btn = owned
      ? makeBtn(eq ? '使用中' : '换上', () => {
          ctx.audio.play('tap');
          equipUnlockItem(key, 'frame', fr.id);
          rerender();
        }, eq ? 'ul-mini-btn is-on' : 'ul-mini-btn')
      : makeBtn(`${fr.cost} 星火兑换`, () => {
          const res = buyUnlockItem(key, 'frame', fr.id);
          if (res.ok) {
            ctx.audio.play('victory');
            equipUnlockItem(key, 'frame', fr.id);
            showUnlockBanner(root, `已换上装饰框「${fr.name}」！`);
            rerender();
          }
        }, 'ul-mini-btn', prof.sparks < fr.cost);
    frGrid.appendChild(
      h('div', { class: 'ul-card' + (owned ? ' is-owned' : '') + (eq ? ' is-eq' : '') },
        h('div', { class: 'ul-card-info' }, h('strong', null, fr.name), h('small', null, fr.desc)),
        btn),
    );
  }
  wrap.appendChild(frGrid);

  // 4. 个性头衔（15 个）
  wrap.appendChild(h('div', { class: 'ul-group-title cn-strong' }, `个性头衔（已拥有 ${prof.titles.length}/${TITLES.length}）`));
  const titleGrid = h('div', { class: 'ul-grid' });
  for (let i = 0; i < TITLES.length; i++) {
    const ti = TITLES[i];
    const owned = prof.titles.includes(ti.id);
    const eq = prof.equipped.title === ti.id;
    let btn: HTMLButtonElement;
    if (owned) {
      btn = makeBtn(eq ? '摘下' : '戴上', () => {
        ctx.audio.play('tap');
        equipUnlockItem(key, 'title', eq ? undefined : ti.id);
        rerender();
      }, eq ? 'ul-mini-btn is-on' : 'ul-mini-btn');
    } else if (ti.cost > 0) {
      btn = makeBtn(`${ti.cost} 星火兑换`, () => {
        const res = buyUnlockItem(key, 'title', ti.id);
        if (res.ok) {
          ctx.audio.play('victory');
          equipUnlockItem(key, 'title', ti.id);
          rerender();
        }
      }, 'ul-mini-btn', prof.sparks < ti.cost);
    } else {
      btn = makeBtn('达成条件解锁', () => {}, 'ul-mini-btn', true);
    }
    titleGrid.appendChild(
      h('div', { class: 'ul-card' + (owned ? ' is-owned' : '') + (eq ? ' is-eq' : '') },
        h('div', { class: 'ul-card-info' }, h('strong', null, ti.name), h('small', null, ti.goal)),
        btn),
    );
  }
  wrap.appendChild(titleGrid);

  container.appendChild(wrap);
}

/** 渲染「24 成就墙」页签 */
export function renderAchievementsTab(container: HTMLElement, key: string): void {
  const prof = getUnlockProfile(key);
  const wrap = h('div', { class: 'ul-scroll' });
  const cats: AchievementCategory[] = ['subject', 'battle', 'coop', 'growth'];
  for (let c = 0; c < cats.length; c++) {
    const cat = cats[c];
    const list = ACHIEVEMENTS.filter((a) => a.category === cat);
    const got = list.filter((a) => prof.achievements.includes(a.id)).length;
    wrap.appendChild(h('div', { class: 'ul-group-title cn-strong' }, `${CAT_LABEL[cat]}（${got}/${list.length}）`));
    const grid = h('div', { class: 'ul-grid' });
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      const earned = prof.achievements.includes(a.id);
      grid.appendChild(
        h(
          'div',
          { class: 'ul-card' + (earned ? ' is-owned' : '') },
          h('div', { class: 'ul-card-info' }, h('strong', null, icon(earned ? 'medal' : 'sparkle', 24), a.name), h('small', null, a.goal)),
          h('span', { class: 'ul-reward-tag' }, `+${a.sparks}星火` + (a.chest ? ' +宝箱' : '')),
        ),
      );
    }
    wrap.appendChild(grid);
  }
  container.appendChild(wrap);
}

const STICKER_RARITY: Record<StickerDef['rarity'], string> = {
  common: '普通',
  rare: '稀有',
  foil: '闪卡',
};

/** 渲染「36 张百兽星图鉴」页签 */
import {POETS} from '../../poets/catalog';
import {BOOK_ORDER} from '../../core/progression/guardians';
import {heroBook} from './guardian-book';
export function renderStickersTab(
  container: HTMLElement,
  root: HTMLElement,
  ctx: AppContext,
  key: string,
  rerender: () => void,
): void {
  const prof = getUnlockProfile(key);
  const full = prof.stickers.length >= STICKERS.length;
  const dots = '●'.repeat(Math.min(prof.shards, SHARDS_PER_SYNTH)) + '○'.repeat(Math.max(0, SHARDS_PER_SYNTH - prof.shards));
  const bar = h(
    'div',
    { class: 'ul-sticker-bar' },
    makeBtn(prof.chests > 0 ? `开星火宝箱（${prof.chests}）` : '星火宝箱（0）', () => {
      ctx.audio.play('tap');
      openChestModal(root, ctx, key, rerender);
    }, 'ul-mini-btn' + (prof.chests > 0 ? ' is-on' : '')),
    h('span', { class: 'ul-pill', role: 'status' }, full
      ? `已集齐！重复贴纸自动变 +${DUP_SPARKS_WHEN_FULL} 星火`
      : `重复满 3 张变新贴纸（${prof.shards}/${SHARDS_PER_SYNTH}） ${dots}`),
  );
  container.appendChild(bar);

  const detail = h('div', { class: 'ul-sticker-detail', role: 'region', 'aria-live': 'polite' });
  const cells: { id: string; el: HTMLButtonElement }[] = [];
  const selectSticker = (s: StickerDef, owned: boolean, announce: boolean) => {
    const gDef = STICKER_GROUPS[s.group];
    for (let i = 0; i < cells.length; i++) {
      const on = cells[i].id === s.id;
      cells[i].el.classList.toggle('is-selected', on);
      cells[i].el.setAttribute('aria-pressed', String(on));
    }
    detail.textContent = '';
    detail.appendChild(h('span', { class: 'ul-sticker-detail-em' }, owned ? s.emoji : '？'));
    detail.appendChild(
      h(
        'div',
        { class: 'ul-sticker-detail-copy' },
        h(
          'div',
          { class: 'ul-sticker-detail-head' },
          h('strong', { class: 'cn-strong' }, owned ? s.name : '未收集贴纸'),
          h('span', null, `${gDef.name} · ${STICKER_RARITY[s.rarity]}`),
        ),
        h(
          'p',
          { class: 'ul-sticker-detail-fact' },
          owned ? s.fact : '打开星火宝箱就能收集！重复贴纸攒满 3 张会自动变成新贴纸！',
        ),
      ),
    );
    const author=POETS.find(p=>p.stickers.some(id=>id===s.id));
    if(owned && author)detail.appendChild(makeBtn('诗卷',()=>heroBook(root,ctx,key,BOOK_ORDER.findIndex(g=>g.id===author.id)),'gg-btn'));
    if (announce) {
      if (owned) showUnlockBanner(root, `${s.emoji} ${s.name}：${s.fact}`);
      else showUnlockBanner(root, '打开星火宝箱就能收集！重复贴纸攒满 3 张会自动变成新贴纸！');
    }
  };
  container.appendChild(detail);

  const wrap = h('div', { class: 'ul-scroll' });
  const groups = Object.keys(STICKER_GROUPS) as StickerGroup[];
  let initial: { s: StickerDef; owned: boolean } | null = null;
  for (let g = 0; g < groups.length; g++) {
    const gk = groups[g];
    const gDef = STICKER_GROUPS[gk];
    const items = STICKERS.filter((s) => s.group === gk);
    const got = items.filter((s) => prof.stickers.includes(s.id)).length;
    wrap.appendChild(
      h('div', { class: 'ul-group-title cn-strong' }, `${gDef.name}（${got}/${items.length}${got === items.length ? ' · 已集齐 +60星火' : ''}）`),
    );
    const grid = h('div', { class: 'ul-sticker-grid' });
    for (let i = 0; i < items.length; i++) {
      const s = items[i];
      const owned = prof.stickers.includes(s.id);
      if (!initial || (!initial.owned && owned)) initial = { s, owned };
      const cell = h(
        'button',
        { type: 'button', class: `ul-sticker-cell is-${s.rarity}` + (owned ? ' is-owned' : ''), 'aria-pressed': 'false' },
        h('span', { class: 'ul-st-em' }, owned ? s.emoji : '？'),
        h('span', { class: 'ul-st-nm' }, owned ? s.name : '未收集'),
      ) as HTMLButtonElement;
      cells.push({ id: s.id, el: cell });
      onTap(cell, () => {
        ctx.audio.play('tap');
        selectSticker(s, owned, true);
      });
      grid.appendChild(cell);
    }
    wrap.appendChild(grid);
  }
  if (initial) selectSticker(initial.s, initial.owned, false);
  container.appendChild(wrap);
}
