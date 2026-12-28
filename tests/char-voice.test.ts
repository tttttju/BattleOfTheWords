import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

// 角色语音单通道运行时门禁（docs/character-voice.md「验收与门禁」）：
// 抢占顺序、name 连点重播、其余槽同 id 忽略、muted 静默、缺文件不抛错、lite 空实现。
// Audio 用可观测的假实现替换：记录 play/pause/volume/playbackRate。
class FakeAudio {
  static instances: FakeAudio[] = [];
  src: string;
  volume = 1;
  playbackRate = 1;
  paused = true;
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

let cachedMod: typeof import('../src/audio/char-voice');
const mod = async () => cachedMod || (cachedMod = await import('../src/audio/char-voice'));

beforeAll(async () => {
  // 224 条角色语音资产首次 import.meta.glob 加载较慢，在测试前预热避免首条用例触发 5s 超时及跨用例竞态。
  cachedMod = await import('../src/audio/char-voice');
}, 30000);

beforeEach(() => {
  (globalThis as unknown as { Audio: unknown }).Audio = FakeAudio;
  (globalThis as unknown as { window: unknown }).window = {
    setTimeout: (fn: () => void) => 0,
    clearTimeout: () => undefined,
    setInterval: () => 0,
    clearInterval: () => undefined,
  };
  FakeAudio.instances = [];
  cachedMod.stopAll();
});

afterEach(() => {
  cachedMod.stopAll();
  delete (globalThis as unknown as { Audio?: unknown }).Audio;
  delete (globalThis as unknown as { window?: unknown }).window;
});

describe('char-voice 单通道与抢占', () => {
  it('有资产才播放：缺文件静默返回 false，不抛错', async () => {
    const v = await mod();
    expect(v.speak('nonexistent', 'name')).toBe(false);
    expect(v.speak('blaze', 'name')).toBe(true);
    expect(FakeAudio.instances).toHaveLength(1);
    expect(FakeAudio.instances[0].src).toContain('blaze-name.mp3');
  });

  it('muted 静默', async () => {
    const v = await mod();
    expect(v.speak('blaze', 'call', { muted: true })).toBe(false);
    expect(FakeAudio.instances).toHaveLength(0);
  });

  it('name 同 id 连点重播，其余槽同 id 在播忽略', async () => {
    const v = await mod();
    expect(v.speak('blaze', 'name')).toBe(true);
    expect(v.speak('blaze', 'name')).toBe(true); // 重头播：新建实例
    expect(FakeAudio.instances.filter(a => a.src.includes('blaze-name'))).toHaveLength(2);

    expect(v.speak('pixiu', 'call')).toBe(false); // call < name：低优先级不抢占（方案：跨槽高优先级抢占）
    const calls = FakeAudio.instances.filter(a => a.src.includes('pixiu-call'));
    expect(calls).toHaveLength(0);
  });

  it('跨槽抢占 super > name > call > end，低优先级不抢占', async () => {
    const v = await mod();
    expect(v.speak('blaze', 'end')).toBe(true);
    expect(v.speak('blaze', 'call')).toBe(true); // call > end，抢占
    expect(v.speak('blaze', 'name')).toBe(true); // name > call，抢占
    expect(v.speak('blaze', 'call')).toBe(false); // call < name，不抢占
    expect(v.speak('blaze', 'super')).toBe(true); // super 最高，抢占
    expect(FakeAudio.instances.filter(a => a.src.includes('blaze-super'))).toHaveLength(1);
    expect(v.speak('blaze', 'name')).toBe(false);
    expect(v.speak('frost', 'end')).toBe(false);
  });

  it('同族撞声：rate 生效且关闭音高保持', async () => {
    const v = await mod();
    expect(v.speak('frost', 'call', { rate: 1.06 })).toBe(true);
    const el = FakeAudio.instances[0];
    expect(el.playbackRate).toBe(1.06);
    expect((el as unknown as { preservesPitch: boolean }).preservesPitch).toBe(false);
  });

  it('preload 只建实例触发缓存，不播放', async () => {
    const v = await mod();
    v.preload(['blaze', 'frost']);
    expect(FakeAudio.instances).toHaveLength(4); // 2 位 × name+call
    expect(FakeAudio.instances.every(a => a.playCount === 0)).toBe(true);
  });

  it('槽位常量与方案一致', async () => {
    const t = await import('../src/audio/char-voice-types');
    expect(t.CHAR_VOICE_PRIORITY).toEqual({ super: 5, name: 4, call: 3, end: 2 });
    expect(t.CHAR_VOICE_CAP).toEqual({ name: 0.8, call: 1.8, super: 1.15, end: 1.6 });
  });

  it('音色族覆盖全部内建角色，无遗漏无多余（同族撞声判定依赖）', async () => {
    const t = await import('../src/audio/char-voice-types');
    const { CHARACTERS } = await import('../src/characters');
    expect(Object.keys(t.CHAR_VOICE_FAMILY).sort()).toEqual(Object.keys(CHARACTERS).sort());
    expect(t.sameVoiceFamily('blaze', 'volt')).toBe(true);
    expect(t.sameVoiceFamily('blaze', 'frost')).toBe(false);
    expect(t.sameVoiceFamily('blaze', 'nonexistent')).toBe(false);
  });
});

describe('char-voice lite 空实现', () => {
  it('台词槽静默，name 走 speechSynthesis 兜底，缺浏览器 API 不抛错', async () => {
    const lite = await import('../src/audio/char-voice.lite');
    expect(lite.hasVoice('blaze', 'super')).toBe(false);
    expect(lite.speak('blaze', 'super')).toBe(false);
    expect(lite.speak('blaze', 'name')).toBe(false); // 无 speechSynthesis 环境：静默
    expect(lite.preload(['blaze'])).toBeUndefined();
    expect(lite.speakName('blaze', true)).toBe(false);
  });
});
