import { describe, expect, it } from 'vitest';
import {
  normalizeChineseSpeech,
  pickChineseVoice,
  pickEnglishVoice,
  speakChinese,
  speakEnglish,
} from '../src/audio/speech';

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

  it('prefers zh-CN voice and normalizes math symbols for Chinese speech', () => {
    const voices = [
      { lang: 'en-US', name: 'en' },
      { lang: 'zh-TW', name: 'tw' },
      { lang: 'zh-CN', name: 'cn' },
    ] as SpeechSynthesisVoice[];
    expect(pickChineseVoice(voices)?.name).toBe('cn');
    expect(pickChineseVoice(voices.slice(0, 2))?.name).toBe('tw');
    expect(pickChineseVoice([voices[0]])).toBeNull();

    expect(normalizeChineseSpeech('3 + 5 = （ ）')).toBe('3 加 5 等于 括号');
    expect(normalizeChineseSpeech('8 - 2 × 3 ÷ 1')).toBe('8减2 乘 3 除以 1');
    expect(speakChinese('', false)).toBe(false);
    expect(speakChinese('现在几点了？', true)).toBe(false);
  });

  it('returns false cleanly when muted or text is empty', () => {
    expect(speakEnglish('', false)).toBe(false);
    expect(speakEnglish('apple', true)).toBe(false);
  });
});
