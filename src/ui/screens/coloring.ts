import { characterFor } from '../../characters';
import { levelOf, profileName, XP_PER_LEVEL } from '../../core/progression/collection';
import { coloringCards } from '../../core/progression/coloring';
import { track } from '../../core/analytics/metrics';
import { readKey, writeKey } from '../../core/platform/kv';
import type { CharacterId } from '../../core/types';
import { printCards, saveCard } from '../common/color-export';
import { h, onTap } from '../common/dom';
import { decorateBackButton } from '../common/back-button';
import '../../styles/coloring.css';

function action(label: string, css: string, run: () => void) {
  const button = h('button', { class: 'cl-btn cn-strong ' + css, type: 'button' }, label);
  onTap(button, run);
  return button;
}

export function coloringButton(room: HTMLElement, key: string, hero: CharacterId, xp: number) {
  const cards = coloringCards(hero);
  if (!cards.length) return null;
  const count = cards.filter(card => card.level <= levelOf(xp)).length;
  // 只在本机记下看过哪些卡，已获得的卡始终按当前玩家熟练度计算。
  const seenKey = 'wordarena.colorSeen.v1.' + JSON.stringify([key, hero]);
  let seen = Number(readKey(seenKey)) || 0;
  const unseen = (index: number) => index < count && !(seen & (1 << index));
  const entry = action('涂色卡', 'cl-color-open', open);
  function badge() {
    const fresh = cards.some((_, i) => unseen(i));
    entry.classList.toggle('has-new', fresh);
    entry.setAttribute('aria-label', '涂色卡，已获得 ' + count + ' / ' + cards.length + (fresh ? '，有新卡' : ''));
  }
  badge();
  function open() {
    if (room.querySelector('.color-book')) return;
    const book = h('section', { class: 'color-book', role: 'dialog', 'aria-label': '英雄涂色册', 'aria-modal': 'true' });
    const behind = Array.from(room.children).filter(el => !el.hasAttribute('inert'));
    behind.forEach(el => el.setAttribute('inert', ''));
    let selected = Math.max(0, count - 1);
    let words = true;
    let reference = false;
    let busy = false;
    function close() {
      if (busy) return;
      book.remove();
      behind.forEach(el => el.removeAttribute('inert'));
      badge();
      entry.focus();
    }
    const back = decorateBackButton(action('返回收藏室', 'color-back', close));
    const list = h('div', { class: 'color-list' });
    const paper = h('div', { class: 'color-paper' });
    const tools = h('div', { class: 'color-tools' });
    const status = h('div', { class: 'color-status', role: 'status' });
    const rows = cards.map((card, i) => {
      const row = action('', 'color-row', () => {
        if (busy) return;
        selected = i;
        reference = false;
        draw();
        rows[i].focus();
      });
      row.appendChild(i < count ? h('img', { src: card.art, alt: '' }) : h('b', null, '?'));
      row.appendChild(h('span', null, h('small', null, card.level + ' 级'), card.title));
      list.appendChild(row);
      return row;
    });
    async function output(mode: 'save' | 'print' | 'set') {
      if (busy || selected >= count || (mode === 'set' && count < cards.length)) return;
      busy = true;
      status.textContent = '正在准备涂色页…';
      book.setAttribute('aria-busy', 'true');
      try {
        if (mode === 'save') await saveCard(cards[selected], words);
        else await printCards(mode === 'set' ? cards : [cards[selected]], words);
        track({ e: 'feature', name: 'coloring_export', act: mode, detail: hero });
        status.textContent = mode === 'save' ? '图片已保存，请在下载记录里查看' : '';
      } catch {
        status.textContent = '保存没成功，请重试，或改点「打印涂色纸 / 存 PDF」';
      } finally {
        busy = false;
        book.removeAttribute('aria-busy');
      }
    }
    function draw(focus?: string) {
      const card = cards[selected];
      const locked = selected >= count;
      if (!locked && unseen(selected)) {
        seen |= 1 << selected;
        writeKey(seenKey, String(seen));
      }
      rows.forEach((row, i) => {
        row.classList.toggle('is-on', selected === i);
        row.setAttribute('aria-pressed', String(selected === i));
        row.querySelector('small')!.textContent = cards[i].level + ' 级 · ' + (i >= count ? '待解锁' : unseen(i) ? '新卡' : '已获得');
      });
      paper.textContent = tools.textContent = status.textContent = '';
      const pose = characterFor(hero, card.level);
      const hint = (index: number) => '再答对 ' + ((cards[index].level - 1) * XP_PER_LEVEL - xp) + ' 题解锁';
      if (locked) {
        paper.appendChild(h('div', { class: 'color-secret' },
          h('div', { class: 'color-peek', style: { backgroundImage: 'url("' + card.art + '")' } }),
          h('small', null, card.level + ' 级 · 先偷看一角'), card.title,
          h('strong', null, hint(selected)),
          h('div', { class: 'color-meter' }, h('i', { style: { width: xp / ((card.level - 1) * XP_PER_LEVEL) * 100 + '%' } })),
        ));
        tools.appendChild(h('strong', null, '和' + card.heroName + '一起升级'));
        tools.appendChild(h('img', { src: pose.idle, alt: card.heroName }));
        tools.appendChild(h('p', null, '带上这位英雄出战，每答对 1 题就离升级近一步，打完一局输赢都算！'));
        return;
      }
      paper.appendChild(h('img', { src: card.art, alt: card.title + '涂色页' }));
      if (words) paper.appendChild(h('div', null, card.words.join('　')));
      tools.appendChild(h('strong', null, card.title));
      tools.appendChild(h('div', { class: 'color-stars', 'aria-label': '涂色难度 ' + (selected + 1) + ' 星' }, '难度 ' + '★'.repeat(selected + 1)));
      tools.appendChild(action('保存图片', 'color-save is-on', () => output('save')));
      tools.appendChild(action('打印涂色纸 / 存 PDF', 'color-print', () => output('print')));
      if (count === cards.length) tools.appendChild(action('打印整套', 'color-set', () => output('set')));
      else tools.appendChild(h('p', null, hint(count) + '下一张'));
      const toggle = (label: string, css: string, active: boolean, change: () => void) => {
        const btn = action(label, css, () => {
          if (busy) return;
          change();
          draw('.' + css);
        });
        btn.setAttribute('aria-pressed', String(active));
        tools.appendChild(btn);
      };
      toggle(words ? '带单词：开' : '带单词：关', 'color-words', words, () => { words = !words; });
      toggle(reference ? '收起彩色样图' : '看彩色样图', 'color-reference', reference, () => { reference = !reference; });
      if (reference) tools.appendChild(h('img', { src: pose.idle, alt: card.heroName + '彩色样图' }));
      if (focus) tools.querySelector<HTMLButtonElement>(focus)?.focus();
    }
    book.appendChild(h('header', null, back, h('strong', null, '英雄涂色册'), h('span', null,
      profileName(key) + ' · ' + cards[0].heroName + '　' + count + '/' + cards.length)));
    book.appendChild(list);
    book.appendChild(paper);
    book.appendChild(h('aside', null, tools, status));
    book.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key === 'Tab') {
        const buttons = book.querySelectorAll('button');
        const last = buttons[buttons.length - 1];
        if (e.shiftKey && e.target === back) { e.preventDefault(); last.focus(); }
        if (!e.shiftKey && e.target === last) { e.preventDefault(); back.focus(); }
      }
    });
    room.appendChild(book);
    draw();
    rows[selected].focus();
  }
  return { entry, open };
}
