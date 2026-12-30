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
  const backBtn = backButton('返回大厅', () => {
    ctx.audio.play('tap');
    ctx.go('home');
  });

  const persistBtn = h('button', { class: 'btn btn-ghost sc-parent-persist', type: 'button' }, '检查存储保护…');
  const renderPersist = (st: PersistState) => {
    persistBtn.classList.remove('is-ok', 'is-warn');
    if (st === 'granted') {
      persistBtn.textContent = '已防清理';
      persistBtn.classList.add('is-ok');
    } else if (st === 'denied') {
      persistBtn.textContent = '可能被浏览器清理 · 点此申请保护';
      persistBtn.classList.add('is-warn');
    } else {
      persistBtn.textContent = '浏览器不支持防清理 · 建议定期存档';
    }
  };
  void checkPersisted().then(renderPersist);
  onTap(persistBtn, () => {
    ctx.audio.play('tap');
    void requestPersist().then((st) => {
      renderPersist(st);
      if (st === 'granted') showToast('已开启浏览器防清理保护');
      else showToast('当前浏览器未授予防清理权限，建议每两周导出一次存档');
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
  gLearn.add('完整开局设置', 'swords', () => ctx.go('setup'), true);
  gLearn.add('词表管理', 'wordBook', () => ctx.go('lists'));
  gLearn.add('题库管理', 'quizDeck', () => ctx.go('packs'));

  // 2. 看进度
  const gProgress = makeGroup('看进度');
  gProgress.add('本周战报', 'weeklyReport', () => replaceModal(openWeeklyModal(root, ctx)), true);
  gProgress.add('战绩与进度', 'trophy', () => replaceModal(openHistoryModal(root, ctx)));
  gProgress.add('血量曲线与难度榜', 'chartTrend', () => replaceModal(openInsightsModal(root, ctx)));

  // 3. 管时间与声音
  const liteNote = IS_LITE_BUILD ? h('span', { class: 'sc-parent-meta dim' }, '这是精简版，发音使用本机语音') : undefined;
  const gControl = makeGroup('管时间与声音', liteNote);
  gControl.add('护眼限时', 'clock', () => replaceModal(openPlaytimeModal(root, ctx, undefined, true)));
  if (FEAT_3D) {
    gControl.add('画面风格', 'cube3d', () => replaceModal(openRenderModal(root, ctx)));
  }
  gControl.add('音效设置', 'music', () => replaceModal(openSoundModal(root, ctx)));
  gControl.add('对战快捷键', 'keyboard', () => replaceModal(openShortcutsModal(root, ctx)));
  const motionBtn = gControl.add(
    readKey(MOTION_KEY) === '1' ? '开启大厅动效' : '关闭大厅动效',
    'motion',
    () => {
      const nextStill = readKey(MOTION_KEY) !== '1';
      writeKey(MOTION_KEY, nextStill ? '1' : '0');
      const span = motionBtn.querySelector('span');
      if (span) span.textContent = nextStill ? '开启大厅动效' : '关闭大厅动效';
      showToast(nextStill ? '已关闭大厅动效' : '已开启大厅动效');
    },
  );
  const lowFxBtn = gControl.add(
    ctx.settings.lowFx ? '关闭低特效模式' : '开启低特效模式',
    'ecoLeaf',
    () => {
      const nextLow = !ctx.settings.lowFx;
      ctx.updateSettings({ lowFx: nextLow });
      const span = lowFxBtn.querySelector('span');
      if (span) span.textContent = nextLow ? '关闭低特效模式' : '开启低特效模式';
      showToast(nextLow ? '已开启低特效省电模式（老平板更流畅）' : '已恢复标准特效');
    },
  );

  const charVoiceBtn = gControl.add(
    ctx.settings.charVoice ? '关闭角色语音' : '开启角色语音',
    'voiceSpeak',
    () => {
      const next = !ctx.settings.charVoice;
      ctx.updateSettings({ charVoice: next });
      const span = charVoiceBtn.querySelector('span');
      if (span) span.textContent = next ? '关闭角色语音' : '开启角色语音';
      showToast(next ? '已开启角色语音' : '已关闭角色语音（对局更安静）');
    },
  );

  // 4. 档案迁移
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
    backupLine.textContent = ts ? '上次存档：' + formatDateTime(ts) : '尚未导出过存档';
    snapLine.textContent = snapText;
  };
  const syncSnapMeta = async () => {
    const metas = await listSnapshotMetas();
    const total = metas.reduce(function (n, m) { return n + m.bytes; }, 0);
    if (!autoSnapshotEnabled()) snapText = '自动存档：已关闭';
    else if (metas.length) snapText = `自动存档 ${metas.length} 份 · ${formatSnapshotSize(total)}`;
    else snapText = '自动存档：还没有快照';
    syncBackupMeta();
  };
  syncBackupMeta();
  const gExport = makeGroup('数据导出');
  gExport.add('匿名分析包', 'packageExport', () => replaceModal(openAnalysisExportModal(root, ctx)), true);
  if (FEAT_TEACHER) {
    gExport.add('教师成绩表', 'tableCsv', () => replaceModal(openTeacherCsvModal(root, ctx)));
  }
  gExport.add('全量存档', 'saveArchive', () => replaceModal(openBackupExportModal(root, ctx, syncBackupMeta)));

  const gBackup = makeGroup('档案导入与恢复', backupMeta);
  gBackup.add('从文件导入', 'upload', () => replaceModal(openBackupImportModal(root, ctx, syncBackupMeta)));
  gBackup.add('自动存档与恢复', 'historyRestore', () =>
    replaceModal(openSnapshotsModal(root, ctx, () => {
      void syncSnapMeta();
      syncBackupMeta();
    })),
  );

  const bodyCards: HTMLElement[] = [gLearn.card, gProgress.card, gControl.card, gExport.card, gBackup.card];
  // 5. 教师工具（收在最后，受 FEAT_TEACHER 控制）
  if (FEAT_TEACHER) {
    const gTeacher = makeGroup('其他（教师工具）');
    const classroomLabel = () => classroom.open ? '结束临时解锁' : '临时解锁全部英雄';
    const toggle = gTeacher.add(classroomLabel(), 'unlockKey', () => {
      classroom.open = !classroom.open;
      toggle.querySelector('span')!.textContent = classroomLabel();
      showToast(classroom.open ? '临时开放全部英雄！刷新后关闭，积分照常记' : '已恢复个人解锁');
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
