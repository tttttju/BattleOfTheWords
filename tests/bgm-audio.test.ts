import { describe, expect, it } from 'vitest';
import { createAudio } from '../src/audio/audio';
import { setSpeechDuckHandler, speakEnglish, stopSpeaking } from '../src/audio/speech';
import { SYNTH_LOOP_STEPS, SYNTH_SCENE_BPM } from '../src/audio/bgm-tracks';
import { HAS_BUNDLED_BGM, BGM_CLIPS } from '../src/audio/bgm-clips';
import { buildFfmpegArgs, validateManifest } from '../scripts/audio/build-bgm.mjs';
import manifest from '../audio-work/manifest.json';

describe('AI 离线配乐与动态混音（M1/M2）', () => {
  it('无浏览器音频时新增场景/强度/短乐句/低特效接口安全无副作用', () => {
    const audio = createAudio();
    expect(() => audio.startBgm('lobby')).not.toThrow();
    expect(() => audio.startBgm('battle')).not.toThrow();
    expect(() => audio.startBgm('boss')).not.toThrow();
    expect(() => audio.startBgm('study')).not.toThrow();
    expect(() => audio.startBgm()).not.toThrow();
    expect(() => audio.setBgmIntensity(6)).not.toThrow();
    expect(() => audio.playStinger('win')).not.toThrow();
    expect(() => audio.playStinger('lose')).not.toThrow();
    expect(() => audio.setLowFx(true)).not.toThrow();
    expect(() => audio.stopBgm()).not.toThrow();
    expect(audio.getBgmLayer()).toBe('normal');
    expect(audio.isBgmDucked()).toBe(false);
    expect(audio.getSourceKind('bgm')).toBe(HAS_BUNDLED_BGM && BGM_CLIPS.scenes.lobby ? 'bundled' : 'synth');
  });

  it('四场景 16 小节合成配置齐全，完整版/精简版均提供背景音乐映射契约', () => {
    expect(Object.keys(SYNTH_SCENE_BPM).sort()).toEqual(['battle', 'boss', 'lobby', 'study']);
    expect(SYNTH_LOOP_STEPS).toBe(16 * 16);
    expect(BGM_CLIPS).toHaveProperty('scenes');
    expect(BGM_CLIPS).toHaveProperty('stingers');
    expect(typeof HAS_BUNDLED_BGM).toBe('boolean');
  });

  it('audio-work/manifest.json 校验通过，循环 BGM 与短乐句生成正确 ffmpeg 参数', () => {
    const res = validateManifest(manifest);
    expect(res.errors).toEqual([]);
    expect(manifest.tracks).toHaveLength(6);
    const lobby = manifest.tracks.find((t: any) => t.slot === 'bgm-lobby');
    const sceneArgs = buildFfmpegArgs(lobby, '/tmp/raw.wav', '/tmp/out.mp3', manifest.defaults);
    const filter = sceneArgs[sceneArgs.indexOf('-filter_complex') + 1];
    expect(filter).toContain('[tail2][body2]acrossfade=d=0.04');
    expect(filter).toContain('loudnorm=I=-22');
    expect(sceneArgs).toContain('libmp3lame');
    expect(sceneArgs).toContain('48k');
    expect(sceneArgs).toContain('32000');
    const stinger = manifest.tracks.find((t: any) => t.slot === 'stinger-win');
    const stArgs = buildFfmpegArgs(stinger, '/tmp/raw.wav', '/tmp/out.mp3', manifest.defaults);
    const stFilter = stArgs[stArgs.indexOf('-filter_complex') + 1];
    expect(stFilter).not.toContain('acrossfade');
    expect(stFilter).toContain('loudnorm=I=-16');
    expect(validateManifest({ version: 1, tracks: [{ slot: 'bad', kind: 'scene', scene: 'x' }] }).errors.length).toBeGreaterThan(0);
    // 场景素材长度 ≤ 3×fade（40ms×3=120ms）应被拦截，避免 acrossfade 尾部不足
    expect(validateManifest({
      version: 1,
      defaults: { fadeMs: 40 },
      tracks: [{ slot: 'bgm-lobby', kind: 'scene', scene: 'lobby', source: 'raw/a.wav', start: 0, end: 0.1, bpm: 96, targetLufs: -22 }],
    }).errors.length).toBeGreaterThan(0);
  });

  it('英文点读 speakEnglish 触发 BGM 避让并在结束或停止时恢复', () => {
    const prevWin = (globalThis as any).window;
    const states: boolean[] = [];
    let lastUtter: any = null;
    (globalThis as any).window = {
      setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms),
      clearTimeout: (id: any) => globalThis.clearTimeout(id),
      speechSynthesis: {
        speak(u: any) { lastUtter = u; },
        cancel() {},
        getVoices() { return []; },
      },
      SpeechSynthesisUtterance: class {
        text: string;
        lang = '';
        rate = 1;
        onend: (() => void) | null = null;
        onerror: (() => void) | null = null;
        constructor(t: string) { this.text = t; }
      },
    };
    setSpeechDuckHandler(d => states.push(d));
    try {
      // 使用不在内嵌词库中的英文词以走 speechSynthesis 分支
      expect(speakEnglish('zzznonexistentword', false)).toBe(true);
      expect(states).toEqual([true]);
      lastUtter?.onend?.();
      expect(states).toEqual([true, false]);

      expect(speakEnglish('zzznonexistentword', false)).toBe(true);
      expect(states).toEqual([true, false, true]);
      stopSpeaking();
      expect(states).toEqual([true, false, true, false]);
    } finally {
      setSpeechDuckHandler(null);
      (globalThis as any).window = prevWin;
    }
  });

  it('setBgmDuck 按 reason 独立维护，朗读与大招并发避让不会互相提前解除', () => {
    const audio = createAudio();
    expect(audio.isBgmDucked()).toBe(false);
    audio.setBgmDuck(true, 'speech');
    expect(audio.isBgmDucked()).toBe(true);
    audio.setBgmDuck(true, 'super');
    expect(audio.isBgmDucked()).toBe(true);
    // 朗读先结束，大招仍在持续，不能提前恢复满音量
    audio.setBgmDuck(false, 'speech');
    expect(audio.isBgmDucked()).toBe(true);
    // 大招也结束后恢复
    audio.setBgmDuck(false, 'super');
    expect(audio.isBgmDucked()).toBe(false);
  });
});
