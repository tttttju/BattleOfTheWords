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
});
