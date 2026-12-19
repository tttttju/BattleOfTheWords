import { describe, expect, it, vi } from 'vitest';
import { ListeningQueue, readLocalWord } from '../src/audio/listening';
import { setSpeechDuckHandler, speakEnglish, stopSpeaking } from '../src/audio/speech';

describe('共用扬声器', () => {
  it('依次首播，新题先于重听，丢弃重复和过期请求', () => {
    const played: string[] = [];
    let end: (ok: boolean) => void = () => {};
    const cancel = vi.fn();
    const queue = new ListeningQueue((word, finish) => {
      played.push(word);
      end = finish;
      return cancel;
    });
    const finish = vi.fn();
    const add = (id: number, replay: boolean) => queue.add({ id, replay, word: String(id), start() {}, finish });
    add(1, false);
    add(2, true);
    add(2, true);
    add(3, false);
    end(true);
    expect(played).toEqual(['1', '3']);
    const stale = end;
    queue.remove(3);
    expect(played).toEqual(['1', '3', '2']);
    stale(true);
    expect(finish).toHaveBeenCalledTimes(1);
    queue.remove();
    end(true);
    expect(cancel).toHaveBeenCalledTimes(2);
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('取消试听后，音乐和音效仍为正在播放的点读让位', () => {
    const clips: MockAudio[] = [];
    class MockAudio {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor() { clips.push(this); }
      play() { return Promise.resolve(); }
      pause() {}
    }
    const duck = vi.fn();
    const finish = vi.fn();
    vi.stubGlobal('Audio', MockAudio);
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    setSpeechDuckHandler(duck);
    try {
      const cancel = readLocalWord('school', finish);
      expect(speakEnglish('picture')).toBe(true);
      expect(duck.mock.calls).toEqual([[true]]);

      cancel();
      cancel();
      expect(finish).not.toHaveBeenCalled();
      expect(duck.mock.calls).toEqual([[true]]);

      clips[1].onended?.();
      expect(duck.mock.calls).toEqual([[true], [false]]);

      readLocalWord('school', finish);
      clips[2].onerror?.();
      expect(finish).toHaveBeenCalledWith(false);
      expect(duck.mock.calls).toEqual([[true], [false], [true], [false]]);
    } finally {
      for (const clip of clips) clip.onended?.();
      stopSpeaking();
      setSpeechDuckHandler(null);
      vi.unstubAllGlobals();
    }
  });
});
