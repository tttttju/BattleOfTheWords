import type { AppContext } from '../../app';
import {
  applyBackup,
  backupFileName,
  buildBackup,
  validateBackup,
  type BackupFile,
} from '../../core/platform/backup';
import { h, onTap } from '../common/dom';
import { icon } from '../common/icons';

export function tryDownloadText(filename: string, content: string, mime = 'application/json;charset=utf-8'): boolean {
  try {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function tryDownloadBytes(filename: string, bytes: Uint8Array, mime: string): boolean {
  try {
    const blob = new Blob([bytes as any], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

export function openTextExportModal(
  root: HTMLElement,
  ctx: AppContext,
  title: string,
  summaryLine: string,
  filename: string,
  jsonText: string,
  mime = 'application/json;charset=utf-8',
): () => void {
  const mask = h('div', { class: 'modal-mask sc-parent-mask', role: 'dialog', 'aria-modal': 'true' });
  const ta = h('textarea', { class: 'sc-parent-textarea', readonly: 'true' }, jsonText) as HTMLTextAreaElement;
  const dlBtn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('download', 32), '下载文件');
  const copyBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '全选复制');
  const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '关闭');
  const status = h('div', { class: 'sc-parent-modal-msg dim' }, summaryLine);

  onTap(dlBtn, () => {
    ctx.audio.play('tap');
    const ok = tryDownloadText(filename, jsonText, mime);
    status.textContent = ok
      ? '已开始下载：' + filename + '（若手机未弹出，可点「全选复制」）'
      : '当前浏览器不支持直接下载，请点「全选复制」保存文本';
  });
  onTap(copyBtn, () => {
    ctx.audio.play('tap');
    ta.focus();
    ta.select();
    try {
      const ok = document.execCommand && document.execCommand('copy');
      if (ok) {
        status.textContent = '已复制到剪贴板，可粘贴到备忘录或发给自己';
        return;
      }
    } catch {
      // fallback below
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(jsonText).then(
        () => { status.textContent = '已复制到剪贴板'; },
        () => { status.textContent = '已全选，请长按复制（电脑按 Ctrl+C / ⌘+C）'; },
      );
    } else {
      status.textContent = '已全选，请长按复制（电脑按 Ctrl+C / ⌘+C）';
    }
  });
  const remove = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };
  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    remove();
  });

  const modal = h(
    'div',
    { class: 'modal sc-parent-modal' },
    h('h2', { class: 'cn-strong' }, title),
    status,
    ta,
    h('div', { class: 'sc-parent-modal-actions' }, dlBtn, copyBtn, closeBtn),
  );
  mask.appendChild(modal);
  root.appendChild(mask);
  return remove;
}

export function openBackupExportModal(root: HTMLElement, ctx: AppContext, onSaved?: () => void): () => void {
  const now = Date.now();
  const file = buildBackup(now);
  const json = JSON.stringify(file, null, 2);
  const filename = backupFileName(now);
  const count = Object.keys(file.keys).length;
  const downloaded = tryDownloadText(filename, json);
  if (onSaved) onSaved();
  return openTextExportModal(
    root,
    ctx,
    '导出进度备份',
    downloaded
      ? `已生成进度备份（包含 ${count} 类记录）并开始下载。若未自动保存，可点下方「全选复制」存到备忘录。`
      : `已生成进度备份（包含 ${count} 类记录）。请点「全选复制」存到备忘录。`,
    filename,
    json,
  );
}

export function openBackupImportModal(root: HTMLElement, ctx: AppContext, onSaved?: () => void): () => void {
  const mask = h('div', { class: 'modal-mask sc-parent-mask', role: 'dialog', 'aria-modal': 'true' });
  const ta = h('textarea', {
    class: 'sc-parent-textarea',
    placeholder: '可点上方「选择备份文件」，或把之前复制的备份文本粘贴到这里……',
  }) as HTMLTextAreaElement;
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: 'true' }) as HTMLInputElement;
  const pickBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '选择备份文件');
  const saveFirstBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '先备份当前进度');
  const checkBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '检查并恢复');
  const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '取消');
  const status = h('div', { class: 'sc-parent-modal-msg dim' }, '恢复后会替换这台设备上的学习进度、词表和收藏。');
  const confirmBox = h('div', { class: 'sc-parent-confirm', hidden: 'true' });

  let pendingFile: BackupFile | null = null;
  const remove = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  onTap(pickBtn, () => {
    ctx.audio.play('tap');
    fileInput.value = '';
    fileInput.click();
  });
  fileInput.addEventListener('change', () => {
    const f = fileInput.files && fileInput.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      ta.value = typeof reader.result === 'string' ? reader.result : '';
      status.textContent = '已读取文件：' + f.name + '，请点「检查并恢复」';
      confirmBox.hidden = true;
      pendingFile = null;
    };
    reader.onerror = () => {
      status.textContent = '读取文件失败，请重试或直接粘贴文本';
    };
    reader.readAsText(f, 'utf-8');
  });
  onTap(saveFirstBtn, () => {
    ctx.audio.play('tap');
    const now = Date.now();
    const cur = buildBackup(now);
    const ok = tryDownloadText(backupFileName(now), JSON.stringify(cur, null, 2));
    if (onSaved) onSaved();
    status.textContent = ok ? '已先保存当前进度到下载目录' : '当前浏览器不支持直接下载，请先点「导出进度备份」复制保存';
  });
  onTap(checkBtn, () => {
    ctx.audio.play('tap');
    const res = validateBackup(ta.value);
    if (!res.ok) {
      status.textContent = '检查未通过：' + res.reason;
      confirmBox.hidden = true;
      pendingFile = null;
      return;
    }
    pendingFile = res.file;
    const when = formatDateTime(res.file.exportedAt);
    status.textContent = `检查通过（备份于 ${when}），确认用它替换当前设备的进度吗？`;
    confirmBox.innerHTML = '';
    const applyBtn = h('button', { class: 'btn btn-primary', type: 'button' }, '确认替换并重启页面');
    onTap(applyBtn, () => {
      if (!pendingFile) return;
      ctx.audio.play('tap');
      const applied = applyBackup(pendingFile);
      if (applied.failed.length) {
        status.textContent = `有 ${applied.failed.length} 项记录保存失败（可能设备存储空间不足），请清理空间后重试`;
        return;
      }
      status.textContent = '进度已恢复，正在重新打开页面……';
      window.setTimeout(() => window.location.reload(), 600);
    });
    confirmBox.appendChild(applyBtn);
    confirmBox.hidden = false;
  });
  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    remove();
  });

  const modal = h(
    'div',
    { class: 'modal sc-parent-modal' },
    h('h2', { class: 'cn-strong' }, '恢复备份文件'),
    status,
    h('div', { class: 'sc-parent-modal-actions' }, pickBtn, saveFirstBtn),
    fileInput,
    ta,
    confirmBox,
    h('div', { class: 'sc-parent-modal-actions' }, checkBtn, closeBtn),
  );
  mask.appendChild(modal);
  root.appendChild(mask);
  return remove;
}
