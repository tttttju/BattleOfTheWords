/** 浏览器离线英文点读（基于 window.speechSynthesis，无联网依赖，不支持时静默降级）。 */

export function canSpeak(): boolean {
  try {
    const g = globalThis as any;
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
  if (!clean || muted || !canSpeak()) return false;
  try {
    const g = globalThis as any;
    const synth = g.speechSynthesis as SpeechSynthesis;
    if (typeof synth.cancel === 'function') synth.cancel();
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
  if (!canSpeak()) return;
  try {
    const synth = (globalThis as any).speechSynthesis as SpeechSynthesis;
    if (typeof synth.cancel === 'function') synth.cancel();
  } catch {
    // ignore
  }
}
