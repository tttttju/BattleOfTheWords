import { afterEach, describe, expect, it, vi } from 'vitest';
import { EDITION_FLAGS, EDITION_IDS, resolveEdition } from '../config/editions.mjs';
import { shouldShowPortraitGuard } from '../src/core/platform/portrait-guard';
import { speakEnglish, stopSpeaking } from '../src/audio/speech';

describe('editions & compile flags', () => {
  it('resolves all known editions and defaults to full', () => {
    expect(EDITION_IDS).toEqual(['full', 'social', 'family', 'classroom', 'core']);
    expect(resolveEdition(undefined)).toEqual({ id: 'full', flags: EDITION_FLAGS.full });
    expect(resolveEdition('  SOCIAL ')).toEqual({ id: 'social', flags: EDITION_FLAGS.social });
    expect(() => resolveEdition('unknown-pack')).toThrow(/未知的构建版本/);
  });

  it('social edition enables L3 1-5 and disables coloring, camp, 3d, teacherTools', () => {
    const { flags } = resolveEdition('social');
    expect(flags).toEqual({
      coop: true,
      advRules: true,
      expedition: true,
      rosterExtra: true,
      collection: true,
      coloring: false,
      camp: false,
      stage3d: false,
      teacherTools: false,
    });
  });

  it('core edition disables all L3/L4 modules', () => {
    const { flags } = resolveEdition('core');
    expect(Object.values(flags).every((v) => v === false)).toBe(true);
  });
});

describe('portrait orientation guard', () => {
  it('shows only on narrow portrait screens until dismissed', () => {
    expect(shouldShowPortraitGuard(390, 844, false)).toBe(true);
    expect(shouldShowPortraitGuard(375, 667, false)).toBe(true);
    expect(shouldShowPortraitGuard(390, 844, true)).toBe(false);
  });

  it('stays hidden on landscape phones, tablets, desktops, and invalid sizes', () => {
    expect(shouldShowPortraitGuard(844, 390, false)).toBe(false);
    expect(shouldShowPortraitGuard(1024, 768, false)).toBe(false);
    expect(shouldShowPortraitGuard(1366, 768, false)).toBe(false);
    expect(shouldShowPortraitGuard(1920, 1080, false)).toBe(false);
    expect(shouldShowPortraitGuard(900, 1200, false)).toBe(false);
    expect(shouldShowPortraitGuard(0, 800, false)).toBe(false);
  });
});

describe('speakEnglish offline clip fallback', () => {
  const origWindow = (globalThis as any).window;
  const origAudio = (globalThis as any).Audio;

  afterEach(() => {
    stopSpeaking();
    (globalThis as any).window = origWindow;
    (globalThis as any).Audio = origAudio;
  });

  it('falls back to speechSynthesis when built-in word clip fails to play (e.g. offline hosted)', () => {
    const spoken: string[] = [];
    class FakeUtterance {
      text: string;
      lang = '';
      rate = 1;
      voice: any = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(t: string) {
        this.text = t;
      }
    }
    const synth = {
      speak: vi.fn((u: FakeUtterance) => {
        spoken.push(u.text);
        u.onend?.();
      }),
      cancel: vi.fn(),
      getVoices: () => [{ lang: 'en-US', name: 'US' }],
    };
    (globalThis as any).window = {
      setTimeout,
      clearTimeout,
      speechSynthesis: synth,
      SpeechSynthesisUtterance: FakeUtterance,
    };
    class FailingAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      play() {
        return Promise.reject(new Error('offline miss'));
      }
      pause() {}
    }
    (globalThis as any).Audio = FailingAudio;

    const started = speakEnglish('apple', false);
    expect(started).toBe(true);
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        expect(spoken).toEqual(['apple']);
        resolve();
      }, 20);
    });
  });
});
