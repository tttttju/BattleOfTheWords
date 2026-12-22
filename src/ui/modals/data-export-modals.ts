import type { AppContext } from '../../app';
import { IS_LITE_BUILD } from '../../audio/word-clips';
import { exportAnalysisPackage, type AnalysisExportResult } from '../../core/analytics/export-package';
import { buildTeacherCsv } from '../../core/analytics/teacher-csv';
import { track } from '../../core/analytics/metrics';
import { h, onTap } from '../common/dom';
import { icon } from '../common/icons';
import { openTextExportModal, tryDownloadBytes, tryDownloadText } from './backup-modals';

function removeMask(root: HTMLElement): void {
  const old = root.querySelector('.sc-de-mask');
  if (old && old.parentNode) old.parentNode.removeChild(old);
}

function formatBytes(n: number): string {
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024 * 10) / 10 + ' KB';
  return Math.round(n / 1024 / 1024 * 10) / 10 + ' MB';
}

export function openAnalysisExportModal(root: HTMLElement, ctx: AppContext): () => void {
  removeMask(root);
  const DAY_OPTIONS = [
    { days: 7, label: '最近 7 天' },
    { days: 30, label: '最近 30 天' },
    { days: 90, label: '最近 90 天' },
    { days: 0, label: '全部' },
  ];
  let selectedDays = 30;
  let result: AnalysisExportResult | null = null;
  let requestId = 0;
  let hugeExport = false;

  const mask = h('div', { class: 'modal-mask sc-parent-mask sc-de-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '导出匿名分析包' });
  const status = h('div', { class: 'sc-parent-modal-msg dim' }, '正在整理数据…');
  const summary = h('div', { class: 'sc-parent-modal-msg dim' }, '');
  const dayRow = h('div', { class: 'sc-parent-modal-actions' });
  const chips: HTMLButtonElement[] = [];

  const dlFull = h('button', { class: 'btn btn-primary', type: 'button' }, icon('download', 32), '下载文件');
  const dlSlim = h('button', { class: 'btn btn-ghost', type: 'button' }, '下载精简版');
  const copyBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '全选复制');
  const closeBtn = h('button', { class: 'btn btn-ghost', type: 'button' }, '关闭');

  const remove = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };

  const sync = () => {
    for (let i = 0; i < chips.length; i++) {
      const on = DAY_OPTIONS[i].days === selectedDays;
      chips[i].classList.toggle('on', on);
      chips[i].setAttribute('aria-pressed', String(on));
    }
    const ready = Boolean(result);
    dlFull.disabled = !ready;
    dlSlim.disabled = !ready;
    copyBtn.disabled = !ready;
    if (!result) return;
    const r = result;
    hugeExport = r.bytes > 1_500_000;
    summary.textContent = `对局明细 ${r.matchCount} 局 · 指标事件 ${r.eventCount} 条 · 完整包 ${formatBytes(r.bytes)}（精简版 ${formatBytes(r.slimBytes)}，不含逐题明细）`;
    dlSlim.className = hugeExport ? 'btn btn-primary' : 'btn btn-ghost';
    dlFull.className = hugeExport ? 'btn btn-ghost' : 'btn btn-primary';
    dlSlim.textContent = hugeExport ? '下载精简版（推荐）' : '下载精简版';
    dlFull.textContent = hugeExport ? '下载完整版' : '下载文件';
    if (hugeExport) {
      status.textContent = '数据较大，已优先提供精简版（不含逐题明细）；需要逐题分析再点完整版。手机下载失败时可点「全选复制」。';
    }
  };

  const refresh = () => {
    const rid = ++requestId;
    result = null;
    status.textContent = '正在整理数据…';
    summary.textContent = '';
    sync();
    void exportAnalysisPackage({ days: selectedDays, includeAnswers: true, build: IS_LITE_BUILD ? 'lite' : 'full' }).then(
      res => {
        if (rid !== requestId) return;
        result = res;
        status.textContent = '匿名分析包不含任何玩家姓名，可放心交给开发做离线分析。';
        sync();
      },
      () => {
        if (rid !== requestId) return;
        status.textContent = '读取本机数据失败，请重试或检查浏览器存储权限。';
      },
    );
  };

  for (let i = 0; i < DAY_OPTIONS.length; i++) {
    const opt = DAY_OPTIONS[i];
    const chip = h('button', { class: 'btn btn-ghost sc-parent-btn', type: 'button', 'aria-pressed': 'false' }, opt.label) as HTMLButtonElement;
    onTap(chip, () => {
      ctx.audio.play('tap');
      selectedDays = opt.days;
      refresh();
    });
    chips.push(chip);
    dayRow.appendChild(chip);
  }

  onTap(dlFull, () => {
    if (!result) return;
    ctx.audio.play('tap');
    const r = result;
    const ok = tryDownloadText(r.filename, r.json, 'application/json;charset=utf-8');
    track({ e: 'backup', dir: 'export', kind: 'analysis' });
    if (!ok) {
      remove();
      openTextExportModal(root, ctx, '导出匿名分析包', '当前浏览器不支持直接下载，请点「全选复制」保存文本。', r.filename, r.json);
      return;
    }
    status.textContent = '已开始下载：' + r.filename + '（若手机未弹出，可点「全选复制」）';
  });
  onTap(dlSlim, () => {
    if (!result) return;
    ctx.audio.play('tap');
    const r = result;
    const ok = tryDownloadText(r.slimFilename, r.slimJson, 'application/json;charset=utf-8');
    track({ e: 'backup', dir: 'export', kind: 'analysis-slim' });
    if (!ok) {
      remove();
      openTextExportModal(root, ctx, '导出匿名分析包（精简版）', '当前浏览器不支持直接下载，请点「全选复制」保存文本。', r.slimFilename, r.slimJson);
      return;
    }
    status.textContent = '已开始下载：' + r.slimFilename;
  });
  onTap(copyBtn, () => {
    if (!result) return;
    ctx.audio.play('tap');
    const r = result;
    track({ e: 'backup', dir: 'export', kind: 'analysis' });
    remove();
    if (hugeExport) {
      openTextExportModal(root, ctx, '复制匿名分析包（精简版）', '数据较大，先给出精简版 ' + formatBytes(r.slimBytes) + '；完整包 ' + formatBytes(r.bytes) + '。', r.slimFilename, r.slimJson);
    } else {
      openTextExportModal(root, ctx, '复制匿名分析包', '可全选复制后粘贴保存；完整包 ' + formatBytes(r.bytes) + '。', r.filename, r.json);
    }
  });
  onTap(closeBtn, () => {
    ctx.audio.play('tap');
    remove();
  });

  const modal = h(
    'div',
    { class: 'modal sc-parent-modal' },
    h('h2', { class: 'cn-strong' }, '导出匿名分析包'),
    status,
    summary,
    h('div', { class: 'sc-parent-modal-msg dim' }, '选择导出范围：'),
    dayRow,
    h('div', { class: 'sc-parent-modal-actions' }, dlSlim, dlFull, copyBtn, closeBtn),
  );
  mask.appendChild(modal);
  root.appendChild(mask);
  sync();
  refresh();
  return remove;
}

export function openTeacherCsvModal(root: HTMLElement, ctx: AppContext): () => void {
  removeMask(root);
  const mask = h('div', { class: 'modal-mask sc-parent-mask sc-de-mask', role: 'dialog', 'aria-modal': 'true', 'aria-label': '导出教师成绩表' });
  const modal = h('div', { class: 'modal sc-parent-modal' });
  const remove = () => {
    if (mask.parentNode) mask.parentNode.removeChild(mask);
  };
  mask.appendChild(modal);
  root.appendChild(mask);

  const renderConfirm = () => {
    modal.innerHTML = '';
    const cancel = h('button', { class: 'btn btn-ghost', type: 'button' }, '取消');
    const go = h('button', { class: 'btn btn-primary', type: 'button' }, '我已确认，生成成绩表');
    onTap(cancel, () => { ctx.audio.play('tap'); remove(); });
    onTap(go, () => { ctx.audio.play('tap'); renderLoading(); });
    modal.appendChild(h('h2', { class: 'cn-strong' }, '导出教师成绩表'));
    modal.appendChild(
      h('div', { class: 'sc-parent-modal-msg' },
        '成绩表包含玩家真实姓名、正确率与错题统计，请确认仅用于课堂教学分析，导出后妥善保管。'),
    );
    modal.appendChild(h('div', { class: 'sc-parent-modal-actions' }, go, cancel));
  };

  const renderLoading = () => {
    modal.innerHTML = '';
    modal.appendChild(h('h2', { class: 'cn-strong' }, '导出教师成绩表'));
    modal.appendChild(h('div', { class: 'sc-parent-modal-msg dim' }, '正在汇总对局明细与掌握度…'));
    void buildTeacherCsv(Date.now(), 0).then(
      res => renderReady(res.csv, res.filename, res.rows, res.names, res.zipFilename, res.zipBytes),
      () => renderError(),
    );
  };

  const renderError = () => {
    modal.innerHTML = '';
    const back = h('button', { class: 'btn btn-ghost', type: 'button' }, '返回');
    onTap(back, () => { ctx.audio.play('tap'); renderConfirm(); });
    modal.appendChild(h('h2', { class: 'cn-strong' }, '导出教师成绩表'));
    modal.appendChild(h('div', { class: 'sc-parent-modal-msg dim' }, '生成成绩表失败，请重试。'));
    modal.appendChild(h('div', { class: 'sc-parent-modal-actions' }, back));
  };

  const renderReady = (csv: string, filename: string, rows: number, names: string[], zipFilename: string, zipBytes: Uint8Array) => {
    modal.innerHTML = '';
    const status = h('div', { class: 'sc-parent-modal-msg dim' }, `共 ${rows} 行数据，涉及 ${names.length} 位玩家。文件含真实姓名，请妥善保管。`);
    const dl = h('button', { class: 'btn btn-primary', type: 'button' }, icon('download', 32), '下载 CSV');
    const dlZip = h('button', { class: 'btn btn-ghost', type: 'button' }, '下载 ZIP（多表合一）');
    const copy = h('button', { class: 'btn btn-ghost', type: 'button' }, '全选复制');
    const back = h('button', { class: 'btn btn-ghost', type: 'button' }, '返回');
    onTap(dl, () => {
      ctx.audio.play('tap');
      const ok = tryDownloadText(filename, csv, 'text/csv;charset=utf-8');
      track({ e: 'backup', dir: 'export', kind: 'teacher-csv' });
      if (!ok) {
        remove();
        openTextExportModal(root, ctx, '教师成绩表', '当前浏览器不支持直接下载，请点「全选复制」保存文本。', filename, csv, 'text/csv;charset=utf-8');
        return;
      }
      status.textContent = '已开始下载：' + filename + '（若手机未弹出，可点「全选复制」）';
    });
    onTap(dlZip, () => {
      ctx.audio.play('tap');
      const ok = tryDownloadBytes(zipFilename, zipBytes, 'application/zip');
      track({ e: 'backup', dir: 'export', kind: 'teacher-csv' });
      status.textContent = ok
        ? '已开始下载：' + zipFilename + '（含汇总表与各题包分表）'
        : '当前浏览器不支持下载 ZIP，请改点「下载 CSV」。';
    });
    onTap(copy, () => {
      ctx.audio.play('tap');
      track({ e: 'backup', dir: 'export', kind: 'teacher-csv' });
      remove();
      openTextExportModal(root, ctx, '教师成绩表', '可全选复制后粘贴保存为 CSV 文件。', filename, csv, 'text/csv;charset=utf-8');
    });
    onTap(back, () => { ctx.audio.play('tap'); renderConfirm(); });
    modal.appendChild(h('h2', { class: 'cn-strong' }, '教师成绩表已生成'));
    modal.appendChild(status);
    modal.appendChild(h('div', { class: 'sc-parent-modal-actions' }, dl, dlZip, copy, back));
  };

  renderConfirm();
  return remove;
}
