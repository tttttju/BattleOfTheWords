import type { AppContext } from '../../app';
import {
  SNAPSHOT_KEEP_DAYS,
  SNAPSHOT_KEEP_WEEKS,
  autoSnapshotEnabled,
  formatSnapshotSize,
  isSnapshotPersistent,
  listSnapshotMetas,
  maybeAutoSnapshot,
  removeSnapshot,
  restoreSnapshot,
  saveSnapshot,
  setAutoSnapshotEnabled,
  type SnapshotMeta,
} from '../../core/platform/snapshots';
import { formatDateTime } from './backup-modals';
import { h, onTap } from '../common/dom';

/** 自动存档与恢复：列出滚动快照，可立即存一份、恢复或删除。 */
export function openSnapshotsModal(root: HTMLElement, ctx: AppContext, onChange?: () => void): () => void {
  const mask = h('div', { class: 'modal-mask sc-parent-mask', role: 'dialog', 'aria-modal': 'true' });
  const status = h('div', { class: 'sc-parent-modal-msg dim' }, '正在读取本机自动备份…');
  const list = h('div', { class: 'sc-snap-list' });
  const confirmBox = h('div', { class: 'sc-parent-confirm', hidden: 'true' });
  const note = h('div', { class: 'sc-snap-note dim' });
  const toggleBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '');
  const saveBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '立即存一份');
  const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '关闭');

  let metas: SnapshotMeta[] = [];
  let pendingId = '';
  let deleteId = '';
  let deleteTimer = 0;
  let alive = true;

  const alive_ = () => alive && Boolean(mask.parentNode);

  const renderToggle = () => {
    toggleBtn.textContent = autoSnapshotEnabled() ? '自动备份：开' : '自动备份：关';
  };

  const renderNote = () => {
    note.textContent = isSnapshotPersistent()
      ? `自动备份会保留最近 ${SNAPSHOT_KEEP_DAYS} 天每天一份，更早的每周留一份，其余自动清理。`
      : '当前浏览器不能长期保存自动备份，关闭页面后就会清空，建议改用「导出进度备份」。';
  };

  const renderList = () => {
    list.innerHTML = '';
    confirmBox.hidden = true;
    confirmBox.innerHTML = '';
    if (!metas.length) {
      list.appendChild(h('div', { class: 'sc-snap-empty' }, '还没有自动备份。玩一局，或点「立即存一份」。'));
      return;
    }
    for (let i = 0; i < metas.length; i++) {
      const item = metas[i];
      const label = h('strong', { class: 'sc-snap-when' }, formatDateTime(item.at));
      const tag = h('span', { class: 'sc-snap-tag' + (item.auto ? '' : ' is-manual') }, item.auto ? '自动' : '手动');
      const size = h('span', { class: 'sc-snap-size dim' }, formatSnapshotSize(item.bytes));
      const restoreBtn = h('button', { class: 'btn btn-ghost sc-snap-btn', type: 'button' }, '恢复');
      const deleteBtn = h('button', { class: 'btn btn-ghost sc-snap-btn', type: 'button' }, '删除');

      const askRestore = () => {
        ctx.audio.play('tap');
        pendingId = item.id;
        confirmBox.innerHTML = '';
        const msg = h('div', { class: 'sc-parent-modal-msg' }, `用 ${formatDateTime(item.at)} 的备份替换当前进度？之后的新进度会被覆盖。`);
        const ok = h('button', { class: 'btn btn-primary', type: 'button' }, '确认恢复并重启页面');
        const cancel = h('button', { class: 'btn btn-ghost', type: 'button' }, '取消');
        onTap(cancel, () => {
          ctx.audio.play('tap');
          pendingId = '';
          confirmBox.hidden = true;
          confirmBox.innerHTML = '';
        });
        onTap(ok, () => {
          if (!pendingId || !alive_()) return;
          ctx.audio.play('tap');
          const id = pendingId;
          pendingId = '';
          status.textContent = '正在恢复…';
          void restoreSnapshot(id).then(function (res) {
            if (!alive_()) return;
            if (!res) {
              status.textContent = '这份备份已经不在了，请重新打开页面后再试。';
              return;
            }
            if (res.failed.length) {
              status.textContent = `有 ${res.failed.length} 项记录恢复失败（可能空间不足），请清理空间后重试。`;
              return;
            }
            status.textContent = '进度已恢复，正在重新打开页面……';
            window.setTimeout(function () {
              window.location.reload();
            }, 600);
          });
        });
        confirmBox.appendChild(msg);
        confirmBox.appendChild(h('div', { class: 'sc-parent-modal-actions' }, ok, cancel));
        confirmBox.hidden = false;
      };

      const askDelete = () => {
        ctx.audio.play('tap');
        if (deleteId === item.id) {
          window.clearTimeout(deleteTimer);
          deleteId = '';
          void removeSnapshot(item.id).then(function () {
            if (!alive_()) return;
            status.textContent = '已删除这份备份。';
            return refresh();
          });
          return;
        }
        deleteId = item.id;
        deleteBtn.textContent = '再点删除';
        window.clearTimeout(deleteTimer);
        deleteTimer = window.setTimeout(function () {
          deleteId = '';
          deleteBtn.textContent = '删除';
        }, 4000);
      };

      onTap(restoreBtn, askRestore);
      onTap(deleteBtn, askDelete);

      list.appendChild(
        h(
          'div',
          { class: 'sc-snap-row' + (item.id === pendingId ? ' is-picked' : '') },
          h('div', { class: 'sc-snap-main' }, label, h('span', { class: 'sc-snap-sub' }, tag, size)),
          h('div', { class: 'sc-snap-actions' }, restoreBtn, deleteBtn),
        ),
      );
    }
  };

  const refresh = async (attempt = 0) => {
    metas = await listSnapshotMetas();
    if (!alive_()) return;
    renderList();
    renderNote();
    const total = metas.reduce(function (n, m) { return n + m.bytes; }, 0);
    status.textContent = metas.length
      ? `本机共有 ${metas.length} 份备份，共约 ${formatSnapshotSize(total)}。自动备份${
          autoSnapshotEnabled() ? '已开启' : '已关闭'
        }，每 5 分钟最多存一份，内容没变不重复存。`
      : '还没有自动备份。';
    // 刚进家长中心时的自动存档可能还没落盘，空列表再等一小会儿。
    if (!metas.length && attempt < 2) {
      window.setTimeout(function () {
        if (alive_()) void refresh(attempt + 1);
      }, 500);
    }
  };

  onTap(toggleBtn, () => {
    ctx.audio.play('tap');
    const next = !autoSnapshotEnabled();
    setAutoSnapshotEnabled(next);
    renderToggle();
    status.textContent = next ? '已开启自动备份，玩完一局会自动存一份。' : '已关闭自动备份，仍可手动导出进度备份。';
    if (onChange) onChange();
  });

  onTap(saveBtn, () => {
    ctx.audio.play('tap');
    saveBtn.disabled = true;
    status.textContent = '正在保存…';
    void saveSnapshot({ auto: false, force: true }).then(function (res) {
      if (!alive_()) return;
      saveBtn.disabled = false;
      if (res.status === 'saved') {
        status.textContent = `已存一份备份（${formatSnapshotSize(res.bytes)}）。`;
        if (onChange) onChange();
        return refresh();
      }
      status.textContent = '保存失败：设备存储可能已满，请改用「导出进度备份」。';
    });
  });

  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  });

  const modal = h(
    'div',
    { class: 'modal sc-parent-modal sc-snap-modal' },
    h('h2', { class: 'cn-strong' }, '本机自动备份'),
    status,
    h('div', { class: 'sc-snap-tools' }, toggleBtn, saveBtn),
    list,
    confirmBox,
    note,
    h('div', { class: 'sc-parent-modal-actions' }, closeBtn),
  );
  mask.appendChild(modal);
  root.appendChild(mask);
  renderToggle();
  // 打开面板本身也补一次自动存档，确保看到的是当前进度。
  void maybeAutoSnapshot().then(function () {
    if (alive_()) return refresh();
  });

  return () => {
    alive = false;
    window.clearTimeout(deleteTimer);
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };
}