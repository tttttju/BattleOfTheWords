import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { POETS } from '../src/poets/catalog';

// 诗人专属预录配音运行时门禁：四槽 32 条内嵌 mp3 直接 <audio> 播放，完整版与精简版一致；
// 不再调用 speechSynthesis（避免清空或抢占听力题的本机朗读队列）。
const KINDS = ['name', 'call', 'super', 'end'] as const;

class FakeAudio {
  static instances: FakeAudio[] = [];
  src: string;
  volume = 1;
  paused = true;
  playbackRate = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playCount = 0;
  constructor(src: string) {
    this.src = src;
    FakeAudio.instances.push(this);
  }
  play() {
    this.paused = false;
    this.playCount += 1;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

function installGlobals() {
  const synth = {
    speakCalls: 0,
    cancelCalls: 0,
    getVoices: () => [{ lang: 'zh-CN', localService: true }],
    speak: () => { synth.speakCalls += 1; },
    cancel: () => { synth.cancelCalls += 1; },
  };
  (globalThis as unknown as { Audio: unknown }).Audio = FakeAudio;
  class FakeUtterance { constructor(public text: string) {} }
  (globalThis as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = FakeUtterance;
  (globalThis as unknown as { window: unknown }).window = {
    setTimeout: () => 0,
    clearTimeout: () => undefined,
    setInterval: () => 0,
    clearInterval: () => undefined,
    speechSynthesis: synth,
    SpeechSynthesisUtterance: FakeUtterance,
  };
  return synth;
}

function playingCount() {
  return FakeAudio.instances.filter(a => !a.paused).length;
}

describe('诗人专属预录配音运行时（完整版与精简版）', () => {
  let synth: ReturnType<typeof installGlobals>;
  let cachedCharVoice: typeof import('../src/audio/char-voice');
  let cachedLiteVoice: typeof import('../src/audio/char-voice.lite');
  beforeAll(async () => {
    // 224 条角色语音资产首次 import.meta.glob 加载较慢，在测试前预热避免触发 5s 默认超时。
    cachedCharVoice = await import('../src/audio/char-voice');
    cachedLiteVoice = await import('../src/audio/char-voice.lite');
  }, 30000);
  beforeEach(() => {
    FakeAudio.instances = [];
    synth = installGlobals();
  });
  afterEach(() => {
    delete (globalThis as unknown as { Audio?: unknown }).Audio;
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('poet-voice 四槽 32 条全部内嵌，直接播 mp3 且绝不调用 speechSynthesis', async () => {
    const pv = await import('../src/audio/poet-voice');
    for (const p of POETS) {
      for (const kind of KINDS) {
        expect(pv.hasPoetVoice(p.id, kind)).toBe(true);
        FakeAudio.instances = [];
        expect(pv.sayPoem(p.id, kind)).toBe(true);
        expect(FakeAudio.instances).toHaveLength(1);
        expect(FakeAudio.instances[0].src).toContain(p.id + '-' + kind);
      }
    }
    expect(pv.hasPoetVoice('blaze', 'super')).toBe(false);
    expect(pv.sayPoem('libai', 'unknown-slot')).toBe(false);
    expect(synth.speakCalls).toBe(0);
    expect(synth.cancelCalls).toBe(0);
  });

  it('同名重播重头播、大招抢占报名词、跨诗人互斥、静音与 stopPoem 清空', async () => {
    const pv = await import('../src/audio/poet-voice');
    expect(pv.sayPoem('libai', 'call')).toBe(true);
    const firstCall = FakeAudio.instances[0];
    expect(pv.sayPoem('libai', 'super')).toBe(true); // 大招打断开场报名词
    expect(firstCall.paused).toBe(true);
    expect(playingCount()).toBe(1);

    expect(pv.sayPoem('libai', 'super', false, 1.06)).toBe(true); // 变速参数可用
    expect(FakeAudio.instances[FakeAudio.instances.length - 1].playbackRate).toBe(1.06);

    expect(pv.sayPoem('libai', 'name')).toBe(true);
    const firstName = FakeAudio.instances[FakeAudio.instances.length - 1];
    expect(pv.sayPoem('libai', 'name')).toBe(true); // name 重播
    expect(firstName.paused).toBe(true);
    expect(playingCount()).toBe(1);

    expect(pv.sayPoem('dufu', 'end')).toBe(true); // 换诗人切换
    expect(playingCount()).toBe(1);
    expect(pv.sayPoem('libai', 'end', true)).toBe(false); // muted 拦截且不改动当前播放
    expect(pv.sayPoem('blaze', 'name')).toBe(false); // 非诗人不由 sayPoem 负责
    expect(playingCount()).toBe(1);

    pv.stopPoem();
    expect(playingCount()).toBe(0);
    expect(synth.cancelCalls).toBe(0);
  });

  it('完整版 char-voice：诗人四槽走预录 mp3，与老角色 mp3 双向互斥', async () => {
    const v = cachedCharVoice || await import('../src/audio/char-voice');
    for (const p of POETS) {
      for (const kind of KINDS) {
        expect(v.hasVoice(p.id, kind)).toBe(true);
        expect(v.speak(p.id, kind)).toBe(true);
        expect(playingCount()).toBe(1);
        v.stopAll();
      }
    }
    expect(v.speak('blaze', 'name')).toBe(true);
    const blazeName = FakeAudio.instances[FakeAudio.instances.length - 1];
    expect(v.speak('libai', 'super')).toBe(true); // 诗人大招停掉正在播的老角色语音
    expect(blazeName.paused).toBe(true);
    expect(playingCount()).toBe(1);
    const poetSuper = FakeAudio.instances[FakeAudio.instances.length - 1];
    expect(v.speak('blaze', 'super')).toBe(true); // 老角色大招停掉诗人音频
    expect(poetSuper.paused).toBe(true);
    expect(playingCount()).toBe(1);
    expect(v.speakName('sushi', false)).toBe(true); // speakName 入口同样播诗人预录 mp3
    expect(playingCount()).toBe(1);
    expect(v.speakName('sushi', true)).toBe(false);
    expect(synth.speakCalls).toBe(0);
    v.stopAll();
    expect(playingCount()).toBe(0);
  });

  it('精简版 char-voice.lite：诗人四槽 32 句内嵌播 mp3，非诗人仍走本机 speechSynthesis 兜底', async () => {
    const lite = cachedLiteVoice || await import('../src/audio/char-voice.lite');
    for (const p of POETS) {
      for (const kind of KINDS) {
        expect(lite.hasVoice(p.id, kind)).toBe(true);
        FakeAudio.instances = [];
        expect(lite.speak(p.id, kind)).toBe(true);
        expect(FakeAudio.instances).toHaveLength(1);
      }
    }
    expect(synth.speakCalls).toBe(0); // 诗人完全不碰 speechSynthesis
    expect(lite.hasVoice('blaze', 'name')).toBe(false);
    expect(lite.speakName('blaze', false)).toBe(true); // 老角色精简版行为不变
    expect(synth.speakCalls).toBe(1);
    expect(playingCount()).toBe(0); // 切老角色时诗人 mp3 已停
    expect(lite.speak('wangwei', 'super')).toBe(true); // 切回诗人也会停 speechSynthesis
    expect(synth.cancelCalls).toBeGreaterThanOrEqual(1);
    lite.stopAll();
  });
});
