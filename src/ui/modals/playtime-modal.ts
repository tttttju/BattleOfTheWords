import { icon } from '../common/icons';
import type { AppContext } from '../../app';
import {
  createParentChallenge,
  DAILY_LIMIT_OPTIONS,
  extendPlaytimeToday,
  formatPlaytime,
  getPlaytimeStatus,
  MAX_DAILY_LIMIT_MIN,
  resetPlaytimeToday,
  setDailyLimit,
  setParentGateEnabled,
  setWarnBeforeMin,
  unlockPlaytimeToday,
  WARN_BEFORE_OPTIONS,
} from '../../core/learning/playtime';
import { h, onTap } from '../common/dom';
import { track } from '../../core/analytics/metrics';
import { recordDailyLockHit } from '../../core/learning/daily-summary';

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
            track({ e: 'lock', kind: 'parent-gate', act: 'pass' });
            onPassed();
          } else {
            ctx.audio.play('wrong');
            track({ e: 'lock', kind: 'parent-gate', act: 'fail' });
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

/** 通用家长算术验证弹窗 */
export function openParentGateModal(
  root: HTMLElement,
  ctx: AppContext,
  titleText: string,
  subtitleText: string,
  onPassed: () => void,
): () => void {
  removeExisting(root);
  track({ e: 'lock', kind: 'parent-gate', act: 'show' });
  const mask = h('div', { class: 'modal-mask sc-pt-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': titleText });
  const modal = h('div', { class: 'modal sc-pt-modal' });
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };
  modal.appendChild(
    buildParentGate(
      ctx,
      titleText,
      subtitleText,
      () => {
        close();
        onPassed();
      },
      close,
    ),
  );
  mask.appendChild(modal);
  root.appendChild(mask);
  return close;
}

/** 家长护眼限时设置弹窗 */
export function openPlaytimeModal(
  root: HTMLElement,
  ctx: AppContext,
  onChange?: () => void,
  skipGate = false,
  onClose?: () => void,
): () => void {
  removeExisting(root);

  const mask = h('div', { class: 'modal-mask sc-pt-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '护眼游玩限时' });
  const modal = h('div', { class: 'modal sc-pt-modal' });
  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };
  const dismiss = () => {
    close();
    if (onChange) onChange();
    if (onClose) onClose();
  };

  const initialStatus = getPlaytimeStatus();
  let unlocked = skipGate || !initialStatus.enabled || !initialStatus.parentGateEnabled;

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

    const isCustomValue = st.dailyLimitMin > 0 && DAILY_LIMIT_OPTIONS.indexOf(st.dailyLimitMin) === -1;
    const makeStepBtn = (label: string, delta: number, disabled: boolean): HTMLElement => {
      const btn = h(
        'button',
        { class: 'btn btn-ghost sc-pt-step-btn', type: 'button', disabled },
        label,
      );
      onTap(btn, () => {
        if (disabled) return;
        ctx.audio.play('tap');
        const next = Math.max(0, Math.min(MAX_DAILY_LIMIT_MIN, st.dailyLimitMin + delta));
        setDailyLimit(next);
        if (onChange) onChange();
        renderSettings();
      });
      return btn;
    };
    const customRow = h(
      'div',
      { class: 'sc-pt-custom' },
      makeStepBtn('−5', -5, st.dailyLimitMin <= 0),
      makeStepBtn('−1', -1, st.dailyLimitMin <= 0),
      h(
        'div',
        { class: 'sc-pt-custom-val cn-strong' + (isCustomValue ? ' is-custom' : '') },
        st.dailyLimitMin === 0 ? '不限时' : st.dailyLimitMin + ' 分钟',
      ),
      makeStepBtn('+1', 1, st.dailyLimitMin >= MAX_DAILY_LIMIT_MIN),
      makeStepBtn('+5', 5, st.dailyLimitMin >= MAX_DAILY_LIMIT_MIN),
    );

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

    const gateToggle = h(
      'button',
      {
        class: 'btn btn-ghost sc-pt-pref-toggle' + (st.parentGateEnabled ? ' on' : ''),
        type: 'button',
        'aria-pressed': String(st.parentGateEnabled),
      },
      st.parentGateEnabled ? '家长口算验证：开' : '家长口算验证：关',
    );
    onTap(gateToggle, () => {
      ctx.audio.play('tap');
      setParentGateEnabled(!st.parentGateEnabled);
      if (onChange) onChange();
      renderSettings();
    });

    const warnRow = h('div', { class: 'sc-pt-warn-chips' });
    for (let i = 0; i < WARN_BEFORE_OPTIONS.length; i++) {
      (function (min) {
        const on = st.warnBeforeMin === min;
        const btn = h(
          'button',
          {
            class: 'btn btn-ghost sc-pt-warn-btn' + (on ? ' on' : ''),
            type: 'button',
            'aria-pressed': String(on),
          },
          min === 0 ? '关闭' : min + ' 分',
        );
        onTap(btn, () => {
          ctx.audio.play('tap');
          setWarnBeforeMin(min);
          if (onChange) onChange();
          renderSettings();
        });
        warnRow.appendChild(btn);
      })(WARN_BEFORE_OPTIONS[i]);
    }
    const prefsRow = h(
      'div',
      { class: 'sc-pt-prefs' },
      gateToggle,
      h('div', { class: 'sc-pt-warn-box' }, h('span', { class: 'sc-pt-warn-label dim' }, '结算提醒'), warnRow),
    );

    const doneBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '完成');
    onTap(doneBtn, () => {
      ctx.audio.play('tap');
      dismiss();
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
    modal.appendChild(h('div', { class: 'sc-pt-label cn-strong' }, '每日对战上限（自定义 1～180 分钟）'));
    modal.appendChild(grid);
    modal.appendChild(customRow);
    if (st.enabled) {
      modal.appendChild(h('div', { class: 'sc-pt-label cn-strong' }, '今日快捷调整'));
      modal.appendChild(quickRow);
    }
    modal.appendChild(prefsRow);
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
        dismiss,
      ),
    );
  };

  if (unlocked) renderSettings();
  else {
    track({ e: 'lock', kind: 'parent-gate', act: 'show' });
    renderGate();
  }

  mask.appendChild(modal);
  onTap(mask, (e) => {
    if (e.target === mask) dismiss();
  });
  root.appendChild(mask);
  return close;
}

export interface RestLockOptions {
  /** 家长解锁或延长时长后的回调 */
  onUnlocked?: () => void;
  /** 弹窗内调整时长或关闭后同步底栏/提示的回调 */
  onStatusChange?: () => void;
  /** 点击「好的，去休息」时的可选回调（不传则仅关闭弹窗） */
  onRest?: () => void;
  restLabel?: string;
}

/** 护眼休息时间到提醒弹窗（不强行打断对战，开新局前拦截） */
export function openRestLockModal(root: HTMLElement, ctx: AppContext, options: RestLockOptions = {}): () => void {
  removeExisting(root);
  track({ e: 'lock', kind: 'playtime', act: 'hit' });
  recordDailyLockHit();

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
      track({ e: 'lock', kind: 'playtime', act: 'rest' });
      close();
      if (options.onStatusChange) options.onStatusChange();
      if (options.onRest) options.onRest();
    });
    onTap(parentBtn, () => {
      ctx.audio.play('tap');
      track({ e: 'lock', kind: 'playtime', act: 'parent' });
      if (getPlaytimeStatus().parentGateEnabled) {
        renderParentCheck();
      } else {
        renderParentActions();
      }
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
      if (options.onStatusChange) options.onStatusChange();
      if (options.onUnlocked) options.onUnlocked();
    };
    onTap(add10, () => {
      ctx.audio.play('tap');
      track({ e: 'lock', kind: 'playtime', act: 'extend10' });
      extendPlaytimeToday(10);
      finishUnlock();
    });
    onTap(add15, () => {
      ctx.audio.play('tap');
      track({ e: 'lock', kind: 'playtime', act: 'extend15' });
      extendPlaytimeToday(15);
      finishUnlock();
    });
    onTap(freeToday, () => {
      ctx.audio.play('tap');
      track({ e: 'lock', kind: 'playtime', act: 'unlock' });
      unlockPlaytimeToday();
      finishUnlock();
    });
    onTap(moreBtn, () => {
      ctx.audio.play('tap');
      track({ e: 'lock', kind: 'playtime', act: 'settings' });
      openPlaytimeModal(
        root,
        ctx,
        options.onStatusChange,
        true,
        () => {
          if (options.onStatusChange) options.onStatusChange();
          if (!getPlaytimeStatus().locked && options.onUnlocked) options.onUnlocked();
        },
      );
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
