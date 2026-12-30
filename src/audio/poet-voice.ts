import { poetFor } from '../poets/catalog';

// 诗人专属预录配音：8 位诗人 × 两槽（name=「我是＋名字！」、end=胜利名句），共 16 条内嵌 mp3。
// 完整版与精简版均内嵌（docs/design/heroes/poet-heroes.md §四），不再走 speechSynthesis 系统合成音，
// 也不占用听力题共用的 speechSynthesis 队列；播放通道与 char-voice 的 mp3 通道互相停止、互斥发声。
const clips = import.meta.glob<string>('../assets/poet-voice/*.mp3', { eager: true, import: 'default' });

let active: HTMLAudioElement | undefined;

function clipKey(id: string, kind: string): string {
  return `../assets/poet-voice/${id}-${kind}.mp3`;
}

export function hasPoetVoice(id: string, kind: string): boolean {
  if (!poetFor(id) || (kind !== 'name' && kind !== 'end')) return false;
  return Boolean(clips[clipKey(id, kind)]);
}

export function stopPoem(): void {
  const el = active;
  if (!el) return;
  active = undefined;
  try {
    el.volume = 0;
    el.pause();
  } catch { /* ignore */ }
}

export function sayPoem(id: string, kind: string, muted = false): boolean {
  if (muted || !hasPoetVoice(id, kind)) return false;
  stopPoem();
  if (typeof Audio === 'undefined') return false;
  const src = clips[clipKey(id, kind)];
  try {
    const el = new Audio(src);
    active = el;
    try { el.volume = 1; } catch { /* ignore */ }
    el.onended = el.onerror = () => { if (active === el) active = undefined; };
    void el.play().catch(() => {
      if (active === el) active = undefined;
    });
    return true;
  } catch {
    active = undefined;
    return false;
  }
}

/** 预载诗人报名字与名句（只建实例触发缓存，不播放；非诗人 id 自动忽略）。 */
export function preloadPoem(ids: string[], kinds: ('name' | 'end')[] = ['name', 'end']): void {
  if (typeof Audio === 'undefined') return;
  for (const id of ids) {
    if (!poetFor(id)) continue;
    for (const kind of kinds) {
      if (kind !== 'name' && kind !== 'end') continue;
      const src = clips[clipKey(id, kind)];
      if (!src) continue;
      try { void new Audio(src); } catch { /* 缓存失败不影响功能 */ }
    }
  }
}
