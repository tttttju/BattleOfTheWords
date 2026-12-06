import { icon } from './icons';
import type { AppContext } from '../../app';
import {
  createParentChallenge,
  DAILY_LIMIT_OPTIONS,
  extendPlaytimeToday,
  formatPlaytime,
  getPlaytimeStatus,
  resetPlaytimeToday,
  setDailyLimit,
  unlockPlaytimeToday,
} from '../../core/playtime';
import { h, onTap } from './dom';

function removeExisting(root: HTMLElement): void {
  const old = root.querySelector('.sc-pt-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);
}

function buildParentGate(
  ctx: AppContext,
  titleText: string,
  subtitleText: string,
  onPassed: () => void,
  onCancel: () => void,
): HTMLElement {
  const box = h('div', { class: 'sc-pt-gate' });
  const feedback = h('div', { class: 'sc-pt-gate-msg' }, '');
  const promptEl = h('div', { class: 'sc-pt-gate-q display' }, '');
  const choicesEl = h('div', { class: 'sc-pt-gate-opts' });

  const renderChallenge = () => {
    const ch = createParentChallenge();
    promptEl.textContent = ch.prompt;
    choicesEl.innerHTML = '';
    for (let i = 0; i < ch.options.length; i++) {
      (function (val) {
        const btn = h('button', { class: 'btn btn-ghost sc-pt-opt', type: 'button' }, String(val));
        onTap(btn, () => {
          if (val === ch.answer) {
            ctx.audio.play('correct');
            onPassed();
          } else {
            ctx.audio.play('wrong');
            feedback.textContent = '算错啦，换一题再试试';
            renderChallenge();
          }
        });
        choicesEl.appendChild(btn);
      })(ch.options[i]);
    }
  };

  const backBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '返回');
  onTap(backBtn, () => {
    ctx.audio.play('tap');
    onCancel();
  });

  renderChallenge();
  box.appendChild(h('h3', { class: 'sc-pt-gate-title cn-strong' }, titleText));
  box.appendChild(h('p', { class: 'sc-pt-gate-sub dim' }, subtitleText));
  box.appendChild(promptEl);
  box.appendChild(choicesEl);
  box.appendChild(feedback);
  box.appendChild(h('div', { class: 'sc-pt-foot' }, backBtn));
  return box;
}

/** 家长护眼限时设置弹窗 */
export function openPlaytimeModal(
  root: HTMLElement,
  ctx: AppContext,
  onChange?: () => void,
  skipGate = false,
): () => void {
  removeExisting(root);

  const mask = h('div', { class: 'modal-mask sc-pt-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '护眼游玩限时' });
  const modal = h('div', { class: 'modal sc-pt-modal' });
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  let unlocked = skipGate || !getPlaytimeStatus().enabled;

  const renderSettings = () => {
    const st = getPlaytimeStatus();
    modal.innerHTML = '';

    const pct = st.enabled && st.effectiveLimitMs > 0
      ? Math.min(100, Math.round((st.usedMs / st.effectiveLimitMs) * 100))
      : 0;
    const summaryText = !st.enabled
      ? '当前未开启限时 · 今日已对战 ' + formatPlaytime(st.usedMs)
      : st.unlockedToday
        ? '今日已临时不限 · 今日已对战 ' + formatPlaytime(st.usedMs)
        : st.locked
          ? '今日已玩满 ' + formatPlaytime(st.usedMs) + '（已达上限）'
          : '今日已玩 ' + formatPlaytime(st.usedMs) + ' / 上限 ' + Math.round(st.effectiveLimitMs / 60000) + ' 分钟（余 ' + formatPlaytime(st.remainingMs) + '）';

    const statusBar = h(
      'div',
      { class: 'sc-pt-summary' + (st.locked ? ' is-locked' : '') },
      h('div', { class: 'sc-pt-summary-text cn-strong' }, summaryText),
      st.enabled
        ? h(
            'div',
            { class: 'sc-pt-track' },
            h('div', { class: 'sc-pt-fill', style: { width: pct + '%' } }),
          )
        : null,
    );

    const grid = h('div', { class: 'sc-pt-limits' });
    for (let i = 0; i < DAILY_LIMIT_OPTIONS.length; i++) {
      (function (min) {
        const on = st.dailyLimitMin === min;
        const label = min === 0 ? '不限时' : min + ' 分钟';
        const chip = h(
          'button',
          { class: 'btn btn-ghost sc-pt-limit-btn' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on) },
          label,
        );
        onTap(chip, () => {
          ctx.audio.play('tap');
          setDailyLimit(min);
          if (onChange) onChange();
          renderSettings();
        });
        grid.appendChild(chip);
      })(DAILY_LIMIT_OPTIONS[i]);
    }

    const quickRow = h('div', { class: 'sc-pt-quick' });
    if (st.enabled) {
      const add10 = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '+10 分钟');
      const add15 = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '+15 分钟');
      const freeToday = h(
        'button',
        { class: 'btn btn-ghost btn-sm' + (st.unlockedToday ? ' on' : ''), type: 'button' },
        st.unlockedToday ? '今日已不限' : '今日不限',
      );
      const resetBtn = h('button', { class: 'btn btn-ghost btn-sm', type: 'button' }, '清零今日');
      onTap(add10, () => {
        ctx.audio.play('tap');
        extendPlaytimeToday(10);
        if (onChange) onChange();
        renderSettings();
      });
      onTap(add15, () => {
        ctx.audio.play('tap');
        extendPlaytimeToday(15);
        if (onChange) onChange();
        renderSettings();
      });
      onTap(freeToday, () => {
        ctx.audio.play('tap');
        unlockPlaytimeToday();
        if (onChange) onChange();
        renderSettings();
      });
      onTap(resetBtn, () => {
        ctx.audio.play('tap');
        resetPlaytimeToday();
        if (onChange) onChange();
        renderSettings();
      });
      quickRow.appendChild(add10);
      quickRow.appendChild(add15);
      quickRow.appendChild(freeToday);
      quickRow.appendChild(resetBtn);
    }

    const doneBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '完成');
    onTap(doneBtn, () => {
      ctx.audio.play('tap');
      close();
    });

    modal.appendChild(
      h(
        'div',
        { class: 'sc-pt-head' },
        h('div', { class: 'sc-pt-title cn-strong' }, icon('clock', 36), '护眼游玩限时'),
        doneBtn,
      ),
    );
    modal.appendChild(statusBar);
    modal.appendChild(h('div', { class: 'sc-pt-label cn-strong' }, '每日对战上限'));
    modal.appendChild(grid);
    if (st.enabled) {
      modal.appendChild(h('div', { class: 'sc-pt-label cn-strong' }, '今日快捷调整'));
      modal.appendChild(quickRow);
    }
    modal.appendChild(h('p', { class: 'sc-pt-note dim' }, '对战途中不会强行打断，本局打完后柔和提醒休息；次日自动重新计时。'));
  };

  const renderGate = () => {
    modal.innerHTML = '';
    modal.appendChild(
      buildParentGate(
        ctx,
        '家长确认',
        '已开启护眼限时，请家长算对下面这道题后再调整设置',
        () => {
          unlocked = true;
          renderSettings();
        },
        close,
      ),
    );
  };

  if (unlocked) renderSettings();
  else renderGate();

  mask.appendChild(modal);
  onTap(mask, (e) => {
    if (e.target === mask) close();
  });
  root.appendChild(mask);
  return close;
}

export interface RestLockOptions {
  /** 家长解锁或延长时长后的回调 */
  onUnlocked?: () => void;
  /** 点击「好的，去休息」时的可选回调（不传则仅关闭弹窗） */
  onRest?: () => void;
  restLabel?: string;
}

/** 护眼休息时间到提醒弹窗（不强行打断对战，开新局前拦截） */
export function openRestLockModal(root: HTMLElement, ctx: AppContext, options: RestLockOptions = {}): () => void {
  removeExisting(root);

  const mask = h('div', { class: 'modal-mask sc-pt-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '休息一下眼睛吧' });
  const modal = h('div', { class: 'modal sc-pt-modal sc-pt-rest-modal' });
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const renderRest = () => {
    const st = getPlaytimeStatus();
    const limitMin = Math.round(st.effectiveLimitMs / 60000);
    modal.innerHTML = '';

    const restBtn = h('button', { class: 'btn btn-primary sc-pt-big-btn', type: 'button' }, options.restLabel || '好的，去休息');
    const parentBtn = h('button', { class: 'btn btn-ghost sc-pt-big-btn', type: 'button' }, '家长解锁 / 延长');

    onTap(restBtn, () => {
      ctx.audio.play('tap');
      close();
      if (options.onRest) options.onRest();
    });
    onTap(parentBtn, () => {
      ctx.audio.play('tap');
      renderParentCheck();
    });

    modal.appendChild(h('div', { class: 'sc-pt-rest-icon' }, icon('clock', 64)));
    modal.appendChild(h('h2', { class: 'sc-pt-rest-title cn-strong' }, '休息一下眼睛吧！'));
    modal.appendChild(
      h(
        'p',
        { class: 'sc-pt-rest-copy' },
        `今天已经玩满 ${formatPlaytime(st.usedMs)}（今日上限 ${limitMin} 分钟），远眺休息一会儿再来挑战！`,
      ),
    );
    modal.appendChild(h('p', { class: 'sc-pt-rest-tip dim' }, '错词点读、错词复习和词表管理不受影响，随时可以使用。'));
    modal.appendChild(h('div', { class: 'sc-pt-rest-actions' }, restBtn, parentBtn));
  };

  const renderParentCheck = () => {
    modal.innerHTML = '';
    modal.appendChild(
      buildParentGate(
        ctx,
        '家长解锁验证',
        '请家长答对下面这道口算题，可延长今日时长或调整限制',
        renderParentActions,
        renderRest,
      ),
    );
  };

  const renderParentActions = () => {
    modal.innerHTML = '';
    const add10 = h('button', { class: 'btn btn-primary sc-pt-big-btn', type: 'button' }, '延长 10 分钟');
    const add15 = h('button', { class: 'btn btn-ghost sc-pt-big-btn', type: 'button' }, '延长 15 分钟');
    const freeToday = h('button', { class: 'btn btn-ghost sc-pt-big-btn', type: 'button' }, '今日不限');
    const moreBtn = h('button', { class: 'btn btn-ghost sc-pt-big-btn', type: 'button' }, '修改每日上限');

    const finishUnlock = () => {
      close();
      if (options.onUnlocked) options.onUnlocked();
    };
    onTap(add10, () => {
      ctx.audio.play('tap');
      extendPlaytimeToday(10);
      finishUnlock();
    });
    onTap(add15, () => {
      ctx.audio.play('tap');
      extendPlaytimeToday(15);
      finishUnlock();
    });
    onTap(freeToday, () => {
      ctx.audio.play('tap');
      unlockPlaytimeToday();
      finishUnlock();
    });
    onTap(moreBtn, () => {
      ctx.audio.play('tap');
      openPlaytimeModal(root, ctx, options.onUnlocked, true);
    });

    modal.appendChild(h('h3', { class: 'sc-pt-gate-title cn-strong' }, '验证通过 · 选择操作'));
    modal.appendChild(h('p', { class: 'sc-pt-gate-sub dim' }, '次日会自动恢复原定的每日时长限制'));
    modal.appendChild(h('div', { class: 'sc-pt-unlock-grid' }, add10, add15, freeToday, moreBtn));
  };

  renderRest();
  mask.appendChild(modal);
  root.appendChild(mask);
  return close;
}
