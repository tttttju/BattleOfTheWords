import { routeAnswerKey } from './ui/common/active-answer';
import { stopAll as stopCharVoice } from './audio/char-voice';
import { mountDaily } from './ui/screens/daily';
import { mountForest } from './ui/screens/forest';
import { mountSparkRun } from './ui/screens/spark-run';
import { mountTrial } from './ui/screens/trial';
import { mountForestCamp } from './ui/screens/forest-camp';
// 应用外壳（主控维护）：1920×1080 固定舞台等比缩放、界面切换、全局防误触。
import type { Settings } from './core/types';
import type { IAudio } from './audio/types';
import { loadSettings, saveSettings } from './core/platform/storage';
import { flushMetrics, track } from './core/analytics/metrics';
import { recordDailyOpen } from './core/learning/daily-summary';
import { ensureInstall } from './core/analytics/install';
import { IS_LITE_BUILD } from './audio/word-clips';
import { reportError, setErrorReporter } from './core/platform/error-report';
import { FEAT_CAMP, FEAT_EXPEDITION, FEAT_TEACHER } from './core/platform/features';
import { shouldShowPortraitGuard } from './core/platform/portrait-guard';
import { maybeAutoSnapshot } from './core/platform/snapshots';
import { loadCurrentUser } from './core/platform/user';
import { createAudio } from './audio/audio';
import { setSpeechDuckHandler } from './audio/speech';
import { onTap } from './ui/common/dom';
import { mountHome } from './ui/screens/home';
import { mountSetup } from './ui/screens/setup';
import { mountLists } from './ui/screens/lists';
import { mountPacks } from './ui/screens/packs';
import { mountResult } from './ui/screens/result';
import { mountBattle } from './ui/battle/battle';
import { mountParent } from './ui/screens/parent';
import { mountUser } from './ui/screens/user';

export type ScreenName = 'daily' | 'forest' | 'spark-run' | 'trial' | 'camp' | 'home' | 'setup' | 'battle' | 'result' | 'lists' | 'packs' | 'parent' | 'user';

export interface AppContext {
  /** 切换界面。params 的类型见各界面说明（battle: BattleParams，result: ResultParams，其余无参数）。 */
  go(screen: ScreenName, params?: unknown): void;
  audio: IAudio;
  /** 当前设置（内存里的一份，改完要调用 updateSettings 才会保存）。 */
  readonly settings: Settings;
  updateSettings(patch: Partial<Settings>): void;
  toggleFullscreen(): void;
  isFullscreen(): boolean;
}

/** 界面挂载函数：把界面渲染进 root（root 已清空，尺寸 1920×1080），返回卸载函数（清定时器、解绑全局事件）。 */
export type MountFn = (root: HTMLElement, ctx: AppContext, params: any) => (() => void) | void;

const SCREENS: Record<ScreenName, MountFn> = {
  daily: mountDaily,
  forest: FEAT_EXPEDITION ? mountForest : mountHome,
  'spark-run': mountSparkRun,
  trial: FEAT_TEACHER ? mountTrial : mountHome,
  camp: FEAT_CAMP ? mountForestCamp : FEAT_EXPEDITION ? mountForest : mountHome,
  home: mountHome,
  setup: mountSetup,
  lists: mountLists,
  result: mountResult,
  battle: mountBattle,
  packs: mountPacks,
  parent: mountParent,
  user: mountUser,
};

export const STAGE_W = 1920;
export const STAGE_H = 1080;

const APP_LOAD_AT = typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : 0;

function reportPerformance(bootMs: number): void {
  try {
    const g = globalThis as any;
    const raf = g.requestAnimationFrame;
    if (typeof raf !== 'function') return;
    const firstAt = typeof performance !== 'undefined' ? performance.now() : 0;
    let firstPaintMs = Math.max(0, Math.round(firstAt - APP_LOAD_AT));
    try {
      const entries = typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('paint') as any[] : [];
      for (let i = 0; i < entries.length; i++) {
        const entry = entries[i];
        if (entry && (entry.name === 'first-contentful-paint' || entry.name === 'first-paint') && typeof entry.startTime === 'number') {
          firstPaintMs = Math.max(0, Math.round(entry.startTime));
          if (entry.name === 'first-contentful-paint') break;
        }
      }
    } catch {
      // 不支持 Paint Timing 时退回采样点近似
    }
    let sent = false;
    const deltas: number[] = [];
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const emit = () => {
      if (sent) return;
      sent = true;
      if (fallbackTimer !== null) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      let fpsP10 = 0;
      if (deltas.length) {
        const fps = deltas.map(d => (d > 0 ? 1000 / d : 0)).sort((a, b) => a - b);
        const idx = Math.min(fps.length - 1, Math.max(0, Math.floor(fps.length * 0.1)));
        fpsP10 = Math.round(fps[idx] || 0);
      }
      track({
        e: 'perf',
        bootMs: Math.max(0, Math.round(bootMs)),
        firstPaintMs,
        fpsP10,
        dpr: typeof g.devicePixelRatio === 'number' ? g.devicePixelRatio : 1,
        w: typeof g.innerWidth === 'number' ? g.innerWidth : 0,
        h: typeof g.innerHeight === 'number' ? g.innerHeight : 0,
        build: IS_LITE_BUILD ? 'lite' : 'full',
      });
    };
    if (typeof g.setTimeout === 'function') {
      fallbackTimer = g.setTimeout(emit, 2000);
    }
    let last = firstAt;
    const step = (now: number) => {
      if (sent) return;
      if (deltas.length < 45) {
        if (now > last) deltas.push(now - last);
        last = now;
        raf(step);
        return;
      }
      emit();
    };
    raf(step);
  } catch {
    // 性能采样失败静默
  }
}

const ENUM_SETTING_KEYS = [
  'theme', 'soundStyle', 'lowFx', 'renderMode', 'muted', 'bgm', 'nightQuiet', 'charVoice', 'advancedRules', 'fairPlay', 'ai', 'playMode', 'subject',
] as const;

export function startApp(host: HTMLElement): AppContext {
  host.innerHTML = '';
  const viewport = document.createElement('div');
  viewport.id = 'viewport';
  const stage = document.createElement('div');
  stage.id = 'stage';
  viewport.appendChild(stage);

  // 手机竖屏温和引导（挂在 #stage 之外，不随 1920×1080 缩放变形；横屏与大屏永不显示）
  let portraitDismissed = false;
  const portraitGuard = document.createElement('div');
  portraitGuard.className = 'wa-portrait-guard';
  portraitGuard.setAttribute('role', 'dialog');
  portraitGuard.setAttribute('aria-modal', 'true');
  portraitGuard.setAttribute('aria-label', '横屏游玩提示');
  portraitGuard.hidden = true;
  const pgCard = document.createElement('div');
  pgCard.className = 'wa-portrait-card';
  const pgBadge = document.createElement('div');
  pgBadge.className = 'wa-portrait-badge';
  pgBadge.textContent = '横屏体验最佳';
  const pgTitle = document.createElement('h2');
  pgTitle.className = 'wa-portrait-title';
  pgTitle.textContent = '请横屏游玩，或用平板 / 电脑';
  const pgDesc = document.createElement('p');
  pgDesc.className = 'wa-portrait-desc';
  pgDesc.textContent = '星火学院为亲子同屏横屏设计，手机竖屏画面会很小。若微信或小红书内无法旋转，可点右上角用手机浏览器打开，或把链接发到 iPad / 电脑。';
  const pgStatus = document.createElement('div');
  pgStatus.className = 'wa-portrait-status';
  pgStatus.setAttribute('aria-live', 'polite');
  const pgCopy = document.createElement('button');
  pgCopy.type = 'button';
  pgCopy.className = 'wa-portrait-btn wa-portrait-btn-primary';
  pgCopy.textContent = '复制链接发到平板 / 电脑';
  const pgSkip = document.createElement('button');
  pgSkip.type = 'button';
  pgSkip.className = 'wa-portrait-btn wa-portrait-btn-ghost';
  pgSkip.textContent = '先竖屏看看';
  const copyShareUrl = () => {
    const url = window.location.href;
    const ok = () => { pgStatus.textContent = '已复制链接，可发到 iPad 或电脑打开'; };
    const fail = () => { pgStatus.textContent = '请点右上角菜单复制当前链接'; };
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(ok, fail);
      return;
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = url;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand('copy');
      ta.remove();
      if (copied) ok();
      else fail();
    } catch {
      fail();
    }
  };
  onTap(pgCopy, copyShareUrl);
  onTap(pgSkip, () => {
    portraitDismissed = true;
    portraitGuard.hidden = true;
  });
  pgCard.appendChild(pgBadge);
  pgCard.appendChild(pgTitle);
  pgCard.appendChild(pgDesc);
  pgCard.appendChild(pgCopy);
  pgCard.appendChild(pgSkip);
  pgCard.appendChild(pgStatus);
  portraitGuard.appendChild(pgCard);
  viewport.appendChild(portraitGuard);

  host.appendChild(viewport);

  const fit = () => {
    const s = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
    stage.style.transform = `translate(-50%, -50%) scale(${s})`;
    portraitGuard.hidden = !shouldShowPortraitGuard(window.innerWidth, window.innerHeight, portraitDismissed);
  };
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  fit();

  // 防误触：长按菜单、双指缩放、拖拽图片、选中文字（输入框除外）
  document.addEventListener('keydown', routeAnswerKey);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault() as any);
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener(
    'touchmove',
    (e) => {
      if ((e as TouchEvent).touches.length > 1) e.preventDefault();
    },
    { passive: false },
  );

  let settings = loadSettings();
  syncTheme();
  function syncTheme() {
    const theme = settings.theme || 'night';
    const html = document.documentElement;
    html.setAttribute('data-theme', theme);
    html.classList.toggle('academy', theme === 'academy' || theme === 'scroll');
    html.classList.toggle('sunset', theme === 'sunset');
    html.classList.toggle('low-fx', Boolean(settings.lowFx));
    html.setAttribute('data-render-mode', settings.renderMode || 'auto');
  }
  const audio = createAudio();
  audio.setMuted(settings.muted);
  audio.setBgmEnabled(settings.bgm);
  audio.setNightQuiet(Boolean(settings.nightQuiet));
  audio.setBgmTracks(settings.bgmTracks);
  audio.setLowFx(Boolean(settings.lowFx));
  setSpeechDuckHandler((ducked) => audio.setBgmDuck(ducked, 'speech'));
  if (settings.soundStyle) audio.setStyle(settings.soundStyle);
  // 第一次点击时解锁音频
  const unlock = () => audio.unlock();
  document.addEventListener('pointerdown', unlock, { capture: true });
  setErrorReporter((where, msg) => track({ e: 'err', where, msg }));
  ensureInstall();
  track({ e: 'open' });
  recordDailyOpen();
  try {
    const g = globalThis as any;
    if (g && typeof g.addEventListener === 'function') {
      g.addEventListener('error', (ev: any) => {
        const msg = ev && (ev.message || (ev.error && ev.error.message)) || 'unknown error';
        reportError('window', msg);
      });
      g.addEventListener('unhandledrejection', (ev: any) => {
        const r = ev && ev.reason;
        const msg = r && (r.message || r) || 'unhandled rejection';
        reportError('promise', msg);
      });
    }
  } catch {
    // ignore
  }
  let lastScreen: ScreenName | null = null;

  let unmount: (() => void) | void = undefined;

  const ctx: AppContext = {
    go(screen, params) {
      try {
        if (unmount) unmount();
      } catch (err) {
        console.error('卸载界面出错', err);
      }
      unmount = undefined;
      stage.innerHTML = '';
      stage.className = `screen-${screen}`;
      const root = document.createElement('div');
      stopCharVoice();
      root.className = `screen screen-${screen}`;
      stage.appendChild(root);
      unmount = SCREENS[screen](root, ctx, params);
      track({ e: 'screen', name: screen, from: lastScreen });
      lastScreen = screen;
      if (screen === 'home') track({ e: 'home' });
    },
    audio,
    get settings() {
      return settings;
    },
    updateSettings(patch) {
      const prev = settings;
      settings = { ...settings, ...patch };
      try {
        for (let i = 0; i < ENUM_SETTING_KEYS.length; i++) {
          const k = ENUM_SETTING_KEYS[i];
          const before = (prev as any)[k];
          const after = (settings as any)[k];
          if (before !== after) {
            track({
              e: 'setting', key: k,
              from: before === undefined ? null : before,
              to: after === undefined ? null : after,
            });
          }
        }
        if (prev.config && settings.config) {
          if (prev.config.timePerQuestion !== settings.config.timePerQuestion) {
            track({ e: 'setting', key: 'timePerQuestion', from: prev.config.timePerQuestion, to: settings.config.timePerQuestion });
          }
          if (prev.config.mode !== settings.config.mode) {
            track({ e: 'setting', key: 'questionMode', from: prev.config.mode, to: settings.config.mode });
          }
        }
      } catch {
        // 度量失败不影响设置保存
      }
      syncTheme();
      saveSettings(settings);
      if (patch.muted) stopCharVoice();
      if (patch.charVoice === false) stopCharVoice();
      if (patch.muted !== undefined) audio.setMuted(settings.muted);
      if (patch.bgm !== undefined) audio.setBgmEnabled(settings.bgm);
      if (patch.nightQuiet !== undefined) audio.setNightQuiet(Boolean(settings.nightQuiet));
      if (patch.bgmTracks !== undefined) audio.setBgmTracks(settings.bgmTracks);
      if (patch.lowFx !== undefined) audio.setLowFx(Boolean(settings.lowFx));
      if (patch.soundStyle !== undefined) audio.setStyle(patch.soundStyle);
    },
    toggleFullscreen() {
      const d = document as any;
      const el = document.documentElement as any;
      if (d.fullscreenElement || d.webkitFullscreenElement) {
        (d.exitFullscreen || d.webkitExitFullscreen).call(d);
      } else {
        const req = el.requestFullscreen || el.webkitRequestFullscreen;
        if (req) req.call(el);
      }
    },
    isFullscreen() {
      const d = document as any;
      return !!(d.fullscreenElement || d.webkitFullscreenElement);
    },
  };

  // 启动检测：没有选择过玩家时，必须先选择玩家或游客才能进入游戏。
  const start = location.hash.slice(1).split('?')[0] as ScreenName;
  if (!loadCurrentUser()) ctx.go('user', { switching: false });
  else ctx.go(SCREENS[start] ? start : 'home');
  // 每次打开页面补一次自动存档；自上次不足 5 分钟或内容没变都会安静跳过。
  void maybeAutoSnapshot();
  reportPerformance(typeof performance !== 'undefined' ? performance.now() - APP_LOAD_AT : 0);
  try {
    const g = globalThis as any;
    if (g && typeof g.addEventListener === 'function') g.addEventListener('pagehide', () => flushMetrics());
  } catch {
    // ignore
  }
  return ctx;
}
