// Web Audio 现场合成 + 三层兼容音源（用户自定义 IndexedDB > 项目打包采样 src/assets/sfx > 内置三套合成风格）。
import {
  clearCustomClips,
  dataUrlToArrayBuffer,
  deleteCustomClip,
  loadAllCustomClips,
  resolveAudioSource,
  saveCustomClip,
} from './store';
import { BGM_CLIPS } from './bgm-clips';
import {
  baseSceneOfTrack,
  bgmCustomSlot,
  bgmSceneFromCustomSlot,
  hasCustomOverrideFor,
  isBgmAudioSlot,
  isBgmScene,
  mappedBgmTrack,
  normalizeBgmTracks,
  resolveBgmChoice,
} from './bgm-options';
import { createSynthTrack, type SynthTrackHandle } from './bgm-tracks';
import type { AudioSlot, AudioSourceKind, BgmLayer, BgmScene, BgmTrackId, BgmTrackMap, IAudio, SfxName, SoundStyle, StingerName } from './types';

const bundledFiles = import.meta.glob<string>('../assets/sfx/*.{mp3,ogg,wav,m4a}', {
  eager: true,
  import: 'default',
});

const BUNDLED_BY_SLOT: Partial<Record<AudioSlot, string>> = {};
for (const path in bundledFiles) {
  if (!Object.prototype.hasOwnProperty.call(bundledFiles, path)) continue;
  const slash = path.lastIndexOf('/');
  const file = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = file.lastIndexOf('.');
  const slot = (dot > 0 ? file.slice(0, dot) : file) as AudioSlot;
  BUNDLED_BY_SLOT[slot] = bundledFiles[path];
}

function decodeAudioCompat(c: AudioContext, buf: ArrayBuffer): Promise<AudioBuffer | null> {
  return new Promise(function (resolve) {
    try {
      const copy = buf.slice(0);
      const maybe = c.decodeAudioData(
        copy,
        function (decoded) {
          resolve(decoded);
        },
        function () {
          resolve(null);
        },
      );
      if (maybe && typeof (maybe as Promise<AudioBuffer>).then === 'function') {
        (maybe as Promise<AudioBuffer>).then(
          function () {},
          function () { resolve(null); },
        );
      }
    } catch {
      resolve(null);
    }
  });
}

function clipRaw(url: string): Promise<ArrayBuffer | null> {
  if (url.indexOf('data:') === 0) return Promise.resolve(dataUrlToArrayBuffer(url));
  try {
    if (typeof fetch === 'function') {
      return fetch(url).then(function (res) { return res.arrayBuffer(); }).catch(function () { return null; });
    }
  } catch (_e) {}
  return Promise.resolve(null);
}

function readParam(param: AudioParam, fallback: number): number {
  try {
    const v = param.value;
    if (typeof v === 'number' && isFinite(v)) return v;
  } catch (_e) {}
  return fallback;
}

interface ScenePlayback {
  scene: BgmScene;
  /** 当前音源签名（自定义槽/映射曲目/变奏/采样就绪态），变化时平滑重启。 */
  sourceKey: string;
  gain: GainNode;
  source: AudioBufferSourceNode | null;
  synth: SynthTrackHandle | null;
  usingBuffer: boolean;
  usingIntenseVariant: boolean;
  stopped: boolean;
}

const SFX_GAIN = 0.8;
const BGM_GAIN = 0.32;
const SPEECH_SFX_SCALE = 0.08;
const SPEECH_BGM_SCALE = 0.07;
const NIGHT_QUIET_BGM_SCALE = 0.2;
const NIGHT_QUIET_SFX_SCALE = 0.35;
const MASTER_UNMUTED = 1;
const MUTE_FADE = 0.03;
const BGM_FADE = 0.2;
const DEBOUNCE_MS = 40;
const NOISE_SECONDS = 2;
const BGM_CROSSFADE = 0.4;

type Ctx = AudioContext;
type Src = OscillatorNode | AudioBufferSourceNode;

function audioCtor(): (new () => AudioContext) | null {
  const w = window as any;
  return w.AudioContext || w.webkitAudioContext || null;
}

function clampGain(v: number): number {
  if (v < 0.0001) return 0.0001;
  if (v > 1) return 1;
  return v;
}

function makeDistortionCurve(amount: number): Float32Array {
  const n = 441;
  const curve = new Float32Array(n);
  const k = amount;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * k);
  }
  return curve;
}

function makeNoiseBuffer(ctx: Ctx): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * NOISE_SECONDS));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function readGain(node: GainNode, fallback: number): number {
  try {
    const v = node.gain.value;
    if (typeof v === 'number' && isFinite(v)) return v;
  } catch (_e) {}
  return fallback;
}

function laterCleanup(nodes: AudioNode[], sources: Src[], endTime: number, ctx: Ctx): void {
  const ms = Math.max(0, (endTime - ctx.currentTime) * 1000) + 80;
  window.setTimeout(function () {
    for (let i = 0; i < sources.length; i++) {
      try {
        sources[i].stop();
      } catch (_e) {}
    }
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch (_e) {}
    }
  }, ms);
}

interface Voice {
  nodes: AudioNode[];
  sources: Src[];
  add<T extends AudioNode>(n: T): T;
  src<T extends Src>(s: T): T;
  done(endTime: number): void;
}

function voice(ctx: Ctx): Voice {
  const nodes: AudioNode[] = [];
  const sources: Src[] = [];
  return {
    nodes: nodes,
    sources: sources,
    add: function <T extends AudioNode>(n: T): T {
      nodes.push(n);
      return n;
    },
    src: function <T extends Src>(s: T): T {
      sources.push(s);
      nodes.push(s);
      return s;
    },
    done: function (endTime: number) {
      laterCleanup(nodes, sources, endTime, ctx);
    },
  };
}

function env(
  g: GainNode,
  t0: number,
  peak: number,
  attack: number,
  dur: number,
  release?: number,
): void {
  const p = clampGain(peak);
  const a = Math.max(0.001, attack);
  const rel = release != null ? Math.max(0.001, release) : Math.max(0.001, dur - a);
  const holdEnd = t0 + Math.max(a, dur - rel);
  g.gain.cancelScheduledValues(t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(p, t0 + a);
  if (holdEnd > t0 + a + 0.001) g.gain.setValueAtTime(p, holdEnd);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

function connectFilter(
  ctx: Ctx,
  v: Voice,
  input: AudioNode,
  dest: AudioNode,
  spec: { type: BiquadFilterType; freq: number; freqEnd?: number; Q?: number; t: number; dur: number },
): AudioNode {
  const f = v.add(ctx.createBiquadFilter());
  f.type = spec.type;
  f.frequency.setValueAtTime(Math.max(20, spec.freq), spec.t);
  if (spec.freqEnd != null) {
    f.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqEnd), spec.t + spec.dur);
  }
  if (spec.Q != null) f.Q.setValueAtTime(spec.Q, spec.t);
  input.connect(f);
  f.connect(dest);
  return f;
}

function playOsc(
  ctx: Ctx,
  dest: AudioNode,
  opts: {
    type: OscillatorType;
    freq: number;
    freqEnd?: number;
    t: number;
    dur: number;
    peak: number;
    attack?: number;
    release?: number;
    filter?: { type: BiquadFilterType; freq: number; freqEnd?: number; Q?: number };
  },
  v?: Voice,
): Voice {
  const bag = v || voice(ctx);
  const osc = bag.src(ctx.createOscillator());
  const g = bag.add(ctx.createGain());
  osc.type = opts.type;
  osc.frequency.setValueAtTime(Math.max(20, opts.freq), opts.t);
  if (opts.freqEnd != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.freqEnd), opts.t + opts.dur);
  }
  env(g, opts.t, opts.peak, opts.attack != null ? opts.attack : 0.006, opts.dur, opts.release);
  osc.connect(g);
  if (opts.filter) {
    connectFilter(ctx, bag, g, dest, {
      type: opts.filter.type,
      freq: opts.filter.freq,
      freqEnd: opts.filter.freqEnd,
      Q: opts.filter.Q,
      t: opts.t,
      dur: opts.dur,
    });
  } else {
    g.connect(dest);
  }
  osc.start(opts.t);
  osc.stop(opts.t + opts.dur + 0.03);
  if (!v) bag.done(opts.t + opts.dur + 0.05);
  return bag;
}

function playNoise(
  ctx: Ctx,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  opts: {
    t: number;
    dur: number;
    peak: number;
    attack?: number;
    release?: number;
    loop?: boolean;
    filter?: { type: BiquadFilterType; freq: number; freqEnd?: number; Q?: number };
    distort?: Float32Array;
  },
  v?: Voice,
): Voice {
  const bag = v || voice(ctx);
  const src = bag.src(ctx.createBufferSource());
  const g = bag.add(ctx.createGain());
  src.buffer = noiseBuf;
  src.loop = !!opts.loop;
  env(g, opts.t, opts.peak, opts.attack != null ? opts.attack : 0.004, opts.dur, opts.release);
  let node: AudioNode = src;
  if (opts.distort) {
    const sh = bag.add(ctx.createWaveShaper());
    (sh as any).curve = opts.distort;
    sh.oversample = '2x';
    node.connect(sh);
    node = sh;
  }
  node.connect(g);
  if (opts.filter) {
    connectFilter(ctx, bag, g, dest, {
      type: opts.filter.type,
      freq: opts.filter.freq,
      freqEnd: opts.filter.freqEnd,
      Q: opts.filter.Q,
      t: opts.t,
      dur: opts.dur,
    });
  } else {
    g.connect(dest);
  }
  src.start(opts.t);
  src.stop(opts.t + opts.dur + 0.02);
  if (!v) bag.done(opts.t + opts.dur + 0.05);
  return bag;
}

function finish(v: Voice, endTime: number): void {
  v.done(endTime);
}

export function createAudio(): IAudio {
  let ctx: Ctx | null = null;
  let master: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let bgmGain: GainNode | null = null;
  let compressor: DynamicsCompressorNode | null = null;
  let noiseBuf: AudioBuffer | null = null;
  let distSoft: Float32Array | null = null;
  let distHard: Float32Array | null = null;
  let supported = true;
  let unlocked = false;
  let muted = false;
  let bgmEnabled = true;
  let nightQuiet = false;
  let bgmWanted = false;
  let bgmRunning = false;
  let bgmScene: BgmScene = 'lobby';
  let bgmTracks: BgmTrackMap = {};
  let worldMelody: readonly number[] | undefined;
  let bgmLayer: BgmLayer = 'normal';
  let bgmDucked = false;
  const bgmDuckReasons = new Set<string>();
  let bgmCombo = 0;
  let lowFx = false;
  let soundStyle: SoundStyle = 'arcade';
  let bgmBus: GainNode | null = null;
  let bgmFilter: BiquadFilterNode | null = null;
  let bgmDelay: DelayNode | null = null;
  let bgmDelayWet: GainNode | null = null;
  let bgmDelayFb: GainNode | null = null;
  let bgmPulseTimer = 0;
  let currentPlayback: ScenePlayback | null = null;
  const bgmClipBuffers: Partial<Record<BgmScene, AudioBuffer>> = {};
  const bgmClipDecoding: Partial<Record<BgmScene, boolean>> = {};
  const bgmVariantBuffers: Partial<Record<BgmScene, AudioBuffer>> = {};
  const bgmVariantDecoding: Partial<Record<BgmScene, boolean>> = {};
  const bgmExtraBuffers: Partial<Record<string, AudioBuffer>> = {};
  const bgmExtraDecoding: Partial<Record<string, boolean>> = {};
  const stingerBuffers: Partial<Record<StingerName, AudioBuffer>> = {};
  const stingerDecoding: Partial<Record<StingerName, boolean>> = {};
  const lastPlay: { [k: string]: number } = {};
  const customRaw: Partial<Record<AudioSlot, ArrayBuffer>> = {};
  const customBuffers: Partial<Record<AudioSlot, AudioBuffer>> = {};
  const customLabels: Partial<Record<AudioSlot, string>> = {};
  const bundledBuffers: Partial<Record<AudioSlot, AudioBuffer>> = {};
  let hydrated = false;

  function playDecodedBuffer(buf: AudioBuffer, dest: AudioNode, gainScale: number): void {
    if (!ctx) return;
    try {
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainScale, ctx.currentTime);
      src.connect(g);
      g.connect(dest);
      src.onended = function () {
        try {
          src.disconnect();
          g.disconnect();
        } catch (_e) {}
      };
      src.start(ctx.currentTime + 0.004);
    } catch (_e) {}
  }

  function hydrateAudioAssets(): void {
    if (hydrated || !ctx) return;
    hydrated = true;
    const c = ctx;
    for (const k in BUNDLED_BY_SLOT) {
      if (!Object.prototype.hasOwnProperty.call(BUNDLED_BY_SLOT, k)) continue;
      const slot = k as AudioSlot;
      const url = BUNDLED_BY_SLOT[slot];
      if (!url) continue;
      const raw = dataUrlToArrayBuffer(url);
      if (raw) {
        decodeAudioCompat(c, raw).then(function (decoded) {
          if (decoded) bundledBuffers[slot] = decoded;
        });
      }
    }
    loadAllCustomClips().then(function (clips) {
      for (let i = 0; i < clips.length; i++) {
        const clip = clips[i];
        customRaw[clip.slot] = clip.data;
        customLabels[clip.slot] = clip.label;
        (function (slot: AudioSlot, data: ArrayBuffer) {
          decodeAudioCompat(c, data).then(function (decoded) {
            if (decoded && customRaw[slot] === data) {
              customBuffers[slot] = decoded;
              if (isBgmAudioSlot(slot) && (slot === 'bgm' || slot === bgmCustomSlot(bgmScene)) && (bgmRunning || bgmWanted)) {
                restartBgmSoon(0.05, 80);
              }
            }
          });
        })(clip.slot, clip.data);
      }
    });
  }

  function silent(): void {}

  function sfxDest(): AudioNode {
    return sfxGain as AudioNode;
  }

  function effectiveBgmGain(): number {
    const base = nightQuiet ? BGM_GAIN * NIGHT_QUIET_BGM_SCALE : BGM_GAIN;
    if (bgmDuckReasons.has('speech')) return Math.min(base, BGM_GAIN * SPEECH_BGM_SCALE);
    return bgmDucked ? base * 0.22 : base;
  }

  function effectiveSfxGain(): number {
    const base = nightQuiet ? SFX_GAIN * NIGHT_QUIET_SFX_SCALE : SFX_GAIN;
    return bgmDuckReasons.has('speech') ? Math.min(base, SFX_GAIN * SPEECH_SFX_SCALE) : base;
  }

  function rampBusGain(node: GainNode | null, target: number, fadeSec: number): void {
    if (!ctx || !node) return;
    try {
      const now = ctx.currentTime;
      const cur = readGain(node, target);
      node.gain.cancelScheduledValues(now);
      node.gain.setValueAtTime(Math.max(0.0001, cur), now);
      node.gain.linearRampToValueAtTime(target, now + fadeSec);
    } catch (_e) {}
  }

  function bgmDest(): AudioNode {
    return bgmGain as AudioNode;
  }

  function applyMuteNow(fade: number): void {
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const target = muted ? 0 : MASTER_UNMUTED;
    try {
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(readGain(master, muted ? 0 : MASTER_UNMUTED), now);
      master.gain.linearRampToValueAtTime(target, now + fade);
    } catch (_e) {}
  }

  function buildGraph(): boolean {
    if (ctx && master && sfxGain && bgmGain && noiseBuf) return true;
    const Ctor = audioCtor();
    if (!Ctor) {
      supported = false;
      return false;
    }
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.setValueAtTime(muted ? 0 : MASTER_UNMUTED, ctx.currentTime);
      sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(effectiveSfxGain(), ctx.currentTime);
      bgmGain = ctx.createGain();
      bgmGain.gain.setValueAtTime(effectiveBgmGain(), ctx.currentTime);
      try {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.setValueAtTime(-16, ctx.currentTime);
        compressor.knee.setValueAtTime(12, ctx.currentTime);
        compressor.ratio.setValueAtTime(6, ctx.currentTime);
        compressor.attack.setValueAtTime(0.004, ctx.currentTime);
        compressor.release.setValueAtTime(0.18, ctx.currentTime);
        sfxGain.connect(master);
        bgmGain.connect(master);
        master.connect(compressor);
        compressor.connect(ctx.destination);
      } catch (_e) {
        compressor = null;
        sfxGain.connect(master);
        bgmGain.connect(master);
        master.connect(ctx.destination);
      }
      // 配乐总线：场景播放 -> 高架滤波 -> 总音量（避让）-> master；另带轻延迟空间层。
      try {
        bgmBus = ctx.createGain();
        bgmBus.gain.setValueAtTime(1, ctx.currentTime);
        bgmFilter = ctx.createBiquadFilter();
        bgmFilter.type = 'highshelf';
        bgmFilter.frequency.setValueAtTime(1800, ctx.currentTime);
        bgmFilter.gain.setValueAtTime(0, ctx.currentTime);
        bgmBus.connect(bgmFilter);
        bgmFilter.connect(bgmGain);
        bgmDelay = ctx.createDelay(0.4);
        bgmDelay.delayTime.setValueAtTime(0.21, ctx.currentTime);
        bgmDelayFb = ctx.createGain();
        bgmDelayFb.gain.setValueAtTime(0.16, ctx.currentTime);
        bgmDelayWet = ctx.createGain();
        bgmDelayWet.gain.setValueAtTime(lowFx ? 0 : 0.14, ctx.currentTime);
        bgmBus.connect(bgmDelay);
        bgmDelay.connect(bgmDelayFb);
        bgmDelayFb.connect(bgmDelay);
        bgmDelay.connect(bgmDelayWet);
        bgmDelayWet.connect(bgmGain);
      } catch (_e2) {
        bgmFilter = null;
        bgmDelay = null;
        bgmDelayFb = null;
        bgmDelayWet = null;
        try { if (bgmBus && bgmGain) bgmBus.connect(bgmGain); } catch (_e3) {}
      }
      noiseBuf = makeNoiseBuffer(ctx);
      distSoft = makeDistortionCurve(6);
      distHard = makeDistortionCurve(14);
      return true;
    } catch (_e) {
      supported = false;
      ctx = null;
      master = null;
      sfxGain = null;
      bgmGain = null;
      bgmBus = null;
      bgmFilter = null;
      bgmDelay = null;
      bgmDelayFb = null;
      bgmDelayWet = null;
      compressor = null;
      noiseBuf = null;
      return false;
    }
  }

  function resumeCtx(): void {
    if (!ctx) return;
    try {
      if (ctx.state === 'suspended' && ctx.resume) {
        const p = ctx.resume();
        if (p && typeof (p as Promise<void>).then === 'function') {
          (p as Promise<void>).then(silent, silent);
        }
      }
    } catch (_e) {}
  }

  function sceneClipBuffer(scene: BgmScene): AudioBuffer | null {
    return bgmClipBuffers[scene] || null;
  }

  function wantsIntenseVariant(sourceScene: BgmScene): boolean {
    return !lowFx && bgmLayer === 'intense' && Boolean(bgmVariantBuffers[sourceScene]);
  }

  function hasSlotCustom(slot: AudioSlot): boolean {
    return Boolean(customRaw[slot] || customBuffers[slot]);
  }

  function hasCustomForScene(scene: BgmScene): boolean {
    return hasCustomOverrideFor(scene, hasSlotCustom);
  }

  function trackClipBuffer(track: BgmTrackId): AudioBuffer | null {
    return isBgmScene(track) ? sceneClipBuffer(track) : bgmExtraBuffers[track] || null;
  }

  function sceneSourceInfo(scene: BgmScene): {
    trackId: BgmTrackId;
    baseScene: BgmScene;
    buffer: AudioBuffer | null;
    usingIntenseVariant: boolean;
    customOverride: boolean;
    key: string;
  } {
    const trackId = mappedBgmTrack(scene, bgmTracks);
    const sceneCustom = customBuffers[bgmCustomSlot(scene)] || null;
    const globalCustom = customBuffers.bgm || bundledBuffers.bgm || null;
    const variantBuf = isBgmScene(trackId) ? bgmVariantBuffers[trackId] || null : null;
    const clipBuf = trackClipBuffer(trackId);
    const choice = resolveBgmChoice({
      track: trackId,
      sceneCustom: Boolean(sceneCustom),
      globalCustom: Boolean(globalCustom),
      lowFx,
      intense: bgmLayer === 'intense',
      variantAvailable: Boolean(variantBuf),
      clipAvailable: Boolean(clipBuf),
    });
    const buffer = choice.kind === 'scene-custom'
      ? sceneCustom
      : choice.kind === 'global-custom'
        ? globalCustom
        : choice.kind === 'variant'
          ? variantBuf
          : choice.kind === 'clip'
            ? clipBuf
            : null;
    const key = choice.kind === 'scene-custom'
      ? 'custom-scene:' + scene + ':' + (buffer ? 'buf' : 'dec')
      : choice.kind === 'global-custom'
        ? 'custom-global:' + (buffer ? 'buf' : 'dec')
        : choice.kind + ':' + trackId + ':' + (buffer ? 'buf' : 'synth');
    return {
      trackId,
      baseScene: choice.baseScene,
      buffer,
      usingIntenseVariant: choice.usingIntenseVariant,
      customOverride: hasCustomForScene(scene),
      key,
    };
  }

  function ensureBgmTrackDecoded(track: BgmTrackId): void {
    if (isBgmScene(track)) {
      decodeBgmClip(track);
      if (BGM_CLIPS.variants[track]) decodeBgmVariant(track);
      return;
    }
    if (!ctx || bgmExtraBuffers[track] || bgmExtraDecoding[track]) return;
    const url = BGM_CLIPS.tracks[track];
    if (!url) return;
    bgmExtraDecoding[track] = true;
    const c = ctx;
    clipRaw(url).then(function (raw) {
      if (!raw) {
        bgmExtraDecoding[track] = false;
        return;
      }
      decodeAudioCompat(c, raw).then(function (decoded) {
        bgmExtraDecoding[track] = false;
        if (!decoded) return;
        bgmExtraBuffers[track] = decoded;
        if (bgmWanted && bgmEnabled && unlocked && mappedBgmTrack(bgmScene, bgmTracks) === track) {
          if (!currentPlayback || currentPlayback.sourceKey !== sceneSourceInfo(bgmScene).key) {
            startScenePlayback(bgmScene, BGM_CROSSFADE);
          }
        }
      });
    }).catch(function () {
      bgmExtraDecoding[track] = false;
    });
  }

  function decodeBgmVariant(scene: BgmScene): void {
    if (!ctx || bgmVariantBuffers[scene] || bgmVariantDecoding[scene]) return;
    const url = BGM_CLIPS.variants[scene];
    if (!url) return;
    bgmVariantDecoding[scene] = true;
    const c = ctx;
    clipRaw(url).then(function (raw) {
      if (!raw) {
        bgmVariantDecoding[scene] = false;
        return;
      }
      decodeAudioCompat(c, raw).then(function (decoded) {
        bgmVariantDecoding[scene] = false;
        if (!decoded) return;
        bgmVariantBuffers[scene] = decoded;
        if (bgmWanted && bgmEnabled && unlocked && mappedBgmTrack(bgmScene, bgmTracks) === scene && !hasCustomForScene(bgmScene) && wantsIntenseVariant(scene)) {
          if (!currentPlayback || currentPlayback.sourceKey !== sceneSourceInfo(bgmScene).key) {
            startScenePlayback(bgmScene, BGM_CROSSFADE);
          }
        }
      });
    }).catch(function () {
      bgmVariantDecoding[scene] = false;
    });
  }

  function decodeBgmClip(scene: BgmScene): void {
    if (!ctx || bgmClipBuffers[scene] || bgmClipDecoding[scene]) return;
    const url = BGM_CLIPS.scenes[scene];
    if (!url) return;
    bgmClipDecoding[scene] = true;
    const c = ctx;
    clipRaw(url).then(function (raw) {
      if (!raw) {
        bgmClipDecoding[scene] = false;
        return;
      }
      decodeAudioCompat(c, raw).then(function (decoded) {
        bgmClipDecoding[scene] = false;
        if (!decoded) return;
        bgmClipBuffers[scene] = decoded;
        if (bgmWanted && bgmEnabled && unlocked && mappedBgmTrack(bgmScene, bgmTracks) === scene) {
          // 解码完成后从合成兜底平滑切到内嵌采样。
          if (!currentPlayback || currentPlayback.sourceKey !== sceneSourceInfo(bgmScene).key) {
            startScenePlayback(bgmScene, BGM_CROSSFADE);
          }
        }
      });
    }).catch(function () {
      bgmClipDecoding[scene] = false;
    });
  }

  function decodeStingerClip(name: StingerName): void {
    if (!ctx || stingerBuffers[name] || stingerDecoding[name]) return;
    const url = BGM_CLIPS.stingers[name];
    if (!url) return;
    stingerDecoding[name] = true;
    const c = ctx;
    clipRaw(url).then(function (raw) {
      if (!raw) {
        stingerDecoding[name] = false;
        return;
      }
      decodeAudioCompat(c, raw).then(function (decoded) {
        stingerDecoding[name] = false;
        if (decoded) stingerBuffers[name] = decoded;
      });
    }).catch(function () {
      stingerDecoding[name] = false;
    });
  }

  function currentRateTarget(usingIntenseVariant = false): number {
    if (lowFx || usingIntenseVariant) return 1;
    return bgmLayer === 'intense' ? 1.05 : 1;
  }

  function currentShelfTarget(): number {
    if (lowFx) return 0;
    return bgmLayer === 'intense' ? 4 : 0;
  }

  function applyDynamics(fadeSec = 0.25): void {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pb = currentPlayback;
    const rate = currentRateTarget(Boolean(pb && pb.usingIntenseVariant));
    if (pb) {
      if (pb.source) {
        try {
          const p = pb.source.playbackRate;
          const cur = readParam(p, rate);
          p.cancelScheduledValues(now);
          p.setValueAtTime(Math.max(0.5, cur), now);
          p.linearRampToValueAtTime(rate, now + fadeSec);
        } catch (_e) {}
      }
      if (pb.synth) pb.synth.setSpeed(rate);
    }
    if (bgmFilter) {
      try {
        const p = bgmFilter.gain;
        const cur = readParam(p, 0);
        p.cancelScheduledValues(now);
        p.setValueAtTime(cur, now);
        p.linearRampToValueAtTime(currentShelfTarget(), now + fadeSec);
      } catch (_e) {}
    }
    if (bgmDelayWet) {
      try {
        const p = bgmDelayWet.gain;
        p.cancelScheduledValues(now);
        p.setValueAtTime(readParam(p, 0), now);
        p.linearRampToValueAtTime(lowFx ? 0 : 0.14, now + fadeSec);
      } catch (_e) {}
    }
  }

  function playComboSparkle(): void {
    if (!ctx || !bgmGain) return;
    try {
      const t = ctx.currentTime + 0.01;
      const notes = [1046.5, 1318.51, 1567.98];
      for (let i = 0; i < notes.length; i++) {
        playOsc(ctx, bgmGain as AudioNode, {
          type: 'triangle',
          freq: notes[i],
          t: t + i * 0.055,
          dur: 0.16,
          peak: 0.06,
          attack: 0.006,
        });
      }
    } catch (_e) {}
  }

  function pulseNeeded(): boolean {
    return !lowFx && bgmRunning && (bgmCombo >= 3 || bgmLayer === 'intense');
  }

  let pulseStep = 0;
  function syncPulse(): void {
    if (!pulseNeeded()) {
      if (bgmPulseTimer) {
        window.clearInterval(bgmPulseTimer);
        bgmPulseTimer = 0;
      }
      return;
    }
    if (bgmPulseTimer) return;
    bgmPulseTimer = window.setInterval(function () {
      if (!pulseNeeded() || !ctx || !bgmGain || !unlocked || !bgmEnabled) return;
      try {
        pulseStep = (pulseStep + 1) % 8;
        const t = ctx.currentTime + 0.008;
        const note = bgmCombo >= 6
          ? [1174.66, 1396.91, 1567.98, 1396.91][pulseStep % 4]
          : [880.0, 1046.5][pulseStep % 2];
        playOsc(ctx, bgmGain as AudioNode, {
          type: 'triangle',
          freq: note,
          t: t,
          dur: 0.055,
          peak: bgmCombo >= 6 ? 0.042 : 0.03,
          attack: 0.004,
        });
      } catch (_e) {}
    }, 220);
  }

  function fadeOutPlayback(pb: ScenePlayback, fadeSec: number): void {
    if (pb.stopped) return;
    pb.stopped = true;
    const now = ctx ? ctx.currentTime : 0;
    try {
      const g = pb.gain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, readParam(g, 1)), now);
      g.linearRampToValueAtTime(0.0001, now + Math.max(0.01, fadeSec));
    } catch (_e) {}
    window.setTimeout(function () {
      if (pb.source) {
        try {
          pb.source.stop();
          pb.source.disconnect();
        } catch (_e) {}
      }
      if (pb.synth) {
        try { pb.synth.stop(); } catch (_e) {}
      }
      try { pb.gain.disconnect(); } catch (_e) {}
    }, Math.max(0.01, fadeSec) * 1000 + 80);
  }

  function fadeOutCurrent(fadeSec: number): void {
    if (currentPlayback) {
      fadeOutPlayback(currentPlayback, fadeSec);
      currentPlayback = null;
    }
    bgmRunning = false;
    syncPulse();
  }

  function startScenePlayback(scene: BgmScene, fadeInSec: number): void {
    if (!ctx || !bgmGain || !unlocked || !bgmEnabled || !bgmWanted) return;
    const info = sceneSourceInfo(scene);
    const usingIntenseVariant = info.usingIntenseVariant;
    const buffer = info.buffer;
    if (!buffer && soundStyle === 'quiet') {
      fadeOutCurrent(0.1);
      return;
    }
    if (!info.customOverride) ensureBgmTrackDecoded(info.trackId);
    const old = currentPlayback;
    if (old) fadeOutPlayback(old, BGM_CROSSFADE);
    const now = ctx.currentTime;
    try {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(effectiveBgmGain(), now);
    } catch (_e) {}
    let gain: GainNode;
    try {
      gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(1, now + Math.max(0.02, fadeInSec));
      gain.connect((bgmBus || bgmGain) as AudioNode);
    } catch (_e) {
      currentPlayback = null;
      bgmRunning = false;
      return;
    }
    const pb: ScenePlayback = {
      scene,
      sourceKey: info.key,
      gain,
      source: null,
      synth: null,
      usingBuffer: false,
      usingIntenseVariant,
      stopped: false,
    };
    if (buffer) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.playbackRate.setValueAtTime(currentRateTarget(usingIntenseVariant), now);
        src.connect(gain);
        src.start(now + 0.02);
        pb.source = src;
        pb.usingBuffer = true;
      } catch (_e) {
        try { gain.disconnect(); } catch (_e2) {}
        currentPlayback = null;
        bgmRunning = false;
        return;
      }
    } else {
      try {
        const synth = createSynthTrack(ctx, gain, noiseBuf as AudioBuffer, {
          scene: info.baseScene,
          style: soundStyle,
          layer: bgmLayer,
          melody: info.trackId === scene ? worldMelody : undefined,
          lowFx,
          speed: currentRateTarget(),
        });
        synth.start(now + 0.03);
        pb.synth = synth;
      } catch (_e) {
        try { gain.disconnect(); } catch (_e2) {}
        currentPlayback = null;
        bgmRunning = false;
        return;
      }
    }
    currentPlayback = pb;
    bgmRunning = true;
    applyDynamics(0.25);
    syncPulse();
  }

  function haltBgm(fadeSec: number): void {
    fadeOutCurrent(fadeSec);
  }

  function runBgm(): void {
    if (!ctx || !bgmGain || !unlocked || !bgmEnabled || !bgmWanted) return;
    if (currentPlayback && !currentPlayback.stopped && currentPlayback.scene === bgmScene) {
      // 已在播放当前场景；如映射曲目、自定义音源或变奏状态变化，则平滑切换。
      if (currentPlayback.sourceKey !== sceneSourceInfo(bgmScene).key) {
        startScenePlayback(bgmScene, BGM_CROSSFADE);
      }
      return;
    }
    const first = !currentPlayback;
    startScenePlayback(bgmScene, first ? 0.15 : BGM_CROSSFADE);
  }

  function restartBgmSoon(fadeSec: number, waitMs: number): void {
    fadeOutCurrent(fadeSec);
    window.setTimeout(function () {
      if (bgmWanted && bgmEnabled && unlocked) runBgm();
    }, waitMs);
  }

  function playSynthStinger(name: StingerName): void {
    if (!ctx) return;
    const dest = sfxDest();
    const t = ctx.currentTime + 0.015;
    try {
      if (name === 'win') {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        for (let i = 0; i < notes.length; i++) {
          playOsc(ctx, dest, { type: 'triangle', freq: notes[i], t: t + i * 0.14, dur: 0.24, peak: 0.18, attack: 0.008, filter: { type: 'lowpass', freq: 3200 } });
        }
        const chord = [1046.5, 1318.51, 1567.98];
        for (let i = 0; i < chord.length; i++) {
          playOsc(ctx, dest, { type: 'triangle', freq: chord[i], t: t + 0.58, dur: 1.25, peak: 0.11, attack: 0.02 });
        }
      } else {
        const notes = [440.0, 392.0, 329.63, 261.63];
        for (let i = 0; i < notes.length; i++) {
          playOsc(ctx, dest, { type: 'sine', freq: notes[i], t: t + i * 0.16, dur: 0.3, peak: 0.12, attack: 0.02 });
        }
        const chord = [329.63, 392.0, 261.63];
        for (let i = 0; i < chord.length; i++) {
          playOsc(ctx, dest, { type: 'triangle', freq: chord[i], t: t + 0.66, dur: 1.4, peak: 0.06, attack: 0.04 });
        }
      }
    } catch (_e) {}
  }

  function playStinger(name: StingerName): void {
    if (!supported || !unlocked || !ctx || !sfxGain) return;
    try {
      if (name === 'win') {
        const customWin = customBuffers.victory || bundledBuffers.victory;
        if (customWin) {
          playDecodedBuffer(customWin, sfxDest(), 0.9);
          return;
        }
      }
      const buf = stingerBuffers[name];
      if (buf) {
        playDecodedBuffer(buf, sfxDest(), 0.9);
        return;
      }
      decodeStingerClip(name);
      playSynthStinger(name);
    } catch (_e) {}
  }

  function sfxTap(t: number): void {
    if (!ctx) return;
    playOsc(ctx, sfxDest(), {
      type: 'square',
      freq: 720,
      t: t,
      dur: 0.05,
      peak: 0.18,
      attack: 0.002,
      filter: { type: 'lowpass', freq: 1800 },
    });
  }

  function sfxSelect(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    playOsc(
      ctx,
      sfxDest(),
      {
        type: 'square',
        freq: 980,
        t: t,
        dur: 0.055,
        peak: 0.16,
        attack: 0.002,
        filter: { type: 'lowpass', freq: 2400 },
      },
      v,
    );
    playOsc(
      ctx,
      sfxDest(),
      { type: 'triangle', freq: 1470, t: t, dur: 0.04, peak: 0.08, attack: 0.002 },
      v,
    );
    finish(v, t + 0.07);
  }

  function sfxCorrect(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playOsc(
      ctx,
      dest,
      {
        type: 'triangle',
        freq: 659.25,
        t: t,
        dur: 0.1,
        peak: 0.22,
        attack: 0.006,
        filter: { type: 'lowpass', freq: 3200 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'triangle',
        freq: 987.77,
        t: t + 0.07,
        dur: 0.14,
        peak: 0.2,
        attack: 0.006,
        filter: { type: 'lowpass', freq: 3400 },
      },
      v,
    );
    finish(v, t + 0.22);
  }

  function sfxWrong(t: number): void {
    if (!ctx) return;
    playOsc(ctx, sfxDest(), {
      type: 'sawtooth',
      freq: 220,
      freqEnd: 110,
      t: t,
      dur: 0.35,
      peak: 0.28,
      attack: 0.012,
      filter: { type: 'lowpass', freq: 420, Q: 0.8 },
    });
  }

  function sfxTimeout(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playOsc(
      ctx,
      dest,
      {
        type: 'square',
        freq: 164.81,
        t: t,
        dur: 0.09,
        peak: 0.2,
        attack: 0.006,
        filter: { type: 'lowpass', freq: 700 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'square',
        freq: 146.83,
        t: t + 0.14,
        dur: 0.1,
        peak: 0.2,
        attack: 0.006,
        filter: { type: 'lowpass', freq: 700 },
      },
      v,
    );
    finish(v, t + 0.26);
  }

  function sfxHit1(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.09,
        peak: 0.28,
        attack: 0.002,
        filter: { type: 'bandpass', freq: 1200, Q: 1.4 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 120,
        freqEnd: 50,
        t: t,
        dur: 0.2,
        peak: 0.5,
        attack: 0.004,
        filter: { type: 'lowpass', freq: 280 },
      },
      v,
    );
    finish(v, t + 0.22);
  }

  function sfxHit2(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.16,
        peak: 0.32,
        attack: 0.002,
        filter: { type: 'bandpass', freq: 1100, Q: 1.2 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 120,
        freqEnd: 48,
        t: t,
        dur: 0.22,
        peak: 0.52,
        attack: 0.004,
        filter: { type: 'lowpass', freq: 260 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 68,
        freqEnd: 32,
        t: t,
        dur: 0.28,
        peak: 0.38,
        attack: 0.006,
        filter: { type: 'lowpass', freq: 180 },
      },
      v,
    );
    finish(v, t + 0.3);
  }

  function sfxHit3(t: number): void {
    if (!ctx || !noiseBuf || !distSoft) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.18,
        peak: 0.3,
        attack: 0.002,
        filter: { type: 'bandpass', freq: 1100, Q: 1.1 },
      },
      v,
    );
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.16,
        peak: 0.26,
        attack: 0.002,
        distort: distSoft,
        filter: { type: 'lowpass', freq: 1800, freqEnd: 700 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 120,
        freqEnd: 46,
        t: t,
        dur: 0.24,
        peak: 0.5,
        attack: 0.004,
        filter: { type: 'lowpass', freq: 260 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 62,
        freqEnd: 30,
        t: t,
        dur: 0.3,
        peak: 0.4,
        attack: 0.006,
        filter: { type: 'lowpass', freq: 170 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      { type: 'triangle', freq: 2400, t: t + 0.01, dur: 0.04, peak: 0.07, attack: 0.001 },
      v,
    );
    finish(v, t + 0.34);
  }

  function sfxHeal(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    for (let i = 0; i < notes.length; i++) {
      const nt = t + i * 0.11;
      playOsc(
        ctx,
        dest,
        {
          type: 'sine',
          freq: notes[i],
          t: nt,
          dur: 0.16,
          peak: 0.16,
          attack: 0.008,
          filter: { type: 'lowpass', freq: 2800 },
        },
        v,
      );
      playOsc(
        ctx,
        dest,
        { type: 'triangle', freq: notes[i], t: nt, dur: 0.14, peak: 0.09, attack: 0.008 },
        v,
      );
    }
    finish(v, t + 0.5);
  }

  function sfxGuard(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    const freqs = [647, 891, 1213, 1789];
    const peaks = [0.16, 0.13, 0.09, 0.06];
    for (let i = 0; i < freqs.length; i++) {
      playOsc(
        ctx,
        dest,
        {
          type: 'sine',
          freq: freqs[i],
          t: t,
          dur: 0.22,
          peak: peaks[i],
          attack: 0.002,
          release: 0.18,
        },
        v,
      );
    }
    if (noiseBuf) {
      playNoise(
        ctx,
        dest,
        noiseBuf,
        {
          t: t,
          dur: 0.04,
          peak: 0.1,
          attack: 0.001,
          filter: { type: 'bandpass', freq: 2200, Q: 4 },
        },
        v,
      );
    }
    finish(v, t + 0.25);
  }

  function sfxChargeReady(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playOsc(
      ctx,
      dest,
      {
        type: 'sawtooth',
        freq: 140,
        freqEnd: 380,
        t: t,
        dur: 0.32,
        peak: 0.2,
        attack: 0.04,
        filter: { type: 'lowpass', freq: 700, freqEnd: 1600, Q: 0.9 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 1568,
        t: t + 0.3,
        dur: 0.12,
        peak: 0.16,
        attack: 0.004,
        filter: { type: 'lowpass', freq: 3200 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      { type: 'triangle', freq: 3136, t: t + 0.3, dur: 0.08, peak: 0.04, attack: 0.003 },
      v,
    );
    finish(v, t + 0.42);
  }

  function sfxSuperStart(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.85,
        peak: 0.22,
        attack: 0.05,
        release: 0.25,
        loop: true,
        filter: { type: 'bandpass', freq: 280, freqEnd: 2400, Q: 3.2 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 96,
        freqEnd: 40,
        t: t + 0.58,
        dur: 0.38,
        peak: 0.55,
        attack: 0.008,
        filter: { type: 'lowpass', freq: 240 },
      },
      v,
    );
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t + 0.58,
        dur: 0.14,
        peak: 0.22,
        attack: 0.003,
        filter: { type: 'lowpass', freq: 900 },
      },
      v,
    );
    finish(v, t + 1.02);
  }

  function sfxSuperHit(t: number): void {
    if (!ctx || !noiseBuf || !distHard) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 80,
        freqEnd: 30,
        t: t,
        dur: 0.7,
        peak: 0.62,
        attack: 0.008,
        filter: { type: 'lowpass', freq: 220 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 46,
        freqEnd: 22,
        t: t,
        dur: 0.55,
        peak: 0.35,
        attack: 0.01,
        filter: { type: 'lowpass', freq: 120 },
      },
      v,
    );
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.9,
        peak: 0.38,
        attack: 0.004,
        release: 0.55,
        distort: distHard,
        filter: { type: 'lowpass', freq: 1600, freqEnd: 380, Q: 0.7 },
      },
      v,
    );
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.35,
        peak: 0.2,
        attack: 0.002,
        filter: { type: 'bandpass', freq: 900, Q: 0.8 },
      },
      v,
    );
    finish(v, t + 0.95);
  }

  function sfxCountdown(t: number): void {
    if (!ctx) return;
    playOsc(ctx, sfxDest(), {
      type: 'sine',
      freq: 659.25,
      t: t,
      dur: 0.1,
      peak: 0.22,
      attack: 0.004,
      filter: { type: 'lowpass', freq: 2200 },
    });
  }

  function sfxFight(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playOsc(
      ctx,
      dest,
      {
        type: 'triangle',
        freq: 1318.5,
        t: t,
        dur: 0.28,
        peak: 0.16,
        attack: 0.008,
        filter: { type: 'lowpass', freq: 2400 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      { type: 'sine', freq: 659.25, t: t, dur: 0.3, peak: 0.14, attack: 0.01 },
      v,
    );
    playOsc(
      ctx,
      dest,
      { type: 'sine', freq: 987.77, t: t, dur: 0.26, peak: 0.1, attack: 0.01 },
      v,
    );
    finish(v, t + 0.32);
  }

  function sfxTick(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.03,
        peak: 0.08,
        attack: 0.001,
        filter: { type: 'bandpass', freq: 980, Q: 7 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      { type: 'sine', freq: 1100, t: t, dur: 0.035, peak: 0.06, attack: 0.001 },
      v,
    );
    finish(v, t + 0.05);
  }

  function sfxKo(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = sfxDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.18,
        peak: 0.32,
        attack: 0.003,
        filter: { type: 'lowpass', freq: 700, freqEnd: 220 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 100,
        freqEnd: 38,
        t: t,
        dur: 0.4,
        peak: 0.55,
        attack: 0.008,
        filter: { type: 'lowpass', freq: 220 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sawtooth',
        freq: 196,
        freqEnd: 73,
        t: t + 0.12,
        dur: 1.0,
        peak: 0.22,
        attack: 0.04,
        filter: { type: 'lowpass', freq: 420, freqEnd: 180 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 58,
        freqEnd: 28,
        t: t + 0.35,
        dur: 0.7,
        peak: 0.28,
        attack: 0.02,
        filter: { type: 'lowpass', freq: 140 },
      },
      v,
    );
    finish(v, t + 1.22);
  }

  function sfxVictory(t: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = sfxDest();
    const brass = function (freq: number, when: number, dur: number, peak: number) {
      playOsc(
        ctx as Ctx,
        dest,
        {
          type: 'sawtooth',
          freq: freq,
          t: when,
          dur: dur,
          peak: peak,
          attack: 0.02,
          filter: { type: 'lowpass', freq: 1600, Q: 0.6 },
        },
        v,
      );
    };
    // C 大调和弦推进，铜管感锯齿 + 低通
    brass(261.63, t + 0.0, 0.24, 0.14);
    brass(329.63, t + 0.0, 0.24, 0.12);
    brass(392.0, t + 0.0, 0.24, 0.1);
    brass(329.63, t + 0.26, 0.22, 0.13);
    brass(392.0, t + 0.26, 0.22, 0.12);
    brass(523.25, t + 0.26, 0.22, 0.12);
    brass(392.0, t + 0.5, 0.24, 0.12);
    brass(523.25, t + 0.5, 0.24, 0.13);
    brass(659.25, t + 0.5, 0.24, 0.11);
    brass(523.25, t + 0.78, 0.55, 0.14);
    brass(659.25, t + 0.78, 0.55, 0.12);
    brass(783.99, t + 0.78, 0.55, 0.1);
    brass(261.63, t + 1.28, 0.7, 0.12);
    brass(392.0, t + 1.28, 0.7, 0.11);
    brass(523.25, t + 1.28, 0.7, 0.13);
    brass(659.25, t + 1.28, 0.7, 0.09);
    finish(v, t + 2.02);
  }

  const table: Record<SfxName, (t: number) => void> = {
    tap: sfxTap,
    select: sfxSelect,
    correct: sfxCorrect,
    wrong: sfxWrong,
    timeout: sfxTimeout,
    hit1: sfxHit1,
    hit2: sfxHit2,
    hit3: sfxHit3,
    heal: sfxHeal,
    guard: sfxGuard,
    chargeReady: sfxChargeReady,
    superStart: sfxSuperStart,
    superHit: sfxSuperHit,
    countdown: sfxCountdown,
    fight: sfxFight,
    tick: sfxTick,
    ko: sfxKo,
    victory: sfxVictory,
    summon: t => playPlayfulSfx('summon', t),
  };

  function playPlayfulSfx(name: SfxName, t: number): void {
    if (!ctx) return;
    const c = ctx;
    const dest = sfxDest();
    const tone = function (
      freq: number,
      when: number,
      dur: number,
      peak: number,
      type: OscillatorType = 'sine',
      freqEnd?: number,
    ) {
      playOsc(c, dest, { type: type, freq: freq, freqEnd: freqEnd, t: when, dur: dur, peak: peak, attack: 0.008 });
    };
    switch (name) {
      case 'tap':
      case 'select':
        tone(name === 'tap' ? 660 : 784, t, 0.06, 0.16, 'sine', name === 'tap' ? 880 : 1046.5);
        return;
      case 'correct':
        tone(523.25, t, 0.1, 0.22, 'triangle');
        tone(659.25, t + 0.07, 0.11, 0.22, 'triangle');
        tone(783.99, t + 0.14, 0.16, 0.24, 'sine');
        return;
      case 'wrong':
      case 'timeout':
        tone(330, t, 0.16, 0.18, 'triangle', 246.94);
        tone(246.94, t + 0.14, 0.2, 0.16, 'sine', 196);
        return;
      case 'hit1':
      case 'hit2':
      case 'hit3': {
        const base = name === 'hit3' ? 587.33 : name === 'hit2' ? 523.25 : 440;
        tone(base, t, 0.1, 0.24, 'triangle', base * 1.45);
        tone(base * 1.5, t + 0.05, 0.12, 0.18, 'sine');
        return;
      }
      case 'heal':
        tone(523.25, t, 0.12, 0.18, 'sine');
        tone(659.25, t + 0.09, 0.12, 0.18, 'sine');
        tone(1046.5, t + 0.18, 0.22, 0.2, 'sine');
        return;
      case 'guard':
        tone(880, t, 0.16, 0.2, 'triangle', 1318.5);
        return;
      case 'chargeReady':
        tone(523.25, t, 0.08, 0.18, 'sine');
        tone(659.25, t + 0.07, 0.08, 0.18, 'sine');
        tone(783.99, t + 0.14, 0.08, 0.18, 'sine');
        tone(1046.5, t + 0.21, 0.22, 0.24, 'triangle');
        return;
      case 'superStart':
        tone(392, t, 0.24, 0.22, 'triangle', 1046.5);
        tone(783.99, t + 0.16, 0.28, 0.22, 'sine', 1318.5);
        return;
      case 'superHit':
        tone(220, t, 0.24, 0.3, 'sine', 98);
        tone(659.25, t + 0.04, 0.22, 0.22, 'triangle', 1046.5);
        return;
      case 'countdown':
        tone(587.33, t, 0.12, 0.2, 'triangle');
        return;
      case 'fight':
        tone(523.25, t, 0.1, 0.22, 'triangle');
        tone(783.99, t + 0.08, 0.22, 0.26, 'triangle');
        return;
      case 'tick':
        tone(987.77, t, 0.05, 0.12, 'sine');
        return;
      case 'ko':
        tone(659.25, t, 0.18, 0.24, 'triangle', 329.63);
        tone(523.25, t + 0.16, 0.32, 0.22, 'sine', 261.63);
        return;
      case 'summon':
        [392, 523.25, 659.25, 783.99, 1046.5, 1568].forEach((hz, i) =>
          tone(hz, t + i * .105, .32, .16, i < 4 ? 'sine' : 'triangle'));
        return;
      case 'victory':
        tone(523.25, t, 0.14, 0.2, 'triangle');
        tone(659.25, t + 0.13, 0.14, 0.2, 'triangle');
        tone(783.99, t + 0.26, 0.14, 0.22, 'triangle');
        tone(1046.5, t + 0.4, 0.42, 0.26, 'sine');
        return;
    }
  }

  function playQuietSfx(name: SfxName, t: number): void {
    if (!ctx) return;
    const c = ctx;
    const dest = sfxDest();
    const soft = function (freq: number, when: number, dur: number, peak: number) {
      playOsc(c, dest, { type: 'sine', freq: freq, t: when, dur: dur, peak: peak, attack: 0.01 });
    };
    if (name === 'tap' || name === 'select' || name === 'tick') {
      soft(640, t, 0.04, 0.08);
      return;
    }
    if (name === 'correct' || name === 'heal' || name === 'chargeReady') {
      soft(659.25, t, 0.09, 0.11);
      soft(880, t + 0.07, 0.12, 0.11);
      return;
    }
    if (name === 'wrong' || name === 'timeout') {
      soft(280, t, 0.16, 0.09);
      return;
    }
    if (name === 'summon' || name === 'victory' || name === 'ko' || name === 'fight') {
      soft(523.25, t, 0.12, 0.12);
      soft(783.99, t + 0.11, 0.2, 0.12);
      return;
    }
    soft(523.25, t, 0.08, 0.09);
  }

  return {
    unlock: function () {
      if (!supported) return;
      try {
        if (!buildGraph()) return;
        resumeCtx();
        unlocked = true;
        hydrateAudioAssets();
        applyMuteNow(0.001);
        if (bgmWanted && bgmEnabled) runBgm();
      } catch (_e) {
        supported = false;
      }
    },
    play: function (name: SfxName, streak?: number) {
      if (!supported || !unlocked || !ctx || !sfxGain || !noiseBuf) return;
      try {
        if (ctx.state === 'suspended') resumeCtx();
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const prev = lastPlay[name] || 0;
        if (nowMs - prev < DEBOUNCE_MS) return;
        lastPlay[name] = nowMs;
        const custom = customBuffers[name];
        if (custom) {
          playDecodedBuffer(custom, sfxDest(), 1);
          return;
        }
        // C 大调五声音阶，六连后停在高八度。保留自定义音效优先级。
        if (name === 'correct' && streak && streak > 0) {
          const notes = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
          const freq = notes[Math.min(streak, notes.length) - 1];
          const quiet = soundStyle === 'quiet';
          playOsc(ctx, sfxDest(), {
            type: quiet ? 'sine' : 'triangle', freq, t: ctx.currentTime + 0.006,
            dur: 0.16, peak: quiet ? 0.1 : 0.21, attack: 0.006,
          });
          return;
        }
        const bundled = bundledBuffers[name];
        if (bundled) {
          playDecodedBuffer(bundled, sfxDest(), 1);
          return;
        }
        const t = ctx.currentTime + 0.006;
        if (soundStyle === 'playful') {
          playPlayfulSfx(name, t);
          return;
        }
        if (soundStyle === 'quiet') {
          playQuietSfx(name, t);
          return;
        }
        const fn = table[name];
        if (!fn) return;
        fn(t);
      } catch (_e) {}
    },
    startBgm: function (scene?: BgmScene) {
      if (!supported) return;
      if (scene === 'lobby' || scene === 'battle' || scene === 'boss' || scene === 'study' || scene === 'explore') bgmScene = scene;
      bgmWanted = true;
      try {
        if (unlocked && bgmEnabled) {
          if (!hasCustomForScene(bgmScene)) ensureBgmTrackDecoded(mappedBgmTrack(bgmScene, bgmTracks));
          runBgm();
        }
      } catch (_e) {}
    },
    getBgmScene: function (): BgmScene {
      return bgmScene;
    },
    setBgmTracks: function (map?: BgmTrackMap) {
      const next = normalizeBgmTracks(map);
      if (JSON.stringify(next) === JSON.stringify(bgmTracks)) return;
      bgmTracks = next;
      try {
        if (unlocked && bgmEnabled && bgmWanted) {
          if (!hasCustomForScene(bgmScene)) ensureBgmTrackDecoded(mappedBgmTrack(bgmScene, bgmTracks));
          if (bgmRunning) startScenePlayback(bgmScene, BGM_CROSSFADE);
          else runBgm();
        }
      } catch (_e) {}
    },
    stopBgm: function () {
      bgmWanted = false;
      bgmCombo = 0;
      syncPulse();
      try {
        haltBgm(BGM_FADE);
      } catch (_e) {}
    },
    setMuted: function (next: boolean) {
      muted = !!next;
      try {
        applyMuteNow(MUTE_FADE);
      } catch (_e) {}
    },
    setBgmEnabled: function (enabled: boolean) {
      bgmEnabled = !!enabled;
      try {
        if (!bgmEnabled) haltBgm(BGM_FADE);
        else if (bgmWanted && unlocked) runBgm();
      } catch (_e) {}
    },
    setNightQuiet: function (on: boolean) {
      const next = !!on;
      if (nightQuiet === next) return;
      nightQuiet = next;
      rampBusGain(bgmGain, effectiveBgmGain(), BGM_FADE);
      rampBusGain(sfxGain, effectiveSfxGain(), BGM_FADE);
    },
    isNightQuiet: function (): boolean {
      return nightQuiet;
    },
    setStyle: function (next: SoundStyle) {
      if (soundStyle === next) return;
      soundStyle = next;
      if (bgmRunning) {
        restartBgmSoon(0.08, 110);
      } else if (bgmWanted && bgmEnabled && unlocked) {
        runBgm();
      }
    },
    setBgmLayer: function (layer: BgmLayer, melody?: readonly number[]) {
      bgmLayer = layer;
      if (melody !== undefined) worldMelody = melody;
      if (currentPlayback && currentPlayback.synth) currentPlayback.synth.setLayer(layer, melody);
      if (bgmRunning && bgmWanted && bgmEnabled && unlocked && currentPlayback && !currentPlayback.stopped) {
        if (!hasCustomForScene(bgmScene)) {
          ensureBgmTrackDecoded(mappedBgmTrack(bgmScene, bgmTracks));
          if (currentPlayback.sourceKey !== sceneSourceInfo(bgmScene).key) {
            startScenePlayback(bgmScene, BGM_CROSSFADE);
            return;
          }
        }
      }
      applyDynamics(0.3);
      syncPulse();
    },
    getBgmLayer: function (): BgmLayer {
      return bgmLayer;
    },
    setBgmIntensity: function (combo: number) {
      const next = Math.max(0, Math.floor(Number(combo) || 0));
      const prev = bgmCombo;
      bgmCombo = next;
      if (!lowFx && next > prev && next >= 6 && unlocked && ctx && bgmRunning) playComboSparkle();
      syncPulse();
    },
    playStinger: function (name: StingerName) {
      playStinger(name === 'lose' ? 'lose' : 'win');
    },
    setBgmDuck: function (ducked: boolean, reason = 'default') {
      const wasSpeaking = bgmDuckReasons.has('speech');
      if (ducked) bgmDuckReasons.add(reason);
      else bgmDuckReasons.delete(reason);
      const speaking = bgmDuckReasons.has('speech');
      const next = bgmDuckReasons.size > 0;
      if (bgmDucked === next && wasSpeaking === speaking) return;
      bgmDucked = next;
      if (bgmRunning) {
        const fade = speaking ? 0.025 : next && !wasSpeaking ? 0.08 : 0.22;
        rampBusGain(bgmGain, effectiveBgmGain(), fade);
      }
      if (wasSpeaking !== speaking) rampBusGain(sfxGain, effectiveSfxGain(), speaking ? 0.025 : 0.15);
    },
    isBgmDucked: function (): boolean {
      return bgmDucked;
    },
    setLowFx: function (enabled: boolean) {
      lowFx = !!enabled;
      if (currentPlayback && currentPlayback.synth) currentPlayback.synth.setLowFx(lowFx);
      applyDynamics(0.2);
      syncPulse();
    },
    setCustomAudio: async function (slot: AudioSlot, data: ArrayBuffer | null, label?: string) {
      const affectsCurrent = slot === 'bgm' || slot === bgmCustomSlot(bgmScene);
      if (data === null) {
        delete customRaw[slot];
        delete customBuffers[slot];
        delete customLabels[slot];
        await deleteCustomClip(slot);
        if (affectsCurrent && (bgmRunning || bgmWanted)) restartBgmSoon(0.08, 110);
        return;
      }
      const copy = data.slice(0);
      const name = label || '自定义音效';
      customRaw[slot] = copy;
      customLabels[slot] = name;
      await saveCustomClip(slot, copy, name);
      if (buildGraph() && ctx) {
        const decoded = await decodeAudioCompat(ctx, copy);
        if (decoded && customRaw[slot] === copy) {
          customBuffers[slot] = decoded;
          if (affectsCurrent && (bgmRunning || bgmWanted)) restartBgmSoon(0.08, 110);
        }
      }
    },
    clearAllCustomAudio: async function () {
      for (const k in customRaw) delete customRaw[k as AudioSlot];
      for (const k in customBuffers) delete customBuffers[k as AudioSlot];
      for (const k in customLabels) delete customLabels[k as AudioSlot];
      await clearCustomClips();
      if (bgmRunning || bgmWanted) restartBgmSoon(0.08, 110);
    },
    getSourceKind: function (slot: AudioSlot): AudioSourceKind {
      const customScene = bgmSceneFromCustomSlot(slot);
      const bundled = slot === 'bgm'
        ? Boolean(BUNDLED_BY_SLOT.bgm || BGM_CLIPS.scenes[bgmScene])
        : customScene
          ? Boolean(BUNDLED_BY_SLOT[slot] || BGM_CLIPS.scenes[customScene])
          : Boolean(BUNDLED_BY_SLOT[slot]);
      return resolveAudioSource(
        Boolean(customRaw[slot] || customBuffers[slot]),
        bundled,
      );
    },
    getCustomLabel: function (slot: AudioSlot): string | null {
      return customLabels[slot] || null;
    },
  };
}
