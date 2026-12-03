import { describe, expect, it } from 'vitest';
import { pickEnglishVoice, speakEnglish } from '../src/audio/speech';

describe('speech helper', () => {
  it('prefers en-US voice and falls back to any English voice', () => {
    const voices = [
      { lang: 'zh-CN', name: 'zh' },
      { lang: 'en-GB', name: 'gb' },
      { lang: 'en-US', name: 'us' },
    ] as SpeechSynthesisVoice[];
    expect(pickEnglishVoice(voices)?.name).toBe('us');
    expect(pickEnglishVoice(voices.slice(0, 2))?.name).toBe('gb');
    expect(pickEnglishVoice([voices[0]])).toBeNull();
  });

  it('returns false cleanly when muted or text is empty', () => {
    expect(speakEnglish('', false)).toBe(false);
    expect(speakEnglish('apple', true)).toBe(false);
  });
});
