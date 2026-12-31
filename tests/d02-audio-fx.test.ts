import { describe, expect, it } from 'vitest';
import { createAudio } from '../src/audio/audio';
import { parseSettings } from '../src/core/platform/storage';

describe('分层音乐、听力避让与低特效模式（D02）', () => {
  it('createAudio 支持分层切换与听力避让状态管理且在无浏览器音频时不抛错', () => {
    const audio = createAudio();
    expect(audio.getBgmLayer()).toBe('normal');
    expect(audio.isBgmDucked()).toBe(false);

    audio.setBgmLayer('boss');
    expect(audio.getBgmLayer()).toBe('boss');
    audio.setBgmLayer('intense');
    expect(audio.getBgmLayer()).toBe('intense');
    audio.setBgmLayer('normal');
    expect(audio.getBgmLayer()).toBe('normal');

    audio.setBgmDuck(true);
    expect(audio.isBgmDucked()).toBe(true);
    audio.setBgmDuck(false);
    expect(audio.isBgmDucked()).toBe(false);
  });

  it('Settings 正确解析并持久化 lowFx 开关，旧存档默认关闭', () => {
    expect(parseSettings(null).lowFx).toBe(false);
    expect(parseSettings(JSON.stringify({ lowFx: true })).lowFx).toBe(true);
    expect(parseSettings(JSON.stringify({ lowFx: 'yes' })).lowFx).toBe(false);
  });

  it('Settings 正确解析并兼容旧存档的 nightQuiet 开关（默认 false）', () => {
    expect(parseSettings(null).nightQuiet).toBe(false);
    expect(parseSettings(JSON.stringify({})).nightQuiet).toBe(false);
    expect(parseSettings(JSON.stringify({ nightQuiet: true })).nightQuiet).toBe(true);
    expect(parseSettings(JSON.stringify({ nightQuiet: 'on' })).nightQuiet).toBe(false);
  });

  it('夜间轻音模式压低 BGM(20%) 与 SFX(35%) 增益，且与 speechDuck 平滑协同', () => {
    const prevWin = (globalThis as any).window;
    const createdGains: Array<{ gain: { value: number; rampedTo: number[]; setValueAtTime: any; linearRampToValueAtTime: any; cancelScheduledValues: any }; connect: any }> = [];
    class FakeAudioContext {
      currentTime = 0;
      sampleRate = 44100;
      state = 'running';
      destination = {};
      createGain() {
        const rampedTo: number[] = [];
        const param = {
          value: 1,
          rampedTo,
          setValueAtTime(v: number) { param.value = v; },
          linearRampToValueAtTime(v: number) { param.value = v; rampedTo.push(v); },
          cancelScheduledValues() {},
        };
        const node = { gain: param, connect() {}, disconnect() {} };
        createdGains.push(node);
        return node;
      }
      createDynamicsCompressor() {
        const p = { setValueAtTime() {} };
        return { threshold: p, knee: p, ratio: p, attack: p, release: p, connect() {} };
      }
      createBiquadFilter() {
        const p = { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
        return { type: '', frequency: p, gain: p, connect() {} };
      }
      createDelay() {
        const p = { setValueAtTime() {} };
        return { delayTime: p, connect() {} };
      }
      createBuffer(_c: number, len: number) {
        const arr = new Float32Array(len);
        return { getChannelData: () => arr };
      }
      createOscillator() {
        const p = { setValueAtTime() {}, exponentialRampToValueAtTime() {} };
        return { type: 'sine', frequency: p, connect() {}, start() {}, stop() {} };
      }
      createBufferSource() {
        const p = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} };
        return { buffer: null, loop: false, playbackRate: p, connect() {}, start() {}, stop() {}, disconnect() {} };
      }
      decodeAudioData(_b: ArrayBuffer, _ok: any, fail: any) { fail(); }
    }
    (globalThis as any).window = {
      AudioContext: FakeAudioContext,
      setTimeout: (fn: () => void, ms: number) => globalThis.setTimeout(fn, ms),
      clearTimeout: (id: any) => globalThis.clearTimeout(id),
      setInterval: (fn: () => void, ms: number) => globalThis.setInterval(fn, ms),
      clearInterval: (id: any) => globalThis.clearInterval(id),
    };
    try {
      const audio = createAudio();
      expect(audio.isNightQuiet()).toBe(false);
      audio.unlock();
      // createdGains order in buildGraph: [0]=master, [1]=sfxGain, [2]=bgmGain
      const sfxGain = createdGains[1];
      const bgmGain = createdGains[2];
      expect(sfxGain.gain.value).toBeCloseTo(0.8, 4);
      expect(bgmGain.gain.value).toBeCloseTo(0.32, 4);

      audio.startBgm('lobby');
      audio.setNightQuiet(true);
      expect(audio.isNightQuiet()).toBe(true);
      expect(bgmGain.gain.value).toBeCloseTo(0.32 * 0.2, 4);
      expect(sfxGain.gain.value).toBeCloseTo(0.8 * 0.35, 4);

      // 朗读避让期间进一步压低，朗读结束后恢复到夜间轻音（而非白天的满音量）
      audio.setBgmDuck(true, 'speech');
      expect(bgmGain.gain.value).toBeCloseTo(0.32 * 0.07, 4);
      expect(sfxGain.gain.value).toBeCloseTo(0.8 * 0.08, 4);

      audio.setBgmDuck(false, 'speech');
      expect(bgmGain.gain.value).toBeCloseTo(0.32 * 0.2, 4);
      expect(sfxGain.gain.value).toBeCloseTo(0.8 * 0.35, 4);

      // 关闭夜间轻音恢复正常音量
      audio.setNightQuiet(false);
      expect(audio.isNightQuiet()).toBe(false);
      expect(bgmGain.gain.value).toBeCloseTo(0.32, 4);
      expect(sfxGain.gain.value).toBeCloseTo(0.8, 4);
      audio.stopBgm();
    } finally {
      (globalThis as any).window = prevWin;
    }
  });
});
