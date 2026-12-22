import { describe, expect, it } from 'vitest';
import { createAudio } from '../src/audio/audio';
import { setSpeechDuckHandler, speakEnglish, stopSpeaking } from '../src/audio/speech';
import { SYNTH_LOOP_STEPS, SYNTH_SCENE_BPM } from '../src/audio/bgm-tracks';
import { HAS_BUNDLED_BGM, BGM_CLIPS } from '../src/audio/bgm-clips';
import { buildFfmpegArgs, resolveOutputFormat, validateManifest } from '../scripts/audio/build-bgm.mjs';
import manifest from '../production/audio/manifest.json';

describe('AI 离线配乐与动态混音（高品质升级）', () => {
  it('无浏览器音频时五场景/强度/短乐句/低特效接口安全无副作用', () => {
    const audio = createAudio();
    expect(() => audio.startBgm('lobby')).not.toThrow();
    expect(() => audio.startBgm('battle')).not.toThrow();
    expect(() => audio.startBgm('boss')).not.toThrow();
    expect(() => audio.startBgm('study')).not.toThrow();
    expect(() => audio.startBgm('explore')).not.toThrow();
    expect(() => audio.startBgm()).not.toThrow();
    expect(() => audio.setBgmLayer('intense')).not.toThrow();
    expect(() => audio.setBgmLayer('normal')).not.toThrow();
    expect(() => audio.setBgmIntensity(6)).not.toThrow();
    expect(() => audio.playStinger('win')).not.toThrow();
    expect(() => audio.playStinger('lose')).not.toThrow();
    expect(() => audio.setLowFx(true)).not.toThrow();
    expect(() => audio.stopBgm()).not.toThrow();
    expect(audio.getBgmLayer()).toBe('normal');
    expect(audio.isBgmDucked()).toBe(false);
    expect(audio.getSourceKind('bgm')).toBe(HAS_BUNDLED_BGM && BGM_CLIPS.scenes.lobby ? 'bundled' : 'synth');
  });

  it('五场景 16 小节合成配置齐全，完整版/精简版均提供场景、变奏与短乐句映射契约', () => {
    expect(Object.keys(SYNTH_SCENE_BPM).sort()).toEqual(['battle', 'boss', 'explore', 'lobby', 'study']);
    expect(SYNTH_LOOP_STEPS).toBe(16 * 16);
    expect(BGM_CLIPS).toHaveProperty('scenes');
    expect(BGM_CLIPS).toHaveProperty('variants');
    expect(BGM_CLIPS).toHaveProperty('stingers');
    expect(typeof HAS_BUNDLED_BGM).toBe('boolean');
  });

  it('production/audio/manifest.json 校验通过，默认产出 44.1kHz 立体声 128k M4A 与余韵回卷循环参数', () => {
    const res = validateManifest(manifest);
    expect(res.errors).toEqual([]);
    expect(manifest.tracks).toHaveLength(8);
    const lobby = manifest.tracks.find((t: any) => t.slot === 'bgm-lobby');
    expect(resolveOutputFormat(lobby, manifest.defaults)).toBe('m4a');
    const sceneArgs = buildFfmpegArgs(lobby, '/tmp/raw.wav', '/tmp/out.m4a', manifest.defaults);
    const filter = sceneArgs[sceneArgs.indexOf('-filter_complex') + 1];
    expect(filter).toContain('amix=inputs=2:duration=first:dropout_transition=0:normalize=0');
    expect(filter).toContain('loudnorm=I=-22');
    expect(sceneArgs).toContain('aac');
    expect(sceneArgs).toContain('128k');
    expect(sceneArgs).toContain('44100');
    expect(sceneArgs[sceneArgs.indexOf('-ac') + 1]).toBe('2');

    // 决胜变奏轨与首领战场景均通过校验（首领战走余韵回卷，决胜变奏走交叉淡化）
    const boss = manifest.tracks.find((t: any) => t.slot === 'bgm-boss');
    const bossArgs = buildFfmpegArgs(boss, '/tmp/raw.wav', '/tmp/out.m4a', manifest.defaults);
    expect(bossArgs[bossArgs.indexOf('-filter_complex') + 1]).toContain('amix=inputs=2');
    const intense = manifest.tracks.find((t: any) => t.slot === 'bgm-battle-intense');
    expect(intense?.kind).toBe('variant');
    const intenseArgs = buildFfmpegArgs(intense, '/tmp/raw.wav', '/tmp/out.m4a', manifest.defaults);
    expect(intenseArgs[intenseArgs.indexOf('-filter_complex') + 1]).toContain('acrossfade');

    // 兼容模式：crossfade + mp3
    const legacyArgs = buildFfmpegArgs(
      { ...lobby, loopMode: 'crossfade', format: 'mp3' },
      '/tmp/raw.wav',
      '/tmp/out.mp3',
      { ...manifest.defaults, sampleRate: 32000, bitrate: '48k', channels: 1 },
    );
    expect(legacyArgs[legacyArgs.indexOf('-filter_complex') + 1]).toContain('[tail2][body2]acrossfade=d=0.04');
    expect(legacyArgs).toContain('libmp3lame');

    const stinger = manifest.tracks.find((t: any) => t.slot === 'stinger-win');
    const stArgs = buildFfmpegArgs(stinger, '/tmp/raw.wav', '/tmp/out.m4a', manifest.defaults);
    const stFilter = stArgs[stArgs.indexOf('-filter_complex') + 1];
    expect(stFilter).not.toContain('amix');
    expect(stFilter).not.toContain('acrossfade');
    expect(stFilter).toContain('loudnorm=I=-16');

    expect(validateManifest({ version: 1, tracks: [{ slot: 'bad', kind: 'scene', scene: 'x' }] }).errors.length).toBeGreaterThan(0);
    // crossfade 片段过短应被拦截
    expect(validateManifest({
      version: 1,
      defaults: { loopMode: 'crossfade', fadeMs: 40 },
      tracks: [{ slot: 'bgm-lobby', kind: 'scene', scene: 'lobby', source: 'raw/a.wav', start: 0, end: 0.1, bpm: 96, targetLufs: -22 }],
    }).errors.length).toBeGreaterThan(0);
    // tail-wrap 片段短于余韵回卷时长应被拦截
    expect(validateManifest({
      version: 1,
      defaults: { loopMode: 'tail-wrap', tailMs: 1500 },
      tracks: [{ slot: 'bgm-lobby', kind: 'scene', scene: 'lobby', source: 'raw/a.wav', start: 0, end: 1.0, bpm: 96, targetLufs: -22 }],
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
