import { series, seriesPage, TEAM_SIZE } from './hero-series';
import { portraitStyle } from '../common/portrait';
import { speakName, stopAll } from '../../audio/char-voice';
import { paintPixiu, pixiuLevel, PALETTE } from './pixiu';
import type { AppContext } from '../../app';
import { characterFor, FREE_IDS } from '../../characters';
import { profileKey, profileName } from '../../core/progression/collection';
import { BOOK_ORDER as GUARDIANS, available, progress, type GuardianId } from '../../core/progression/guardians';
import { getPlaytimeStatus } from '../../core/learning/playtime';
import { openRestLockModal } from '../modals/playtime-modal';
import { createPractice, nextPracticeLevel } from '../../core/guide/guide-practice';
import { getUnlockProfile, type UnlockSettlement } from '../../core/progression/unlocks';
import type { BattleParams, PlayerId } from '../../core/types';
import { animateSignature, signatureFor, SUPER_END_MS } from '../battle/signature-effects';
import { h, onTap } from './dom';
import { decorateBackButton } from './back-button';
import { awakened, simpleFx } from './legend';
import '../../styles/guardians.css';
import '../../poets/scroll.css';
import { scroll } from '../../poets/scroll';
import { sayPoem } from '../../audio/poet-voice';
import {poetFor} from '../../poets/catalog';

function button(label: string, run: () => void, css = '') {
  const b = h('button', { type: 'button', class: 'gg-btn ' + css }, label);
  onTap(b, run);
  return b;
}

export function heroBook(root: HTMLElement, ctx: AppContext, key: string, start = 0,
  select?: (id: GuardianId) => void) {
  const score = getUnlockProfile(key).glory.total;
  const info = progress(score);
  const book = h('section', { class: 'gg-mask', role: 'dialog', 'aria-label': '英雄图鉴' });
  root.appendChild(book);
  function browse(index: number) {
    book.textContent = '';
    const g = GUARDIANS[index];
    const ch = characterFor(g.id);
    const canUse = available(g.id, score);
    const group = Math.floor(index / TEAM_SIZE);
    const pic = h('img', { src: ch.idle, alt: g.name });
    let level = g.id === 'pixiu' ? pixiuLevel(key) : 1;
    const showPose = (src: string) => {
      pic.src = src;
      if (g.id === 'pixiu') paintPixiu(pic, level);
    };
    showPose(ch.idle);
    if ('pinyin' in g) onTap(pic, () => speakName(g.id, ctx.settings.muted || ctx.settings.charVoice === false));
    const stage = h('div', { class: 'gg-stage' }, pic);
    const controls = h('div', { class: 'gg-row' });
    const panel = h('div', { class: 'gg-panel' });
    book.appendChild(panel);
    panel.appendChild(h('div', { class: 'gg-row' },
      decorateBackButton(button('返回', () => { stopAll(); book.remove(); })),
      h('strong', null, '英雄图鉴　', FREE_IDS.length + info.owned, ' / ', FREE_IDS.length + GUARDIANS.length),
      h('span', null, profileName(key), ' · ', info.rank, '　', score, ' 荣耀分')));
    const page = seriesPage(series.length, group);
    function turn(team: number) {
      stopAll();
      browse(team * TEAM_SIZE);
      book.querySelector<HTMLButtonElement>('.gg-series.gg-on')!.focus();
    }
    panel.appendChild(h('div', { class: 'gg-row' },
      page.pages > 1 ? button('上一页', () => turn(page.previous)) : null,
      series.slice(page.start, page.end).map(([first], offset) => {
        const team = page.start + offset;
        return button(first.series, () => turn(team), 'gg-series' + (team === group ? ' gg-on' : ''));
      }),
      page.pages > 1 ? button('下一页', () => turn(page.next)) : null));
    panel.appendChild(h('div', { class: 'gg-row' }, series[group].map((hero,i) => {
      const locked = !available(hero.id, score);
      const b = button('', () => { speakName(hero.id, ctx.settings.muted || ctx.settings.charVoice === false); browse(group * TEAM_SIZE + i); book.querySelector<HTMLButtonElement>('.gg-card.gg-on')!.focus(); }, 'gg-card' + (hero === g ? ' gg-on' : ''));
      b.appendChild(h('img', { src: characterFor(hero.id).portrait, style: portraitStyle(hero.id), alt: '', class: locked ? 'gg-shadow' : '' }));
      if (hero.id === 'pixiu') paintPixiu(b.querySelector('img')!, pixiuLevel(key));
      b.appendChild(h('span', null, hero.name, 'pinyin' in hero ? h('small', null, hero.pinyin) : null, h('small', null, locked ?
        '还差 ' + (hero.score-score) + ' 荣耀分' : score < hero.score ? '临时体验' : '已拥有')));
      return b;
    })));
    panel.appendChild(stage);
    const poet=poetFor(g.id);
    function attach(){
      if(poet)scroll(stage,poet,()=>{stopAll();sayPoem(g.id,'end',ctx.settings.muted || ctx.settings.charVoice===false);},stopAll);
    }
    attach();
    const caption = h('strong', null, g.name, ' · ', g.move);
    panel.appendChild(h('div', { class: 'gg-row' }, caption, h('span', null, info.hint)));
    panel.appendChild(controls);
    let armor = false;
    function cast() {
      stopAll();
      const canvas = h('canvas');
      stage.textContent = '';
      stage.appendChild(canvas);
      const paint = animateSignature(canvas, signatureFor(ch), false, ch);
      ctx.audio.play('superStart');
      const startTime = performance.now();
      function frame(now: number) {
        if (!canvas.isConnected) return;
        if (now - startTime < SUPER_END_MS) {
          paint(now);
          requestAnimationFrame(frame);
        } else {
          canvas.remove();
          stage.appendChild(pic);attach();
        }
      }
      requestAnimationFrame(frame);
    }
    function practice() {
      stopAll();
      const game = createPractice('duel');
      function draw() {
        controls.textContent = '';
        const s = game.state();
        const q = s.question;
        caption.textContent = s.done ? '命中！伤害 ' + s.damage :
          (s.hint ? '再试试！' : '') + q?.prompt + '　能量 ' + s.progress + ' / ' + s.target;
        if (q) q.options.forEach((o,i) => controls.appendChild(button(o, () => {
          game.answer(q.id, i);
          const now = game.state();
          showPose(q.answerIndex === i ? ch.attack : ch.hit);
          draw();
          if (now.done && q.answerIndex === i) {
            showPose(ch.win);
            cast();
          }
        }, s.hint && i === q.answerIndex ? 'gg-on' : '')));
        controls.appendChild(button('结束练习', () => browse(index)));
      }
      draw();
    }
    const change = button('看变身', () => {
      armor = !armor;
      showPose(armor ? awakened(g.id)! : ch.idle);
      change.textContent = armor ? '看平时' : '看变身';
    });
    controls.appendChild(change);
    controls.appendChild(button('听名字', () => speakName(g.id, ctx.settings.muted || ctx.settings.charVoice === false)));
    if (g.id === 'pixiu') controls.appendChild(button('试试升级', () => {
      level = nextPracticeLevel(level);
      showPose(armor ? awakened(g.id)! : ch.idle);
      caption.textContent = '预览 · ' + level + '级 ' + PALETTE[level-1][0];
    }));
    controls.appendChild(button('看大招', cast));
    const tryIt = button('免费练习', practice);
    if (getPlaytimeStatus().locked) {
      tryIt.disabled = true;
      tryIt.textContent = '明天再练';
    }
    controls.appendChild(tryIt);
    if (select && canUse) controls.appendChild(button(score >= g.score ? '选我出战' : '临时体验',
      () => { stopAll(); book.remove(); select(g.id); }, 'gg-on'));
  }
  browse(start);
}

export function gloryResult(root: HTMLElement, ctx: AppContext, battle: BattleParams, rewards: UnlockSettlement) {
  const sides = (['p1','p2'] as const).filter(side => rewards.players[side]?.glory);
  if (!sides.length) {
    root.querySelector('.ul-result-chips')?.remove();
    return;
  }
  const queue: { side: PlayerId; hero: typeof GUARDIANS[number] }[] = [];
  const layer = h('section', { class: 'gg-mask', role: 'dialog', 'aria-label': '荣耀分' });
  const cards = h('div', { class: 'gg-row' });
  const close = () => layer.remove();
  const equipped = { ...battle.chars };
  const fight = () => {
    const launch = () => ctx.go('battle', { ...battle, chars: equipped, defender: undefined });
    if (!getPlaytimeStatus().locked) return launch();
    close();
    openRestLockModal(root, ctx, { onUnlocked: launch, restLabel: '好的，回大厅', onRest: () => ctx.go('home') });
  };
  const footer = h('div', { class: 'gg-row' });
  const panel = h('div', { class: 'gg-panel' }, h('strong', null, '本局荣耀分'), cards, footer);
  layer.appendChild(panel);
  for (const side of sides) {
    const gain = rewards.players[side]!.glory!;
    const { total, before, heroes } = gain;
    const key = profileKey(battle, side);
    const info = progress(total);
    const bar = h('i', { style: { width: (total / (info.goal ?? total))*100 + '%' } });
    const card = h('div', { class: 'gg-gain' },
      h('strong', null, profileName(key), ' · ', info.rank),
      h('p', null, gain.items.join('　')),
      h('p', null, '星火 +', rewards.players[side]!.sparksGained, '　宝箱 +', rewards.players[side]!.chestsGained),
      h('strong', null, '荣耀分 ', before, ' → ', total, '（+', total-before, '）'),
      h('div', { class: 'gg-meter' }, bar),
      info.goal ? total + ' / ' + info.goal + '　' : '', info.hint);
    cards.appendChild(card);
    heroes.forEach(hero => queue.push({ side, hero }));
    const pick = (id: GuardianId) => {
      equipped[side] = id;
      choice.textContent = characterFor(id).nameZh + ' · 已选';
    };
    const choice = button(heroes.length ? '选择新英雄' : '英雄图鉴', () =>
      heroBook(root, ctx, key, GUARDIANS.indexOf(heroes[0] ?? info.next ?? GUARDIANS[GUARDIANS.length-1]), pick));
    card.appendChild(h('div', { class: 'gg-row' }, choice));
  }
  footer.appendChild(button('看成绩单', close));
  if (rewards.saved === false) footer.appendChild(h('strong', null, '本次进度未保存'));
  else footer.appendChild(button('立即出战', fight, 'gg-on'));
  const summary = sides.map(side => {
    const gain = rewards.players[side]!.glory!;
    return side.toUpperCase() + ' +' + (gain.total - gain.before);
  });
  const review = button('荣耀分　' + summary.join('　'), () => root.appendChild(layer));
  root.querySelector('.ul-result-bar')?.appendChild(review);
  const chips = root.querySelector('.ul-result-chips');
  if (chips && !root.querySelector('.sc-result-band')) panel.insertBefore(chips, footer); // V09：奖励带存在时收获条留在带内
  if (!queue.length && rewards.saved !== false) return;
  root.appendChild(layer);
  if (rewards.saved === false) return;
  function summon(i: number) {
    const next = queue[i];
    if (!next) return;
    const { side, hero } = next;
    const key = profileKey(battle, side);
    summonScene(root, layer, ctx, key, hero, i+1 === queue.length ? '看荣耀分' : '下一位',
      () => summon(i+1), () => { equipped[side] = hero.id; fight(); });
  }
  summon(0);
}

export function summonScene(root: HTMLElement, layer: HTMLElement, ctx: AppContext, key: string,
  hero: typeof GUARDIANS[number], label: string, next: () => void, fight?: () => void) {
  const family = Math.floor(GUARDIANS.indexOf(hero)/4);
  const motes = ['✿✦❀','ϟ⚙ϟ','✧✵✧','★✦★'][family] ?? '✧◆✦';
  const scene = h('div', { class: 'gg-summon' + (simpleFx() ? ' gg-still' : '') },
    h('strong', null, profileName(key), ' · 恭喜解锁新英雄！'),
    h('div', { class: 'gg-orbit', 'aria-hidden': 'true' }, Array.from({ length: 12 }, (_,j) =>
      h('i', { style: { transform: 'rotate(' + j*30 + 'deg) translateY(-303px)' } }, motes[j%3]))),
    h('img', { src: characterFor(hero.id).idle, alt: hero.name }),
    h('strong', null, hero.series, ' · ', hero.name, '　', hero.move),
    h('div', { class: 'gg-row' },
      fight ? button('跳过全部', () => scene.remove()) : null,
      button('查看英雄', () => heroBook(root, ctx, key, GUARDIANS.indexOf(hero))),
      fight ? button('立即出战', fight, 'gg-on') : null,
      button(label, () => { scene.remove(); next(); })));
  const poem=poetFor(hero.id);
  if(poem)scene.insertBefore(h('div',{class:'poet-banner'},poem.quote),scene.firstChild);
  scene.style.setProperty('--halo', poem?(poem.number<105?'#ffcf69':'#62e3cb'):characterFor(hero.id).color);
  ctx.audio.play('summon');
  layer.appendChild(scene);
}
