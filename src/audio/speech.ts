import { playWordClip as playLocal } from './clip-player';
/** 浏览器离线英文点读（基于 window.speechSynthesis，无联网依赖，不支持时静默降级）。 */

import { playWordClip, wordClip } from './word-clips';
import { track } from '../core/analytics/metrics';

let reportedAudio = false;
let stopClip: (() => void) | undefined;
let duckHandler: ((ducked: boolean) => void) | null = null;
let activeSpeech = 0;
let releasePointRead: (() => void) | undefined;
let speakGen = 0;
let duckTimer = 0;

export function setSpeechDuckHandler(fn: ((ducked: boolean) => void) | null): void {
  duckHandler = fn;
}

function clearDuckTimer(): void {
  if (duckTimer) {
    try { window.clearTimeout(duckTimer); } catch { /* ignore */ }
    duckTimer = 0;
  }
}

function notifySpeechDuck(next: boolean): void {
  if (duckHandler) {
    try { duckHandler(next); } catch { /* ignore */ }
  }
}

export function beginSpeechDuck(): () => void {
  activeSpeech += 1;
  if (activeSpeech === 1) notifySpeechDuck(true);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeSpeech -= 1;
    if (activeSpeech === 0) notifySpeechDuck(false);
  };
}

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

export function pickChineseVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  let fallback: SpeechSynthesisVoice | null = null;
  for (let i = 0; i < voices.length; i++) {
    const v = voices[i];
    const lang = (v.lang || '').toLowerCase();
    if (lang === 'zh-cn' || lang === 'zh_cn') return v;
    if (!fallback && lang.indexOf('zh') === 0) fallback = v;
  }
  return fallback;
}

/** 将数学与常见题干符号转成自然中文读法，便于低年级孩子听懂题目。 */
export function normalizeChineseSpeech(text: string): string {
  return (text || '')
    .replace(/×/g, '乘')
    .replace(/÷/g, '除以')
    .replace(/[+＋]/g, '加')
    .replace(/[−－]/g, '减')
    .replace(/(\d)\s*-\s*(\d)/g, '$1减$2')
    .replace(/[=＝]/g, '等于')
    .replace(/_{2,}|（\s*）|\(\s*\)/g, '括号')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canSpeakChinese(): boolean {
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

export function speakChinese(text: string, muted = false, clip?: string): boolean {
  const spoken = normalizeChineseSpeech(text);
  if (!spoken || muted || (!clip && !canSpeakChinese())) return false;
  stopSpeaking();
  const my = ++speakGen;
  const release = beginSpeechDuck();
  releasePointRead = release;
  const finish = () => {
    if (speakGen !== my) return;
    clearDuckTimer();
    release();
    releasePointRead = undefined;
  };
  if (clip) {
    stopClip = playLocal(clip, ok => {
      if (my !== speakGen) return;
      stopClip = undefined;
      finish();
      if (!ok) speakChinese(text, muted);
    });
    return true;
  }
  try {
    const g = window;
    const synth = g.speechSynthesis as SpeechSynthesis;
    const utter = new g.SpeechSynthesisUtterance(spoken) as SpeechSynthesisUtterance;
    utter.lang = 'zh-CN';
    utter.rate = 0.94;
    utter.onend = finish;
    utter.onerror = finish;
    if (typeof synth.getVoices === 'function') {
      const voice = pickChineseVoice(synth.getVoices() || []);
      if (voice) utter.voice = voice;
    }
    duckTimer = window.setTimeout(finish, 8000);
    synth.speak(utter);
    return true;
  } catch {
    finish();
    return false;
  }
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
  const my = ++speakGen;
  const release = beginSpeechDuck();
  releasePointRead = release;
  const finish = () => {
    if (speakGen !== my) return;
    clearDuckTimer();
    release();
    releasePointRead = undefined;
  };
  const speakSynth = (): boolean => {
    try {
      const g = window;
      if (!g || !g.speechSynthesis || typeof g.speechSynthesis.speak !== 'function' || typeof g.SpeechSynthesisUtterance !== 'function') {
        finish();
        return false;
      }
      const synth = g.speechSynthesis as SpeechSynthesis;
      const utter = new g.SpeechSynthesisUtterance(clean) as SpeechSynthesisUtterance;
      utter.lang = 'en-US';
      utter.rate = 0.92;
      utter.onend = finish;
      utter.onerror = finish;
      if (typeof synth.getVoices === 'function') {
        const voice = pickEnglishVoice(synth.getVoices() || []);
        if (voice) utter.voice = voice;
      }
      duckTimer = window.setTimeout(finish, 6000);
      synth.speak(utter);
      return true;
    } catch {
      finish();
      return false;
    }
  };
  if (clip) {
    stopClip = playWordClip(clip, ok => {
      if (my !== speakGen) return;
      stopClip = undefined;
      if (ok) {
        finish();
      } else {
        // 托管版断网遇到未缓存 MP3 时，平滑回退到本机英文语音。
        speakSynth();
      }
    });
    return true;
  }
  return speakSynth();
}

export function stopSpeaking(): void {
  speakGen += 1;
  clearDuckTimer();
  stopClip?.();
  stopClip = undefined;
  releasePointRead?.();
  releasePointRead = undefined;
  if (!canSpeak()) return;
  try {
    const synth = (window).speechSynthesis as SpeechSynthesis;
    if (typeof synth.cancel === 'function') synth.cancel();
  } catch {
    // ignore
  }
}
