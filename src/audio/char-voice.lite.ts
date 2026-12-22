// 精简版构建：不内嵌角色语音 mp3，台词槽静默；name 槽走设备本机 speechSynthesis 读中文名兜底
// （音文同源：名字取 characters.ts 的 nameZh）。文档见 docs/character-voice.md「运行时接入 · 降级」。
import { CHARACTERS } from '../characters';
import type { CharVoiceKind } from './char-voice-types';

export type { CharVoiceKind } from './char-voice-types';
export { sameVoiceFamily } from './char-voice-types';

let utter: SpeechSynthesisUtterance | undefined;

export function hasVoice(_id: string, _kind: CharVoiceKind): boolean {
  return false;
}

export function stopAll(): void {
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
  if (opts?.muted || kind !== 'name') return false;
  const ch = (CHARACTERS as Record<string, { nameZh?: string }>)[id]?.nameZh;
  if (!ch) return false;
  try {
    const g = window as unknown as { speechSynthesis?: SpeechSynthesis; SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance };
    if (!g.speechSynthesis || typeof g.speechSynthesis.speak !== 'function' || !g.SpeechSynthesisUtterance) return false;
    stopAll();
    const u = new g.SpeechSynthesisUtterance(ch);
    u.lang = 'zh-CN';
    utter = u;
    g.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}

export function preload(_ids: string[], _kinds?: CharVoiceKind[]): void {
  /* 精简版无内嵌音频，无需预载 */
}

/** 图鉴/收藏室/选人点击的名字朗读：精简版走 speechSynthesis 兜底。 */
export function speakName(id: string, mutedOrOff: boolean): boolean {
  return speak(id, 'name', { muted: mutedOrOff });
}
