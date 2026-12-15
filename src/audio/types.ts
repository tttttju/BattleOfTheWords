// 音效接口契约（主控维护）。实现见 audio.ts，全部用 Web Audio 现场合成，不加载外部文件。

export type SfxName =
  | 'tap' // 普通按钮点击
  | 'select' // 作答点下去的瞬间
  | 'correct' // 答对提示音（清脆上扬）
  | 'wrong' // 答错（低沉的嗡）
  | 'timeout' // 超时
  | 'hit1' // 普通一击
  | 'hit2' // 二连（更重）
  | 'hit3' // 三连及以上（最重，带爆裂）
  | 'heal' // 回血（闪亮的上行琶音）
  | 'guard' // 护盾挡下（金属铛）
  | 'chargeReady' // 大招充满（蓄力嗡鸣 + 叮）
  | 'superStart' // 大招过场开始（呼啸 + 低频冲击）
  | 'superHit' // 大招命中（巨大爆炸）
  | 'countdown' // 3、2、1 每一下
  | 'fight' // FIGHT! 开打
  | 'tick' // 最后 3 秒倒计时滴答
  | 'ko' // K.O.
  | 'summon'
  | 'victory'; // 结算页胜利号角

export type SoundStyle = 'arcade' | 'playful' | 'quiet';

export type BgmLayer = 'normal' | 'intense' | 'boss';

export type AudioSlot = SfxName | 'bgm';

export type AudioSourceKind = 'custom' | 'bundled' | 'synth';

export interface IAudio {
  /** 必须在一次用户点击里调用一次，解锁浏览器音频（自动播放限制）。可重复调用。 */
  unlock(): void;
  play(name: SfxName, streak?: number): void;
  /** 战斗背景音乐：程序生成的鼓点循环（约 150 BPM）或自定义循环音频，可重复调用，不会叠两份。 */
  startBgm(): void;
  stopBgm(): void;
  /** 静音：同时影响音效和音乐。 */
  setMuted(muted: boolean): void;
  setBgmEnabled(enabled: boolean): void;
  /** 切换内置合成音效风格（街机热血 / 童趣柔和 / 安静专注）。 */
  setStyle(style: SoundStyle): void;
  /** 分层背景音乐：普通 / 紧张（红血、决胜时刻、狂暴）/ 首领合作。 */
  setBgmLayer(layer: BgmLayer, melody?: readonly number[]): void;
  getBgmLayer(): BgmLayer;
  /** 听力避让：朗读英语单词时平滑压低背景音乐音量，结束后恢复。 */
  setBgmDuck(ducked: boolean): void;
  isBgmDucked(): boolean;
  /** 写入或清除用户自定义音频（slot 传入 null 表示恢复默认）。 */
  setCustomAudio(slot: AudioSlot, data: ArrayBuffer | null, label?: string): Promise<void>;
  /** 清除全部用户自定义音频。 */
  clearAllCustomAudio(): Promise<void>;
  /** 查询当前槽位实际生效的音源层级。 */
  getSourceKind(slot: AudioSlot): AudioSourceKind;
  /** 读取自定义音频标签（文件名或「我的录音」）。 */
  getCustomLabel(slot: AudioSlot): string | null;
}
