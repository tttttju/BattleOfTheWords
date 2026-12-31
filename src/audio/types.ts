// 音效接口契约（主控维护）。实现见 audio.ts：完整版叠加内嵌配乐采样，精简版回退 Web Audio 现场合成。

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

export type BgmScene = 'lobby' | 'battle' | 'boss' | 'study' | 'explore';

export type StingerName = 'win' | 'lose';

export type BgmCustomSlot = `bgm-scene-${BgmScene}`;
export type BgmTrackId = BgmScene | 'lobby-alt-a' | 'lobby-alt-b' | 'battle-alt-a' | 'battle-alt-b';
export type AudioSlot = SfxName | 'bgm' | BgmCustomSlot;
export type BgmTrackMap = Partial<Record<BgmScene, BgmTrackId>>;

export type AudioSourceKind = 'custom' | 'bundled' | 'synth';

export interface IAudio {
  /** 必须在一次用户点击里调用一次，解锁浏览器音频（自动播放限制）。可重复调用。 */
  unlock(): void;
  play(name: SfxName, streak?: number): void;
  /** 场景背景音乐：传入场景时平滑切换（400ms Crossfade），不传时沿用当前/默认场景。可重复调用，不会叠两份。 */
  startBgm(scene?: BgmScene): void;
  /** 当前音乐场景（弹窗试听结束后恢复进入弹窗前的场景）。 */
  getBgmScene(): BgmScene;
  /** 按场景设置内置曲目映射（目标场景 → 选用的内置场景曲），自映射/空值表示默认曲目。 */
  setBgmTracks(map?: BgmTrackMap): void;
  stopBgm(): void;
  /** 静音：同时影响音效和音乐。 */
  setMuted(muted: boolean): void;
  setBgmEnabled(enabled: boolean): void;
  /** 夜间轻音：压低背景音乐与打击音效，保留清晰朗读。 */
  setNightQuiet(on: boolean): void;
  isNightQuiet(): boolean;
  /** 切换内置合成音效风格（街机热血 / 童趣柔和 / 安静专注）。 */
  setStyle(style: SoundStyle): void;
  /** 分层背景音乐：普通 / 紧张（红血、决胜时刻、狂暴）/ 首领合作。 */
  setBgmLayer(layer: BgmLayer, melody?: readonly number[]): void;
  getBgmLayer(): BgmLayer;
  /** 连击升温：≥3 题叠加轻击节拍，≥6 题答对瞬间触发星火和声点缀。 */
  setBgmIntensity(combo: number): void;
  /** 结算短乐句：优先内嵌采样，缺省时现场合成。 */
  playStinger(name: StingerName): void;
  /** 按原因压低背景音乐，朗读（speech）期间同时压低游戏音效。 */
  setBgmDuck(ducked: boolean, reason?: string): void;
  isBgmDucked(): boolean;
  /** 低特效省电模式：关闭额外滤波、延迟与动态叠加层，仅保留基础播放。 */
  setLowFx(enabled: boolean): void;
  /** 写入或清除用户自定义音频（slot 传入 null 表示恢复默认）。 */
  setCustomAudio(slot: AudioSlot, data: ArrayBuffer | null, label?: string): Promise<void>;
  /** 清除全部用户自定义音频。 */
  clearAllCustomAudio(): Promise<void>;
  /** 查询当前槽位实际生效的音源层级。 */
  getSourceKind(slot: AudioSlot): AudioSourceKind;
  /** 读取自定义音频标签（文件名或「我的录音」）。 */
  getCustomLabel(slot: AudioSlot): string | null;
}
