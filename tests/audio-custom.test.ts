import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearCustomClips,
  dataUrlToArrayBuffer,
  deleteCustomClip,
  loadAllCustomClips,
  resolveAudioSource,
  saveCustomClip,
} from '../src/audio/store';

describe('audio custom store and 3-layer resolution', () => {
  beforeEach(async () => {
    await clearCustomClips();
  });

  it('resolves priority as custom > bundled > synth', () => {
    expect(resolveAudioSource(true, true)).toBe('custom');
    expect(resolveAudioSource(true, false)).toBe('custom');
    expect(resolveAudioSource(false, true)).toBe('bundled');
    expect(resolveAudioSource(false, false)).toBe('synth');
  });

  it('decodes base64 audio data URLs offline without fetch', () => {
    // "HI!" in base64 is "SEkh"
    const buf = dataUrlToArrayBuffer('data:audio/mpeg;base64,SEkh');
    expect(buf).not.toBeNull();
    const bytes = new Uint8Array(buf!);
    expect(Array.from(bytes)).toEqual([72, 73, 33]);
    expect(dataUrlToArrayBuffer('not-a-data-url')).toBeNull();
  });

  it('saves, loads, deletes, and clears custom clips via fallback store', async () => {
    const sample = new Uint8Array([1, 2, 3, 4]).buffer;
    await saveCustomClip('correct', sample, 'yay.mp3');
    await saveCustomClip('bgm', new Uint8Array([9, 8]).buffer, 'loop.ogg');

    const loaded = await loadAllCustomClips();
    expect(loaded).toHaveLength(2);
    const correctClip = loaded.find((c) => c.slot === 'correct');
    expect(correctClip?.label).toBe('yay.mp3');
    expect(Array.from(new Uint8Array(correctClip!.data))).toEqual([1, 2, 3, 4]);

    await deleteCustomClip('correct');
    const afterDelete = await loadAllCustomClips();
    expect(afterDelete.map((c) => c.slot)).toEqual(['bgm']);

    await clearCustomClips();
    expect(await loadAllCustomClips()).toEqual([]);
  });
});
