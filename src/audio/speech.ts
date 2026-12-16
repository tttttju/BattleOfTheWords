/** 浏览器离线英文点读（基于 window.speechSynthesis，无联网依赖，不支持时静默降级）。 */

import { playWordClip, wordClip } from './word-clips';
import { track } from '../core/metrics';

let reportedAudio = false;

let stopClip: (() => void) | undefined;

export function canSpeak(word?: string): boolean {
  if (word && wordClip(word)) return true;
  try {
    const g = window;
    return Boolean(
      g &&
        g.speechSynthesis &&
        typeof g.speechSynthesis.speak === 'function' &&
        typeof g.SpeechSynthesisUtterance === 'function',
    );
  } catch {
    return false;
  }
}

export function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  let fallback: SpeechSynthesisVoice | null = null;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    const lang = (v.lang || '').toLowerCase();
    if (lang === 'en-us' || lang === 'en_us') return v;
    if (!fallback && lang.indexOf('en') === 0) fallback = v;
  }
  return fallback;
}

export function speakEnglish(text: string, muted = false): boolean {
  const clean = (text || '').trim();
  if (!clean || muted) return false;
  const clip = wordClip(clean);
  if (!reportedAudio) {
    reportedAudio = true;
    let synthOk = false;
    try {
      const g = window;
      synthOk = Boolean(g && g.speechSynthesis && typeof g.speechSynthesis.speak === 'function' && typeof g.SpeechSynthesisUtterance === 'function');
    } catch {
      synthOk = false;
    }
    track({ e: 'audio', speech: clip || synthOk ? 'ok' : 'none', clip: clip ? 'hit' : 'miss' });
  }
  if (!canSpeak(clean)) return false;
  stopSpeaking();
  if (clip) {
    stopClip = playWordClip(clip, () => { stopClip = undefined; });
    return true;
  }
  try {
    const g = window;
    const synth = g.speechSynthesis as SpeechSynthesis;
    const utter = new g.SpeechSynthesisUtterance(clean) as SpeechSynthesisUtterance;
    utter.lang = 'en-US';
    utter.rate = 0.92;
    if (typeof synth.getVoices === 'function') {
      const voice = pickEnglishVoice(synth.getVoices() || []);
      if (voice) utter.voice = voice;
    }
    synth.speak(utter);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  stopClip?.();
  stopClip = undefined;
  if (!canSpeak()) return;
  try {
    const synth = (window).speechSynthesis as SpeechSynthesis;
    if (typeof synth.cancel === 'function') synth.cancel();
  } catch {
    // ignore
  }
}
