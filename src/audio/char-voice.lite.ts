import { sayPoem, stopPoem, hasPoetVoice, preloadPoem } from './poet-voice';
import { poetFor } from '../poets/catalog';
// 精简版构建：诗人内嵌 16 条专属预录 mp3（name/end 两槽）；其余 56 位角色不内嵌 mp3、台词槽静默，
// name 槽走设备本机 speechSynthesis 读中文名兜底（音文同源：名字取 characters.ts 的 nameZh）。
// 文档见 docs/design/heroes/character-voice.md「运行时接入 · 降级」与 poet-heroes.md §四。
import { CHARACTERS } from '../characters';
import type { CharVoiceKind } from './char-voice-types';

export type { CharVoiceKind } from './char-voice-types';
export { sameVoiceFamily } from './char-voice-types';

let utter: SpeechSynthesisUtterance | undefined;

export function hasVoice(id: string, kind: CharVoiceKind): boolean {
  return poetFor(id) ? hasPoetVoice(id, kind) : false;
}

export function stopAll(): void {
  stopPoem();
  // 系统朗读通道与听力题共用，角色未占用时不能清空别人的队列。
  if (!utter) return;
  utter = undefined;
  try {
    const synth = (window as unknown as { speechSynthesis?: SpeechSynthesis }).speechSynthesis;
    if (synth && typeof synth.cancel === 'function') synth.cancel();
  } catch { /* ignore */ }
}

export function speak(
  id: string,
  kind: CharVoiceKind,
  opts?: { muted?: boolean },
): boolean {
  if(opts?.muted)return false;
  if(poetFor(id)){
    if(kind!=='name' && kind!=='end')return false;
    stopAll();
    return sayPoem(id,kind,opts?.muted);
  }
  stopPoem();
  if(kind!=='name') return false;
  const ch = (CHARACTERS as Record<string, { nameZh?: string }>)[id]?.nameZh;
  if (!ch) return false;
  try {
    const g = window as unknown as { speechSynthesis?: SpeechSynthesis; SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance };
    if (!g.speechSynthesis || typeof g.speechSynthesis.speak !== 'function' || !g.SpeechSynthesisUtterance) return false;
    stopAll();
    const voice = g.speechSynthesis.getVoices().find(v => v.localService && /^zh[-_](CN|Hans)([-_]|$)/i.test(v.lang));
    if (!voice) return false;
    const u = new g.SpeechSynthesisUtterance(ch);
    u.lang = 'zh-CN';
    u.voice = voice;
    const release = () => { if (utter === u) utter = undefined; };
    u.onend = release;
    u.onerror = release;
    utter = u;
    g.speechSynthesis.speak(u);
    return true;
  } catch {
    utter = undefined;
    return false;
  }
}

// Chrome 可能异步填充声音清单。预热不排队、不播放，也不自动补播过期点击。
if (typeof window !== 'undefined') {
  try { window.speechSynthesis?.getVoices(); } catch { /* 不支持时保留文字 */ }
}

export function preload(ids: string[], kinds?: CharVoiceKind[]): void {
  // 精简版仅内嵌诗人 16 条 mp3，需要时预载诗人片段；其余角色无内嵌音频
  const pk = (kinds || ['name', 'end']).filter((k): k is 'name' | 'end' => k === 'name' || k === 'end');
  preloadPoem(ids, pk);
}

/** 图鉴/收藏室/选人点击的名字朗读：精简版走 speechSynthesis 兜底。 */
export function speakName(id: string, mutedOrOff: boolean): boolean {
  return speak(id, 'name', { muted: mutedOrOff });
}
