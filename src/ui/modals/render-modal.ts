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
      ? '当前：2D 精灵 · 对局使用现有姿势图'
      : kind === 'webgl'
        ? `当前：${RENDER_MODE_LABELS[current]} · 3D 舞台已就绪（已有 3D 模型的角色立体显示，其余继续用精灵）`
        : `当前：${RENDER_MODE_LABELS[current]} · 设备不支持 3D，对局使用 2D 精灵`;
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
    h('div', { class: 'sc-render-tip dim' }, '两种风格随时可切换，积分、解锁和存档都一样。低特效模式下仍保留 3D，只减少光效与绒毛。'),
  ));
  root.appendChild(mask);
  render();
  return close;
}