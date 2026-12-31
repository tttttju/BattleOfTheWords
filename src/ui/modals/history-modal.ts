import { icon } from '../common/icons';
import type { AppContext } from '../../app';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { clearBattleHistory, loadMatchHistory, loadMissedStats } from '../../core/analytics/history';
import { loadMastery, masteryStats } from '../../core/learning/mastery';
import { saveList } from '../../core/platform/storage';
import { validateForBattle } from '../../core/questions/wordlist';
import { h, onTap, uid } from '../common/dom';

type Tab = 'missed' | 'matches' | 'progress';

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
  let clearConfirm = false;
  let clearTimer = 0;
  const statusLine = h('div', { class: 'sc-sound-status' }, '');
  const body = h('div', { class: 'sc-hist-body' });
  const tabMissed = h('button', { class: 'chip on', type: 'button' }, '高频易错词');
  const tabMatches = h('button', { class: 'chip', type: 'button' }, '近期战绩');
  const tabProgress = h('button', { class: 'chip', type: 'button' }, '学习进度');
  const saveTopBtn = h('button', { class: 'btn btn-ghost btn-sm sc-sound-bgm-btn', type: 'button' }, '易错词存为词表');
  const clearBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '清空错词与战绩');
  const closeBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '完成');

  const mask = h('div', { class: 'modal-mask sc-hist-mask', role: 'dialog', 'aria-label': '战绩与进度' });
  const close = () => {
    window.clearTimeout(clearTimer);
    stopSpeaking();
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const render = () => {
    tabMissed.className = 'chip' + (tab === 'missed' ? ' on' : '');
    tabMatches.className = 'chip' + (tab === 'matches' ? ' on' : '');
    tabProgress.className = 'chip' + (tab === 'progress' ? ' on' : '');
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
            h('span', { class: 'sc-hist-rank display' + rankClass }, String(idx + 1)),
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

    if (tab === 'progress') {
      const store = loadMastery();
      const names = Object.keys(store.players)
        .filter(name => name.trim() !== '')
        .sort((a, b) => store.players[b].updatedAt - store.players[a].updatedAt);
      if (!names.length) {
        body.appendChild(h('div', { class: 'sc-hist-empty dim' }, '还没有学习档案，填上玩家名字打一局就会记录。'));
        return;
      }
      const grid = h('div', { class: 'sc-progress-grid' });
      for (let i = 0; i < names.length; i++) {
        const name = names[i];
        const profile = store.players[name];
        const stats = masteryStats(profile);
        grid.appendChild(
          h(
            'div',
            { class: 'panel sc-progress-card' },
            h('div', { class: 'sc-progress-name cn-strong' }, name),
            h(
              'div',
              { class: 'sc-progress-stats' },
              h('span', null, '已掌握 ' + stats.mastered),
              h('span', null, '学习中 ' + stats.learning),
              h('span', null, '待复习 ' + stats.due),
            ),
            h('div', { class: 'sc-progress-days dim' }, '练过 ' + stats.days + ' 天'),
          ),
        );
      }
      body.appendChild(grid);
      const sessions = store.sessions.filter(s => s.answered[0] + s.answered[1] > 0);
      let answered = 0;
      let dueAsked = 0;
      let dueRight = 0;
      for (let i = 0; i < sessions.length; i++) {
        const s = sessions[i];
        answered += s.answered[0] + s.answered[1];
        dueAsked += s.dueAsked[0] + s.dueAsked[1];
        dueRight += s.dueRight[0] + s.dueRight[1];
      }
      const avg = sessions.length ? (answered / sessions.length).toFixed(1) : '—';
      const reviewRate = dueAsked ? fmtPct(dueRight / dueAsked) : '—';
      body.appendChild(
        h('div', { class: 'sc-progress-metrics dim' },
          '每局平均答题 ' + avg + ' 题 · 复习正确率 ' + reviewRate),
      );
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
          h('div', { class: 'sc-hist-rmeta dim' }, fmtDur(m.durationMs) + ' · 错 ' + m.missedCount + ' 题'),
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
  onTap(tabProgress, () => {
    ctx.audio.play('tap');
    tab = 'progress';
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
      name: '高频易错词（' + words.length + ' 词）',
      grade: '其他',
      unit: '错词榜',
      words,
      builtin: false,
      createdAt: now,
      updatedAt: now,
    });
    statusLine.textContent = '已存入词表「高频易错词（' + words.length + ' 词）」';
  });
  onTap(clearBtn, () => {
    ctx.audio.play('tap');
    if (!clearConfirm) {
      clearConfirm = true;
      clearBtn.textContent = '再点一次确认清空';
      statusLine.textContent = '再点一次将清空错词榜与近期战绩（不影响学习进度）';
      window.clearTimeout(clearTimer);
      clearTimer = window.setTimeout(() => {
        clearConfirm = false;
        clearBtn.textContent = '清空错词与战绩';
      }, 4000);
      return;
    }
    window.clearTimeout(clearTimer);
    clearConfirm = false;
    clearBtn.textContent = '清空错词与战绩';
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
      h('div', { class: 'sc-sound-title cn-strong' }, '战绩与进度'),
      closeBtn,
    ),
    h(
      'div',
      { class: 'sc-sound-bar' },
      h('div', { class: 'sc-sound-styles' }, tabMissed, tabMatches, tabProgress),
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
