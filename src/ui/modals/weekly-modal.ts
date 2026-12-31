import type { AppContext } from '../../app';
import { loadMastery } from '../../core/learning/mastery';
import { REVIEW_MIN } from '../../core/battle/modes';
import { weeklyReport } from '../../core/learning/weekly';
import { h, onTap } from '../common/dom';
import { icon } from '../common/icons';
import { getPlaytimeStatus } from '../../core/learning/playtime';
import { openRestLockModal } from './playtime-modal';
import { buildReviewBattle, usableReviewWords } from '../common/review';

function fmtDelta(n: number, unit = ''): string {
  if (n > 0) return `↑ +${n}${unit}`;
  if (n < 0) return `↓ ${Math.abs(n)}${unit}`;
  return '持平';
}

function deltaClass(n: number): string {
  if (n > 0) return 'sc-wk-delta is-up';
  if (n < 0) return 'sc-wk-delta is-down';
  return 'sc-wk-delta';
}

/** 家长本周战报弹窗：一屏看完，方便截图；可直接用易错词开一局 */
export function openWeeklyModal(root: HTMLElement, ctx: AppContext): () => void {
  const old = root.querySelector('.sc-wk-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const mask = h('div', {
    class: 'modal-mask sc-wk-mask',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': '本周战报',
  });
  const modal = h('div', { class: 'modal sc-wk-modal' });
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const store = loadMastery();
  const names = Object.keys(store.players).sort((a, b) => {
    const ua = store.players[a]?.updatedAt || 0;
    const ub = store.players[b]?.updatedAt || 0;
    return ub - ua;
  });
  let selected = names[0] ?? '';

  const render = () => {
    modal.innerHTML = '';
    const profile = selected ? store.players[selected] : undefined;
    const report = weeklyReport(profile, Date.now(), selected || '游客');

    const titleRow = h(
      'div',
      { class: 'sc-wk-head' },
      h('h2', { class: 'cn-strong' }, '本周战报'),
      h('span', { class: 'sc-wk-range dim' }, `${report.weekStartDay} ～ ${report.weekEndDay}`),
    );

    const tabs = h('div', { class: 'sc-wk-tabs' });
    if (names.length === 0) {
      tabs.appendChild(h('span', { class: 'dim sc-wk-empty-tip' }, '还没有学习记录，打完一局就会生成战报'));
    } else {
      for (let i = 0; i < names.length; i++) {
        const key = names[i];
        const label = key ? key : '未命名玩家';
        const btn = h(
          'button',
          { class: key === selected ? 'btn btn-primary sc-wk-tab' : 'btn btn-ghost sc-wk-tab', type: 'button' },
          label,
        );
        onTap(btn, () => {
          ctx.audio.play('tap');
          selected = key;
          render();
        });
        tabs.appendChild(btn);
      }
    }

    const accStr = report.thisWeek.accuracy !== null ? Math.round(report.thisWeek.accuracy * 100) + '%' : '—';
    const accDelta = report.delta.accuracyPt;

    const kpiCard = (label: string, val: string, deltaText: string, cls: string) =>
      h(
        'div',
        { class: 'sc-wk-kpi' },
        h('div', { class: 'sc-wk-kpi-label dim' }, label),
        h('div', { class: 'sc-wk-kpi-val display' }, val),
        h('div', { class: cls }, deltaText),
      );

    const kpis = h(
      'div',
      { class: 'sc-wk-kpis' },
      kpiCard('本周练习', `${report.thisWeek.days} 天`, '较上周 ' + fmtDelta(report.delta.days, ' 天'), deltaClass(report.delta.days)),
      kpiCard('本周答题', `${report.thisWeek.answered} 题`, '较上周 ' + fmtDelta(report.delta.answered, ' 题'), deltaClass(report.delta.answered)),
      kpiCard('正确率', accStr, accDelta !== null ? '较上周 ' + fmtDelta(accDelta, '%') : '较上周 —', deltaClass(accDelta ?? 0)),
      kpiCard('新掌握', `${report.thisWeek.newlyMastered} 项`, `累计掌握 ${report.masteredTotal} · 待复习 ${report.dueNow}`, deltaClass(report.delta.newlyMastered)),
    );

    const adviceBox = h('div', { class: 'sc-wk-advice' });
    for (let i = 0; i < report.actionAdvice.length; i++) {
      const a = report.actionAdvice[i];
      adviceBox.appendChild(
        h(
          'div',
          { class: 'sc-wk-advice-item is-' + a.kind },
          h('div', { class: 'sc-wk-advice-title cn-strong' }, a.title),
          h('div', { class: 'sc-wk-advice-text' }, a.text),
        ),
      );
    }

    const missedList = h('div', { class: 'sc-wk-missed' });
    missedList.appendChild(h('div', { class: 'sc-wk-sec-title cn-strong' }, '本周最易错的 5 道题'));
    if (!report.topMissed.length) {
      missedList.appendChild(h('div', { class: 'sc-wk-none dim' }, '本周暂无错题，保持很棒！'));
    } else {
      for (let i = 0; i < report.topMissed.length; i++) {
        const m = report.topMissed[i];
        missedList.appendChild(
          h(
            'div',
            { class: 'sc-wk-row' },
            h('span', { class: 'sc-wk-rank display' }, String(i + 1)),
            h('span', { class: 'sc-wk-word cn-strong' }, m.label),
            h('span', { class: 'sc-wk-sub dim' }, `${m.sub} · ${m.causeTag}`),
            h('span', { class: 'sc-wk-cnt' }, `错 ${m.wrong} 次`),
          ),
        );
      }
    }

    const usable = usableReviewWords(report.reviewWords);
    const canReview = usable.length >= REVIEW_MIN;
    const reviewBtn = h(
      'button',
      { class: 'btn btn-primary', type: 'button', ...(canReview ? {} : { disabled: 'true' }) },
      icon('swords', 32),
      canReview ? `用易错英语词开一局（${usable.length} 词）` : `错过的英语单词满 ${REVIEW_MIN} 个就能开专场复习`,
    );
    onTap(reviewBtn, () => {
      if (!canReview) return;
      ctx.audio.play('tap');
      const launch = () => {
        close();
        ctx.go('battle', buildReviewBattle(ctx.settings, usable));
      };
      if (getPlaytimeStatus().locked) {
        openRestLockModal(root, ctx, { onUnlocked: launch });
        return;
      }
      launch();
    });

    const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '关闭');
    onTap(closeBtn, () => {
      ctx.audio.play('tap');
      close();
    });

    modal.appendChild(titleRow);
    modal.appendChild(tabs);
    modal.appendChild(kpis);
    modal.appendChild(adviceBox);
    modal.appendChild(missedList);
    modal.appendChild(h('div', { class: 'sc-wk-foot' }, reviewBtn, closeBtn));
  };

  render();
  mask.appendChild(modal);
  root.appendChild(mask);
  return close;
}
