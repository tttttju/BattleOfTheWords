import {
  CHOICE_DIFFICULTY_LABELS,
  SUBJECT_LABELS,
  type AiDifficulty,
  type Subject,
} from '../../core/types';
import {
  answerPlacement,
  buildDefaultPlacementPool,
  clampGrade,
  createPlacement,
  type PlacementPoolByGrade,
  type PlacementResult,
  type PlacementState,
} from '../../core/learning/placement';
import { canSpeak, speakEnglish, stopSpeaking } from '../../audio/speech';
import { h, onTap } from '../common/dom';
import { icon } from '../common/icons';

export interface PlacementModalOptions {
  subject: Subject;
  initialGrade?: number;
  onApply: (res: PlacementResult) => void;
  /** 可选挂载容器；缺省时优先挂载到 #stage，回退至 document.body。 */
  root?: HTMLElement;
  /** 是否静音（静音时不自动或点击朗读英文）。 */
  muted?: boolean;
  /** 可选随机种子，便于测试或复现。 */
  seed?: number;
  /** 关闭弹窗时的可选回调。 */
  onClose?: () => void;
}

const AI_LABELS: Record<AiDifficulty, string> = {
  easy: '入门陪练',
  normal: '标准陪练',
  hard: '挑战陪练',
};

const GRADE_LABELS: Record<number, string> = {
  1: '一年级',
  2: '二年级',
  3: '三年级',
  4: '四年级',
  5: '五年级',
  6: '六年级',
};

/**
 * 打开「30 秒 5 题快速摸底定级」弹窗。
 * 兼容触控大屏（按钮 ≥90×90px、字号 ≥36px）与键盘 `1-4` / `Esc`。
 */
export function openPlacementModal(opts: PlacementModalOptions): void {
  const host = opts.root || document.getElementById('stage') || document.body;
  if (!host) return;

  const existing = host.querySelector('.pl-mask');
  if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

  const mask = h('div', {
    class: 'modal-mask pl-mask',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': `${SUBJECT_LABELS[opts.subject]}快速摸底定级`,
  });
  const modal = h('div', { class: 'modal pl-modal' });

  let seed = opts.seed !== undefined ? opts.seed : (Date.now() & 0x7fffffff) || 202701;
  let pool: PlacementPoolByGrade = buildDefaultPlacementPool(opts.subject, seed);
  let state: PlacementState = createPlacement({
    subject: opts.subject,
    initialGrade: opts.initialGrade,
    seed,
    pool,
  });
  let locked = false;
  let advanceTimer = 0;
  let alive = true;
  let optionBtns: HTMLButtonElement[] = [];

  const clearAdvanceTimer = () => {
    if (advanceTimer) {
      window.clearTimeout(advanceTimer);
      advanceTimer = 0;
    }
  };

  const close = () => {
    if (!alive) return;
    alive = false;
    clearAdvanceTimer();
    stopSpeaking();
    window.removeEventListener('keydown', onKeyDown);
    if (mask.parentNode) mask.parentNode.removeChild(mask);
    if (opts.onClose) opts.onClose();
  };

  const restart = () => {
    clearAdvanceTimer();
    stopSpeaking();
    locked = false;
    seed = (seed + 7919) >>> 0;
    pool = buildDefaultPlacementPool(opts.subject, seed);
    state = createPlacement({
      subject: opts.subject,
      initialGrade: opts.initialGrade,
      seed,
      pool,
    });
    render();
  };

  const pickOption = (index: number) => {
    if (!alive || locked || state.finished || !state.currentQuestion) return;
    if (index < 0 || index >= state.currentQuestion.options.length) return;
    locked = true;

    const q = state.currentQuestion;
    const isRight = index === q.answerIndex;

    for (let i = 0; i < optionBtns.length; i++) {
      const btn = optionBtns[i];
      btn.disabled = true;
      if (i === q.answerIndex) btn.className = 'btn pl-opt is-right';
      else if (i === index && !isRight) btn.className = 'btn pl-opt is-wrong';
    }

    const fb = modal.querySelector('.pl-feedback');
    if (fb) {
      fb.className = isRight ? 'pl-feedback is-right' : 'pl-feedback is-wrong';
      fb.textContent = isRight
        ? '答对了！难度小步提升'
        : q.explanation
          ? `正确答案：${q.answer} · ${q.explanation}`
          : `正确答案：${q.answer}`;
    }

    const nextState = answerPlacement(state, index, pool);
    const delayMs = isRight ? 420 : 880;
    clearAdvanceTimer();
    advanceTimer = window.setTimeout(() => {
      advanceTimer = 0;
      if (!alive) return;
      state = nextState;
      locked = false;
      render();
    }, delayMs);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (!alive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    if (state.finished) return;
    if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
      e.preventDefault();
      pickOption(Number(e.key) - 1);
    }
  };

  const renderDots = (): HTMLElement => {
    const row = h('div', { class: 'pl-dots', 'aria-label': `进度 ${state.step} / ${state.total}` });
    for (let i = 0; i < state.total; i++) {
      let cls = 'pl-dot';
      if (i < state.history.length) {
        cls += state.history[i].correct ? ' is-right' : ' is-wrong';
      } else if (!state.finished && i === state.step) {
        cls += ' is-now';
      }
      row.appendChild(h('span', { class: cls }, String(i + 1)));
    }
    return row;
  };

  const renderHeader = (): HTMLElement => {
    const subjectLabel = SUBJECT_LABELS[opts.subject];
    const probeGrade = GRADE_LABELS[clampGrade(state.level)] || '三年级';
    const titleBox = h(
      'div',
      { class: 'pl-head-left' },
      h('h2', { class: 'cn-strong pl-title' }, `${subjectLabel} · 5 题快速摸底`),
      h(
        'div',
        { class: 'pl-sub dim' },
        state.finished
          ? '已完成 5 题评估，以下为专属开局建议'
          : `第 ${state.step + 1} / ${state.total} 题 · 当前探级：${probeGrade}`,
      ),
    );

    const closeBtn = h(
      'button',
      { class: 'btn btn-ghost pl-close-btn', type: 'button', 'aria-label': '关闭摸底弹窗' },
      icon('cross', 32),
      '关闭',
    );
    onTap(closeBtn, close);

    return h('div', { class: 'pl-head' }, titleBox, closeBtn);
  };

  const renderQuestionView = () => {
    const q = state.currentQuestion;
    if (!q) return;
    optionBtns = [];

    const promptRow = h('div', { class: 'pl-prompt-box' });
    const promptText = h('div', { class: 'pl-prompt cn-strong' }, q.prompt);
    promptRow.appendChild(promptText);

    if (q.audioText && canSpeak(q.audioText)) {
      const speakBtn = h(
        'button',
        { class: 'btn btn-ghost pl-speak-btn', type: 'button', 'aria-label': `朗读 ${q.audioText}` },
        icon('speaker', 36),
        '朗读',
      );
      onTap(speakBtn, () => {
        speakEnglish(q.audioText || '', Boolean(opts.muted));
      });
      promptRow.appendChild(speakBtn);
    }

    const optsGrid = h('div', { class: 'pl-opts' });
    for (let i = 0; i < q.options.length; i++) {
      const idx = i;
      const optBtn = h(
        'button',
        { class: 'btn pl-opt', type: 'button', dataset: { index: String(idx) } },
        h('span', { class: 'pl-opt-key display' }, String(idx + 1)),
        h('span', { class: 'pl-opt-text' }, q.options[idx]),
      );
      onTap(optBtn, () => pickOption(idx));
      optionBtns.push(optBtn);
      optsGrid.appendChild(optBtn);
    }

    const feedback = h(
      'div',
      { class: 'pl-feedback dim', role: 'status', 'aria-live': 'polite' },
      '点击选项或按键盘 1～4 键作答（按 Esc 关闭）',
    );

    modal.appendChild(renderHeader());
    modal.appendChild(renderDots());
    modal.appendChild(promptRow);
    modal.appendChild(optsGrid);
    modal.appendChild(feedback);
  };

  const renderResultView = () => {
    const res = state.result;
    if (!res) return;
    optionBtns = [];

    const scoreBanner = h(
      'div',
      { class: 'pl-score-banner' },
      h('span', { class: 'pl-score-badge cn-strong' }, `${res.total} 题答对 ${res.correctCount} 题`),
      h('span', { class: 'pl-score-grade cn-strong' }, `推荐起点：${GRADE_LABELS[res.recommendedGrade]}`),
    );

    const card = (label: string, val: string) =>
      h(
        'div',
        { class: 'pl-res-card' },
        h('div', { class: 'pl-res-label dim' }, label),
        h('div', { class: 'pl-res-val cn-strong' }, val),
      );

    const grid = h(
      'div',
      { class: 'pl-res-grid' },
      card('推荐年级', GRADE_LABELS[res.recommendedGrade]),
      card('推荐题包', res.recommendedPackName),
      card('推荐难度', CHOICE_DIFFICULTY_LABELS[res.recommendedDifficulty]),
      card('推荐陪练', AI_LABELS[res.recommendedAi]),
    );

    const summary = h('p', { class: 'pl-summary' }, res.summary);

    const applyBtn = h(
      'button',
      { class: 'btn btn-primary pl-act-btn', type: 'button' },
      icon('check', 34),
      '一键应用',
    );
    onTap(applyBtn, () => {
      close();
      opts.onApply(res);
    });

    const retryBtn = h(
      'button',
      { class: 'btn btn-ghost pl-act-btn', type: 'button' },
      icon('replay', 34),
      '再测一次',
    );
    onTap(retryBtn, restart);

    const cancelBtn = h(
      'button',
      { class: 'btn btn-ghost pl-act-btn', type: 'button' },
      '暂不修改',
    );
    onTap(cancelBtn, close);

    modal.appendChild(renderHeader());
    modal.appendChild(renderDots());
    modal.appendChild(scoreBanner);
    modal.appendChild(grid);
    modal.appendChild(summary);
    modal.appendChild(h('div', { class: 'pl-foot' }, applyBtn, retryBtn, cancelBtn));
  };

  const render = () => {
    modal.innerHTML = '';
    if (state.finished) {
      renderResultView();
    } else {
      renderQuestionView();
    }
  };

  render();
  mask.appendChild(modal);
  host.appendChild(mask);
  window.addEventListener('keydown', onKeyDown);
}
