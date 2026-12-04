import { icon } from './icons';
import type { AppContext } from '../../app';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { clearBattleHistory, loadMatchHistory, loadMissedStats } from '../../core/history';
import { saveList } from '../../core/storage';
import { validateForBattle } from '../../core/wordlist';
import { h, onTap, uid } from './dom';

type Tab = 'missed' | 'matches';

function fmtDur(ms: number): string {
  const sec = Math.max(1, Math.round(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? m + '分' + (s < 10 ? '0' : '') + s + '秒' : s + '秒';
}

function fmtPct(v: number): string {
  return Math.round(v * 100) + '%';
}

export function openHistoryModal(root: HTMLElement, ctx: AppContext): () => void {
  const old = root.querySelector('.sc-hist-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  let tab: Tab = 'missed';
  const statusLine = h('div', { class: 'sc-sound-status' }, '');
  const body = h('div', { class: 'sc-hist-body' });
  const tabMissed = h('button', { class: 'chip on', type: 'button' }, '高频易错词');
  const tabMatches = h('button', { class: 'chip', type: 'button' }, '近期战绩');
  const saveTopBtn = h('button', { class: 'btn btn-ghost btn-sm sc-sound-bgm-btn', type: 'button' }, '易错词存为词表');
  const clearBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '清空记录');
  const closeBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '完成');

  const mask = h('div', { class: 'modal-mask sc-hist-mask', role: 'dialog', 'aria-label': '错词榜与战绩' });
  const close = () => {
    stopSpeaking();
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const render = () => {
    tabMissed.className = 'chip' + (tab === 'missed' ? ' on' : '');
    tabMatches.className = 'chip' + (tab === 'matches' ? ' on' : '');
    body.innerHTML = '';

    const missed = loadMissedStats();
    const matches = loadMatchHistory();
    saveTopBtn.style.display = tab === 'missed' && missed.length >= 4 ? '' : 'none';

    if (tab === 'missed') {
      if (!missed.length) {
        body.appendChild(h('div', { class: 'sc-hist-empty dim' }, '还没有错词记录，打完一局就会自动统计在这里。'));
        return;
      }
      const grid = h('div', { class: 'sc-hist-grid' });
      const top = missed.slice(0, 12);
      for (let i = 0; i < top.length; i++) {
        (function (item, idx) {
          const speakable = canSpeak(item.en);
          const rankClass = idx < 3 ? ' is-rank-' + (idx + 1) : '';
          const card = h(
            'div',
            { class: 'sc-hist-word' + (speakable ? ' is-speak' : ''), title: speakable ? '点击朗读英文' : undefined },
            h('span', { class: 'sc-hist-rank display' + rankClass }, '#' + (idx + 1)),
            h(
              'div',
              { class: 'sc-hist-wcopy' },
              h('div', { class: 'sc-hist-wen' }, speakable ? icon('speaker', 24) : null, item.en),
              h('div', { class: 'sc-hist-wzh dim' }, item.zh),
            ),
            h('div', { class: 'sc-hist-count' }, '错 ' + item.times + ' 次 · ' + item.matches + ' 局'),
          );
          if (speakable) {
            onTap(card, () => speakEnglish(item.en, ctx.settings.muted));
          }
          grid.appendChild(card);
        })(top[i], i);
      }
      body.appendChild(grid);
      return;
    }

    if (!matches.length) {
      body.appendChild(h('div', { class: 'sc-hist-empty dim' }, '还没有战绩记录，快去打一局吧！'));
      return;
    }
    const list = h('div', { class: 'sc-hist-list' });
    const shown = matches.slice(0, 10);
    for (let i = 0; i < shown.length; i++) {
      const m = shown[i];
      const winText = m.winner === 'p1' ? m.p1Name + ' 胜' : m.winner === 'p2' ? m.p2Name + ' 胜' : '平局';
      const winClass = m.winner ? 'sc-hist-win-pill is-win' : 'sc-hist-win-pill is-draw';
      list.appendChild(
        h(
          'div',
          { class: 'sc-hist-row' },
          h('div', { class: 'sc-hist-rlist cn-strong' }, m.listName),
          h(
            'div',
            { class: 'sc-hist-rvs' },
            h('span', { class: 'sc-hist-player' }, m.p1Name + ' ' + fmtPct(m.p1Accuracy)),
            h('span', { class: 'sc-hist-vs display' }, 'VS'),
            h('span', { class: 'sc-hist-player' }, m.p2Name + ' ' + fmtPct(m.p2Accuracy)),
          ),
          h('div', { class: 'sc-hist-rwin' }, h('span', { class: winClass }, winText)),
          h('div', { class: 'sc-hist-rmeta dim' }, fmtDur(m.durationMs) + ' · 错 ' + m.missedCount + ' 词'),
        ),
      );
    }
    body.appendChild(list);
  };

  onTap(tabMissed, () => {
    ctx.audio.play('tap');
    tab = 'missed';
    render();
  });
  onTap(tabMatches, () => {
    ctx.audio.play('tap');
    tab = 'matches';
    render();
  });
  onTap(saveTopBtn, () => {
    ctx.audio.play('tap');
    const words = loadMissedStats().slice(0, 20).map((w) => ({ en: w.en, zh: w.zh }));
    const err = validateForBattle(words);
    if (err) {
      statusLine.textContent = err;
      return;
    }
    const now = Date.now();
    saveList({
      id: uid('wl-'),
      name: '高频易错词 Top ' + words.length,
      grade: '其他',
      unit: '错词榜',
      words,
      builtin: false,
      createdAt: now,
      updatedAt: now,
    });
    statusLine.textContent = '已存入词表「高频易错词 Top ' + words.length + '」';
  });
  onTap(clearBtn, () => {
    ctx.audio.play('tap');
    clearBattleHistory();
    statusLine.textContent = '已清空全部错词与战绩记录';
    render();
  });
  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    close();
  });

  const modal = h(
    'div',
    { class: 'panel sc-sound-modal sc-hist-modal' },
    h(
      'div',
      { class: 'sc-sound-head' },
      h('div', { class: 'sc-sound-title cn-strong' }, '高频错词榜与战绩'),
      closeBtn,
    ),
    h(
      'div',
      { class: 'sc-sound-bar' },
      h('div', { class: 'sc-sound-styles' }, tabMissed, tabMatches),
      saveTopBtn,
      clearBtn,
    ),
    body,
    statusLine,
  );

  mask.appendChild(modal);
  root.appendChild(mask);
  render();
  return close;
}
