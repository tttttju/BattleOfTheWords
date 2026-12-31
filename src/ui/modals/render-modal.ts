import type { AppContext } from '../../app';
import { RENDER_MODES, RENDER_MODE_HINTS, RENDER_MODE_LABELS, renderModeOf } from '../../core/platform/render-mode';
import { resolveStageKind, WEBGL_STAGE_READY, webgl2Available } from '../battle/stage';
import { h, onTap } from '../common/dom';

/** 家长中心「画面风格」弹窗：自动 / 3D 立体 / 2D 精灵三选一，改动即时保存。 */
export function openRenderModal(root: HTMLElement, ctx: AppContext): () => void {
  const old = root.querySelector('.sc-render-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);

  const statusLine = h('div', { class: 'sc-render-status' }, '');
  const optionRow = h('div', { class: 'sc-render-row' });
  const closeBtn = h('button', { class: 'btn btn-primary btn-sm', type: 'button' }, '完成');
  const mask = h('div', { class: 'modal-mask sc-render-mask', role: 'dialog', 'aria-label': '画面风格' });

  const close = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const render = () => {
    const current = renderModeOf(ctx.settings.renderMode);
    const kind = resolveStageKind(current, { webgl2: webgl2Available(), webglStage: WEBGL_STAGE_READY });
    optionRow.innerHTML = '';
    for (let i = 0; i < RENDER_MODES.length; i++) {
      (function (mode) {
        const opt = h(
          'button',
          { class: 'sc-render-opt' + (current === mode ? ' on' : ''), type: 'button' },
          h('strong', null, RENDER_MODE_LABELS[mode]),
          h('span', null, RENDER_MODE_HINTS[mode]),
        );
        onTap(opt, () => {
          ctx.audio.play('tap');
          ctx.updateSettings({ renderMode: mode });
          render();
        });
        optionRow.appendChild(opt);
      })(RENDER_MODES[i]);
    }
    statusLine.textContent = current === '2d'
      ? '当前：平面画风（2D） · 画面轻快省电'
      : kind === 'webgl'
        ? `当前：${RENDER_MODE_LABELS[current]} · 已启用立体舞台（暂未做立体造型的英雄仍以平面画风出场）`
        : `当前：${RENDER_MODE_LABELS[current]} · 本设备暂不支持立体画风，已自动使用平面画风`;
  };

  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    close();
  });

  mask.appendChild(h(
    'div',
    { class: 'panel sc-render-modal' },
    h('div', { class: 'sc-render-head' },
      h('div', { class: 'sc-render-title cn-strong' }, '画面风格'),
      closeBtn),
    optionRow,
    statusLine,
    h('div', { class: 'sc-render-tip dim' }, '随时可以切换画风，积分、解锁和进度完全不受影响。开启省电流畅模式后，仍可保留立体画风，只会减少多余光效。'),
  ));
  root.appendChild(mask);
  render();
  return close;
}