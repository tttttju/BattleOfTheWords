import { classroom } from '../../core/progression/guardians';
import { parentFooterText } from '../../core/platform/brand';
import { FEAT_3D, FEAT_TEACHER } from '../../core/platform/features';
import type { MountFn } from '../../app';
import { IS_LITE_BUILD } from '../../audio/word-clips';
import { checkPersisted, lastBackupAt, requestPersist, type PersistState } from '../../core/platform/backup';
import { readKey, writeKey } from '../../core/platform/kv';
import { autoSnapshotEnabled, formatSnapshotSize, listSnapshotMetas, maybeAutoSnapshot } from '../../core/platform/snapshots';
import {
  formatDateTime,
  openBackupExportModal,
  openBackupImportModal,
} from '../modals/backup-modals';
import { openAnalysisExportModal, openTeacherCsvModal } from '../modals/data-export-modals';
import { h, onTap } from '../common/dom';
import { backButton } from '../common/back-button';
import { openHistoryModal } from '../modals/history-modal';
import { openInsightsModal } from '../modals/insights-modal';
import { icon, type IconName } from '../common/icons';
import { openPlaytimeModal } from '../modals/playtime-modal';
import { openRenderModal } from '../modals/render-modal';
import { openShortcutsModal } from '../modals/shortcuts-modal';
import { openSnapshotsModal } from '../modals/snapshot-modal';
import { openSoundModal } from '../modals/sound-modal';
import { openWeeklyModal } from '../modals/weekly-modal';

const MOTION_KEY = 'wordarena.lobby-still';

export const mountParent: MountFn = (root, ctx) => {
  ctx.audio.startBgm('lobby');
  root.classList.add('bg-stripes', 'sc-parent');
  let closeModal: (() => void) | null = null;
  let toastTimer = 0;

  const toast = h('div', { class: 'sc-parent-toast', hidden: 'true' }, '');
  const showToast = (msg: string) => {
    toast.textContent = msg;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  };

  const replaceModal = (next: () => void) => {
    if (closeModal) closeModal();
    closeModal = next;
  };

  // 顶栏
  const backBtn = backButton('回大厅', () => {
    ctx.audio.play('tap');
    ctx.go('home');
  });

  const persistBtn = h('button', { class: 'btn btn-ghost sc-parent-persist', type: 'button' }, '检查进度保护…');
  const renderPersist = (st: PersistState) => {
    persistBtn.classList.remove('is-ok', 'is-warn');
    if (st === 'granted') {
      persistBtn.textContent = '进度已开启防丢保护';
      persistBtn.classList.add('is-ok');
    } else if (st === 'denied') {
      persistBtn.textContent = '进度可能被清理 · 点此开启保护';
      persistBtn.classList.add('is-warn');
    } else {
      persistBtn.textContent = '本机不支持防丢保护 · 建议定期备份';
    }
  };
  void checkPersisted().then(renderPersist);
  onTap(persistBtn, () => {
    ctx.audio.play('tap');
    void requestPersist().then((st) => {
      renderPersist(st);
      if (st === 'granted') showToast('已开启进度防丢保护');
      else showToast('当前浏览器无法开启防丢保护，建议每两周导出一次进度备份');
    });
  });

  const header = h(
    'div',
    { class: 'sc-parent-head' },
    backBtn,
    h('h1', { class: 'sc-parent-title cn-strong' }, '家长中心'),
    persistBtn,
  );

  // 分组卡片构造器
  const makeGroup = (title: string, note?: HTMLElement) => {
    const body = h('div', { class: 'sc-parent-grid' });
    const card = h(
      'section',
      { class: 'sc-parent-card' },
      h('div', { class: 'sc-parent-card-head' }, h('h2', { class: 'cn-strong' }, title), note || null),
      body,
    );
    const add = (label: string, symbol: IconName, fn: () => void, primary = false) => {
      const btn = h(
        'button',
        { class: primary ? 'btn btn-primary sc-parent-btn' : 'btn sc-parent-btn', type: 'button' },
        icon(symbol, 34),
        h('span', null, label),
      );
      onTap(btn, () => {
        ctx.audio.play('tap');
        fn();
      });
      body.appendChild(btn);
      return btn;
    };
    return { card, add };
  };

  // 1. 学什么
  const gLearn = makeGroup('学什么');
  gLearn.add('自选练习与规则', 'swords', () => ctx.go('setup'), true);
  gLearn.add('词表管理', 'wordBook', () => ctx.go('lists'));
  gLearn.add('题库管理', 'quizDeck', () => ctx.go('packs'));

  // 2. 看进度
  const gProgress = makeGroup('看进度');
  gProgress.add('本周战报', 'weeklyReport', () => replaceModal(openWeeklyModal(root, ctx)), true);
  gProgress.add('战绩与进度', 'trophy', () => replaceModal(openHistoryModal(root, ctx)));
  gProgress.add('对局走势与难题榜', 'chartTrend', () => replaceModal(openInsightsModal(root, ctx)));

  // 3. 时间、声音与画面
  const liteNote = IS_LITE_BUILD ? h('span', { class: 'sc-parent-meta dim' }, '轻量版：内容完整，单词发音使用设备自带朗读') : undefined;
  const gControl = makeGroup('时间、声音与画面', liteNote);
  gControl.add('护眼限时', 'clock', () => replaceModal(openPlaytimeModal(root, ctx, undefined, true)));
  if (FEAT_3D) {
    gControl.add('画面风格', 'cube3d', () => replaceModal(openRenderModal(root, ctx)));
  }
  gControl.add('音效与背景音乐', 'music', () => replaceModal(openSoundModal(root, ctx)));
  gControl.add('对战快捷键', 'keyboard', () => replaceModal(openShortcutsModal(root, ctx)));
  const motionBtn = gControl.add(
    readKey(MOTION_KEY) === '1' ? '大厅背景动画：关' : '大厅背景动画：开',
    'motion',
    () => {
      const nextStill = readKey(MOTION_KEY) !== '1';
      writeKey(MOTION_KEY, nextStill ? '1' : '0');
      const span = motionBtn.querySelector('span');
      if (span) span.textContent = nextStill ? '大厅背景动画：关' : '大厅背景动画：开';
      showToast(nextStill ? '大厅背景动画已关闭' : '大厅背景动画已开启');
    },
  );
  const lowFxBtn = gControl.add(
    ctx.settings.lowFx ? '省电流畅模式：开' : '省电流畅模式：关',
    'ecoLeaf',
    () => {
      const nextLow = !ctx.settings.lowFx;
      ctx.updateSettings({ lowFx: nextLow });
      const span = lowFxBtn.querySelector('span');
      if (span) span.textContent = nextLow ? '省电流畅模式：开' : '省电流畅模式：关';
      showToast(nextLow ? '已开启省电流畅模式（老平板更顺滑）' : '已恢复标准画面效果');
    },
  );

  const charVoiceBtn = gControl.add(
    ctx.settings.charVoice ? '角色配音：开' : '角色配音：关',
    'voiceSpeak',
    () => {
      const next = !ctx.settings.charVoice;
      ctx.updateSettings({ charVoice: next });
      const span = charVoiceBtn.querySelector('span');
      if (span) span.textContent = next ? '角色配音：开' : '角色配音：关';
      showToast(next ? '已开启角色配音' : '已关闭角色配音（对局更安静）');
    },
  );

  const autoReadLabel = (on: boolean) =>
    on ? '自动朗读题干（低年级推荐）：开' : '自动朗读题干（低年级推荐）：关';
  const autoReadBtn = gControl.add(
    autoReadLabel(Boolean(ctx.settings.autoReadPrompt)),
    'speaker',
    () => {
      const next = !ctx.settings.autoReadPrompt;
      ctx.updateSettings({ autoReadPrompt: next });
      const span = autoReadBtn.querySelector('span');
      if (span) span.textContent = autoReadLabel(next);
      showToast(next ? '已开启自动朗读中文题干（一二年级更易独立答题）' : '已关闭自动朗读题干');
    },
  );

  // 4. 进度备份与恢复
  const backupMeta = h(
    'div',
    { class: 'sc-parent-meta-col' },
    h('span', { class: 'sc-parent-meta dim' }, ''),
    h('span', { class: 'sc-parent-meta dim' }, ''),
  );
  const backupLine = backupMeta.children[0] as HTMLElement;
  const snapLine = backupMeta.children[1] as HTMLElement;
  let snapText = '';
  const syncBackupMeta = () => {
    const ts = lastBackupAt();
    backupLine.textContent = ts ? '上次备份：' + formatDateTime(ts) : '还没导出过备份';
    snapLine.textContent = snapText;
  };
  const syncSnapMeta = async () => {
    const metas = await listSnapshotMetas();
    const total = metas.reduce(function (n, m) { return n + m.bytes; }, 0);
    if (!autoSnapshotEnabled()) snapText = '自动备份：已关闭';
    else if (metas.length) snapText = `自动备份 ${metas.length} 份 · ${formatSnapshotSize(total)}`;
    else snapText = '自动备份：还没有备份';
    syncBackupMeta();
  };
  syncBackupMeta();
  const gBackup = makeGroup('进度备份与恢复', backupMeta);
  gBackup.add('导出进度备份', 'saveArchive', () => replaceModal(openBackupExportModal(root, ctx, syncBackupMeta)), true);
  gBackup.add('恢复备份文件', 'upload', () => replaceModal(openBackupImportModal(root, ctx, syncBackupMeta)));
  gBackup.add('本机自动备份', 'historyRestore', () =>
    replaceModal(openSnapshotsModal(root, ctx, () => {
      void syncSnapMeta();
      syncBackupMeta();
    })),
  );

  const gReport = makeGroup('报告与反馈');
  if (FEAT_TEACHER) {
    gReport.add('教师成绩表', 'tableCsv', () => replaceModal(openTeacherCsvModal(root, ctx)));
  }
  gReport.add('匿名使用反馈', 'packageExport', () => replaceModal(openAnalysisExportModal(root, ctx)));

  const bodyCards: HTMLElement[] = [gLearn.card, gProgress.card, gControl.card, gBackup.card, gReport.card];
  // 5. 教师工具（收在最后，受 FEAT_TEACHER 控制）
  if (FEAT_TEACHER) {
    const gTeacher = makeGroup('其他（教师工具）');
    const classroomLabel = () => classroom.open ? '结束临时解锁' : '临时解锁全部英雄';
    const toggle = gTeacher.add(classroomLabel(), 'unlockKey', () => {
      classroom.open = !classroom.open;
      toggle.querySelector('span')!.textContent = classroomLabel();
      showToast(classroom.open ? '临时开放全部英雄！重新打开页面后自动恢复，积分照常记录' : '已恢复个人解锁');
    });
    gTeacher.add('双人试玩', 'usersDuo', () => ctx.go('trial'));
    bodyCards.push(gTeacher.card);
  }

  const footerText = parentFooterText(IS_LITE_BUILD);
  if (footerText) {
    bodyCards.push(h('footer', { class: 'sc-parent-foot', 'aria-label': '作品信息' }, footerText));
  }

  root.appendChild(header);
  root.appendChild(h('div', { class: 'sc-parent-body' }, ...bodyCards));
  root.appendChild(toast);

  // 家长打开时补一次自动存档；内容没变、5 分钟内重复进入都不会真的写入。
  void maybeAutoSnapshot().then(() => syncSnapMeta());

  return () => {
    window.clearTimeout(toastTimer);
    if (closeModal) {
      closeModal();
      closeModal = null;
    }
  };
};
