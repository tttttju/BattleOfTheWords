import { poetFor } from '../poets/catalog';
import { beginSpeechDuck } from './speech';

// 诗人专属预录配音：8 位诗人四槽（name=「我是＋名字！」、call=报名词 voice、super=招式名 move、end=胜利名句）共 32 条内嵌 mp3。
// 完整版与精简版均内嵌（docs/design/heroes/poet-heroes.md §四），不走 speechSynthesis 系统合成音，
// 也不占用听力题共用的 speechSynthesis 队列；播放通道与 char-voice 的 mp3 通道互相停止、互斥发声。
// call/super 与全库一致压低 BGM/SFX 避让；时长由构建门禁 POET_LIMITS 严格卡上限，播放靠 onended 自然收尾，不用墙钟定时器截尾。
const clips = import.meta.glob<string>('../assets/poet-voice/*.mp3', { eager: true, import: 'default' });

const POET_KINDS = ['name', 'call', 'super', 'end'];

interface ActivePoem {
  el: HTMLAudioElement;
  releaseDuck?: () => void;
}

let active: ActivePoem | undefined;

function clipKey(id: string, kind: string): string {
  return `../assets/poet-voice/${id}-${kind}.mp3`;
}

export function hasPoetVoice(id: string, kind: string): boolean {
  if (!poetFor(id) || POET_KINDS.indexOf(kind) < 0) return false;
  return Boolean(clips[clipKey(id, kind)]);
}

function cleanup(self: ActivePoem): void {
  if (self.releaseDuck) {
    try { self.releaseDuck(); } catch { /* ignore */ }
    self.releaseDuck = undefined;
  }
  if (active === self) active = undefined;
}

export function stopPoem(): void {
  const cur = active;
  if (!cur) return;
  active = undefined;
  try { cur.releaseDuck?.(); } catch { /* ignore */ }
  cur.releaseDuck = undefined;
  try {
    cur.el.onended = null;
    cur.el.onerror = null;
    cur.el.volume = 0;
    cur.el.pause();
  } catch { /* ignore */ }
}

export function sayPoem(id: string, kind: string, muted = false, rate = 1): boolean {
  if (muted || !hasPoetVoice(id, kind)) return false;
  stopPoem();
  if (typeof Audio === 'undefined') return false;
  const src = clips[clipKey(id, kind)];
  try {
    const el = new Audio(src);
    const self: ActivePoem = { el };
    active = self;
    try {
      el.volume = 1;
      if (rate !== 1) {
        el.playbackRate = rate;
        (el as unknown as { preservesPitch?: boolean }).preservesPitch = false;
        (el as unknown as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = false;
      }
    } catch { /* ignore */ }
    if (kind === 'call' || kind === 'super') {
      try { self.releaseDuck = beginSpeechDuck(); } catch { /* ignore */ }
    }
    const done = () => cleanup(self);
    el.onended = done;
    el.onerror = done;
    void el.play().catch(done);
    return true;
  } catch {
    active = undefined;
    return false;
  }
}

/** 预载诗人四槽（只建实例触发缓存，不播放；非诗人 id 与无效槽自动忽略）。 */
export function preloadPoem(ids: string[], kinds: readonly string[] = POET_KINDS): void {
  if (typeof Audio === 'undefined') return;
  for (const id of ids) {
    if (!poetFor(id)) continue;
    for (const kind of kinds) {
      if (POET_KINDS.indexOf(kind) < 0) continue;
      const src = clips[clipKey(id, kind)];
      if (!src) continue;
      try { void new Audio(src); } catch { /* 缓存失败不影响功能 */ }
    }
  }
}
