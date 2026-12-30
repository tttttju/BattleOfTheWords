import { sayPoem, stopPoem, hasPoetVoice, preloadPoem } from './poet-voice';
import { poetFor } from '../poets/catalog';
// 角色语音单通道运行时（docs/character-voice.md「运行时接入」）。
// 四槽 name/call/super/end；任何时刻只允许一条在播；跨槽高优先级抢占，
// name 同 id 在播重头播（认字连点复读），其余槽同 id 在播忽略。
// 避让：call/super 预计超 400ms，走 speech.beginSpeechDuck 压低 BGM/SFX；
// 超时截断：到槽位上限直接 60ms 淡出，语音永不延长流程。
import { beginSpeechDuck } from './speech';
import { CHAR_VOICE_CAP as CAP, CHAR_VOICE_PRIORITY as PRIORITY, type CharVoiceKind } from './char-voice-types';

export type { CharVoiceKind } from './char-voice-types';
export { sameVoiceFamily } from './char-voice-types';

const clips = import.meta.glob<string>('../assets/char-voice/*.mp3', { eager: true, import: 'default' });

const FADE_MS = 60;

interface ActiveVoice {
  id: string;
  kind: CharVoiceKind;
  el: HTMLAudioElement;
  capTimer: number;
  releaseDuck?: () => void;
}

let current: ActiveVoice | undefined;
let gen = 0;

function key(id: string, kind: CharVoiceKind): string {
  return `../assets/char-voice/${id}-${kind}.mp3`;
}

export function hasVoice(id: string, kind: CharVoiceKind): boolean {
  if (poetFor(id)) return hasPoetVoice(id, kind);
  return Boolean(clips[key(id, kind)]);
}

function stopCurrent(): void {
  const c = current;
  if (!c) return;
  current = undefined;
  gen += 1;
  try { window.clearTimeout(c.capTimer); } catch { /* ignore */ }
  try {
    c.el.volume = 0;
    c.el.pause();
  } catch { /* ignore */ }
  c.releaseDuck?.();
}

function stopWithFade(): void {
  const c = current;
  if (!c) return;
  // 通道立即释放（新语音马上可播），旧元素只做 60ms 音量淡出后 pause
  current = undefined;
  gen += 1;
  try { window.clearTimeout(c.capTimer); } catch { /* ignore */ }
  c.releaseDuck?.();
  let step = 0;
  const el = c.el;
  const start = el.volume;
  const timer = window.setInterval(() => {
    step += 1;
    try { el.volume = Math.max(0, start * (1 - step / 3)); } catch { /* ignore */ }
    if (step >= 3) {
      try { window.clearInterval(timer); } catch { /* ignore */ }
      try { el.pause(); } catch { /* ignore */ }
    }
  }, FADE_MS / 3);
}

function cleanup(self: ActiveVoice): void {
  if (current !== self) return;
  current = undefined;
  try { window.clearTimeout(self.capTimer); } catch { /* ignore */ }
  self.releaseDuck?.();
}

export function stopAll(): void {
  stopPoem();
  stopCurrent();
}

/** 图鉴/收藏室/选人点击的名字朗读（认字槽）。mutedOrOff = 全局静音或家长已关闭角色语音。 */
export function speakName(id: string, mutedOrOff: boolean): boolean {
  return speak(id, 'name', { muted: mutedOrOff });
}

export function speak(
  id: string,
  kind: CharVoiceKind,
  opts?: { muted?: boolean; rate?: number },
): boolean {
  if(opts?.muted)return false;
  if(poetFor(id)){
    if(kind!=='name' && kind!=='end')return false;
    stopAll();
    return sayPoem(id,kind,opts?.muted);
  }
  stopPoem();

  const src = clips[key(id, kind)];
  if (!src || typeof Audio === 'undefined') return false;
  if (current) {
    if (current.id === id && current.kind === kind) {
      if (kind !== 'name') return false; // 同 id 同槽在播：忽略（name 例外，重头播）
      stopCurrent();
    } else if (PRIORITY[kind] < PRIORITY[current.kind]) {
      return false; // 低优先级不抢占
    } else {
      stopWithFade(); // 高优先级抢占，60ms 淡出旧条
    }
  }
  const my = ++gen;
  const el = new Audio(src);
  try { el.volume = 1; } catch { /* ignore */ }
  const rate = opts?.rate ?? 1;
  if (rate !== 1) {
    try {
      el.playbackRate = rate;
      (el as unknown as { preservesPitch?: boolean }).preservesPitch = false;
      (el as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = false;
    } catch { /* 老内核不支持变速保真开关 */ }
  }
  const releaseDuck = kind === 'call' || kind === 'super' ? beginSpeechDuck() : undefined;
  const self: ActiveVoice = { id, kind, el, capTimer: 0, releaseDuck };
  current = self;
  self.capTimer = window.setTimeout(() => {
    if (current === self) stopWithFade();
  }, CAP[kind] * 1000 - FADE_MS);
  el.onended = () => cleanup(self);
  el.onerror = () => cleanup(self);
  void el.play().catch(() => {
    // 自动播放被拦截或静音环境：静默降级，不抛错
    cleanup(self);
  });
  if (gen !== my) return true; // 期间被更高优先级接管也无妨
  return true;
}

/** 预载：进选人预 name+call（约 19 KB），进对局再补 super+end。只建实例触发缓存，不播放。 */
export function preload(ids: string[], kinds: CharVoiceKind[] = ['name', 'call']): void {
  if (typeof Audio === 'undefined') return;
  preloadPoem(ids, kinds.filter(k => k === 'name' || k === 'end'));
  for (const id of ids) {
    for (const kind of kinds) {
      const src = clips[key(id, kind)];
      if (!src) continue;
      try { void new Audio(src); } catch { /* 缓存失败不影响功能 */ }
    }
  }
}
