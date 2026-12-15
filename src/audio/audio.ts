// Web Audio 现场合成 + 三层兼容音源（用户自定义 IndexedDB > 项目打包采样 src/assets/sfx > 内置三套合成风格）。
import {
  clearCustomClips,
  dataUrlToArrayBuffer,
  deleteCustomClip,
  loadAllCustomClips,
  resolveAudioSource,
  saveCustomClip,
} from './store';
import type { AudioSlot, AudioSourceKind, BgmLayer, IAudio, SfxName, SoundStyle } from './types';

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

const SFX_GAIN = 0.8;
const BGM_GAIN = 0.32;
const MASTER_UNMUTED = 1;
const MUTE_FADE = 0.03;
const BGM_FADE = 0.2;
const DEBOUNCE_MS = 40;
const LOOKAHEAD = 0.12;
const SCHEDULER_MS = 25;
const BPM = 150;
const STEP_DUR = 60 / BPM / 4; // 16 分音符
const STEPS_PER_BAR = 16;
const BARS = 4;
const LOOP_STEPS = STEPS_PER_BAR * BARS;
const NOISE_SECONDS = 2;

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
  let bgmWanted = false;
  let bgmRunning = false;
  let worldMelody: readonly number[] | undefined;
  let bgmLayer: BgmLayer = 'normal';
  let bgmDucked = false;
  let bgmTimer = 0;
  let bgmGen = 0;
  let nextNoteTime = 0;
  let stepIndex = 0;
  const lastPlay: { [k: string]: number } = {};
  const bgmVoices: Voice[] = [];
  let soundStyle: SoundStyle = 'arcade';
  const customRaw: Partial<Record<AudioSlot, ArrayBuffer>> = {};
  const customBuffers: Partial<Record<AudioSlot, AudioBuffer>> = {};
  const customLabels: Partial<Record<AudioSlot, string>> = {};
  const bundledBuffers: Partial<Record<AudioSlot, AudioBuffer>> = {};
  let customBgmSource: AudioBufferSourceNode | null = null;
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
              if (slot === 'bgm' && bgmRunning) {
                haltBgm(0.05);
                window.setTimeout(function () { runBgm(); }, 80);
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
    return bgmDucked ? BGM_GAIN * 0.22 : BGM_GAIN;
  }

  function applyBgmDuckNow(fadeSec: number): void {
    if (!ctx || !bgmGain || !bgmRunning) return;
    try {
      const now = ctx.currentTime;
      const cur = readGain(bgmGain, effectiveBgmGain());
      const target = effectiveBgmGain();
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(Math.max(0.0001, cur), now);
      bgmGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + fadeSec);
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
      sfxGain.gain.setValueAtTime(SFX_GAIN, ctx.currentTime);
      bgmGain = ctx.createGain();
      bgmGain.gain.setValueAtTime(BGM_GAIN, ctx.currentTime);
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

  function killBgmVoices(): void {
    if (customBgmSource) {
      try {
        customBgmSource.stop();
        customBgmSource.disconnect();
      } catch (_e) {}
      customBgmSource = null;
    }
    for (let i = 0; i < bgmVoices.length; i++) {
      const v = bgmVoices[i];
      for (let s = 0; s < v.sources.length; s++) {
        try {
          v.sources[s].stop();
        } catch (_e) {}
      }
      for (let n = 0; n < v.nodes.length; n++) {
        try {
          v.nodes[n].disconnect();
        } catch (_e) {}
      }
    }
    bgmVoices.length = 0;
  }

  function haltBgm(fadeSec: number): void {
    bgmGen += 1;
    const my = bgmGen;
    bgmRunning = false;
    if (bgmTimer) {
      window.clearInterval(bgmTimer);
      bgmTimer = 0;
    }
    if (!ctx || !bgmGain) return;
    const now = ctx.currentTime;
    try {
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(Math.max(0.0001, readGain(bgmGain, BGM_GAIN)), now);
      bgmGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch (_e) {}
    window.setTimeout(function () {
      if (my !== bgmGen) return;
      killBgmVoices();
      if (!ctx || !bgmGain) return;
      try {
        bgmGain.gain.cancelScheduledValues(ctx.currentTime);
        bgmGain.gain.setValueAtTime(BGM_GAIN, ctx.currentTime);
      } catch (_e) {}
    }, fadeSec * 1000 + 40);
  }

  function trackBgm(v: Voice, endTime: number): void {
    bgmVoices.push(v);
    v.done(endTime);
    if (bgmVoices.length > 80) {
      bgmVoices.splice(0, bgmVoices.length - 40);
    }
  }

  function kick(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = bgmDest();
    playOsc(
      ctx,
      dest,
      {
        type: 'sine',
        freq: 92,
        freqEnd: 48,
        t: t,
        dur: 0.12,
        peak: 0.62,
        attack: 0.003,
        filter: { type: 'lowpass', freq: 220 },
      },
      v,
    );
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.03,
        peak: 0.12,
        attack: 0.001,
        filter: { type: 'highpass', freq: 400, Q: 0.7 },
      },
      v,
    );
    trackBgm(v, t + 0.16);
  }

  function snare(t: number): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    const dest = bgmDest();
    playNoise(
      ctx,
      dest,
      noiseBuf,
      {
        t: t,
        dur: 0.09,
        peak: 0.22,
        attack: 0.002,
        filter: { type: 'bandpass', freq: 1800, Q: 0.9 },
      },
      v,
    );
    playOsc(
      ctx,
      dest,
      { type: 'sine', freq: 185, freqEnd: 120, t: t, dur: 0.05, peak: 0.1, attack: 0.002 },
      v,
    );
    trackBgm(v, t + 0.12);
  }

  function hat(t: number, accent: boolean): void {
    if (!ctx || !noiseBuf) return;
    const v = voice(ctx);
    playNoise(
      ctx,
      bgmDest(),
      noiseBuf,
      {
        t: t,
        dur: accent ? 0.035 : 0.025,
        peak: accent ? 0.035 : 0.02,
        attack: 0.001,
        filter: { type: 'highpass', freq: 5500, Q: 0.6 },
      },
      v,
    );
    trackBgm(v, t + 0.05);
  }

  function bass(t: number, freq: number): void {
    if (!ctx) return;
    const v = voice(ctx);
    playOsc(
      ctx,
      bgmDest(),
      {
        type: 'sawtooth',
        freq: freq,
        t: t,
        dur: 0.088,
        peak: 0.2,
        attack: 0.008,
        release: 0.05,
        filter: { type: 'lowpass', freq: 380, Q: 0.8 },
      },
      v,
    );
    trackBgm(v, t + 0.12);
  }

  function stab(t: number, freqs: number[]): void {
    if (!ctx) return;
    const v = voice(ctx);
    const dest = bgmDest();
    for (let i = 0; i < freqs.length; i++) {
      playOsc(
        ctx,
        dest,
        {
          type: 'sawtooth',
          freq: freqs[i],
          t: t,
          dur: 0.14,
          peak: 0.07,
          attack: 0.006,
          filter: { type: 'lowpass', freq: 900, Q: 0.7 },
        },
        v,
      );
    }
    trackBgm(v, t + 0.18);
  }

  // A 小调：Am / F / Dm / E，八分音符（偶数 16 分步）
  const BASS_8TH: number[] = [
    110, 110, 130.81, 110, 164.81, 130.81, 110, 98, // Am
    87.31, 87.31, 110, 87.31, 130.81, 110, 87.31, 98, // F
    73.42, 73.42, 87.31, 73.42, 110, 87.31, 73.42, 82.41, // Dm
    82.41, 82.41, 98, 82.41, 123.47, 98, 82.41, 82.41, // E
  ];

  function scheduleStep(step: number, t: number): void {
    const inBar = step % STEPS_PER_BAR;
    const bar = Math.floor(step / STEPS_PER_BAR) % BARS;
    if (soundStyle === 'playful') {
      const melody = worldMelody ?? [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 880, 783.99];
      if (inBar === 0 || inBar === 8) kick(t);
      if (inBar % 4 === 0 && ctx) {
        const idx = (bar * 2 + (inBar >> 2)) % melody.length;
        const v = voice(ctx);
        playOsc(
          ctx,
          bgmDest(),
          { type: 'triangle', freq: melody[idx], t: t, dur: 0.16, peak: 0.22, attack: 0.008 },
          v,
        );
        trackBgm(v, t + 0.2);
      }
      if (inBar % 4 === 2 && ctx) {
        const v = voice(ctx);
        playOsc(
          ctx,
          bgmDest(),
          { type: 'sine', freq: 261.63, t: t, dur: 0.12, peak: 0.16, attack: 0.005 },
          v,
        );
        trackBgm(v, t + 0.16);
      }
      return;
    }
    if (worldMelody && ctx && inBar % 4 === 0) {
      const v = voice(ctx);
      const note = worldMelody[(bar * 4 + inBar / 4) % worldMelody.length];
      playOsc(ctx, bgmDest(), { type: 'triangle', freq: note, t, dur: .18, peak: .12, attack: .01 }, v);
      trackBgm(v, t + .22);
    }
    if (inBar % 4 === 0) kick(t);
    if (inBar === 4 || inBar === 12) snare(t);
    if (inBar % 2 === 0) hat(t, inBar % 4 === 0);
    if (inBar % 2 === 0) {
      const eighth = bar * 8 + (inBar >> 1);
      bass(t, BASS_8TH[eighth]);
    }
    if (inBar === 0 && (bar === 0 || bar === 2)) {
      if (bar === 0) stab(t, [220, 261.63, 329.63]); // Am
      else stab(t, [146.83, 174.61, 220]); // Dm
    }
    // 分层音乐叠加：首领战增加深沉脉冲，紧张层（红血/决胜/狂暴）增加高频驱动琶音
    if (bgmLayer === 'boss' && ctx && (inBar === 0 || inBar === 6 || inBar === 10)) {
      const bossNotes = [82.41, 98.0, 110.0, 98.0];
      const v = voice(ctx);
      playOsc(
        ctx,
        bgmDest(),
        { type: 'sawtooth', freq: bossNotes[bar % bossNotes.length], t: t, dur: 0.14, peak: 0.14, attack: 0.006, filter: { type: 'lowpass', freq: 320 } },
        v,
      );
      trackBgm(v, t + 0.18);
    } else if (bgmLayer === 'intense' && ctx) {
      if (inBar % 2 === 1) hat(t, false);
      if (inBar % 4 === 0) {
        const arp = [659.25, 783.99, 880.0, 1046.5];
        const v = voice(ctx);
        playOsc(
          ctx,
          bgmDest(),
          { type: 'triangle', freq: arp[(bar + (inBar >> 2)) % arp.length], t: t, dur: 0.11, peak: 0.12, attack: 0.004 },
          v,
        );
        trackBgm(v, t + 0.15);
      }
    }
  }

  function schedulerTick(): void {
    if (!ctx || !bgmRunning) return;
    const horizon = ctx.currentTime + LOOKAHEAD;
    while (nextNoteTime < horizon) {
      scheduleStep(stepIndex, nextNoteTime);
      nextNoteTime += STEP_DUR;
      stepIndex = (stepIndex + 1) % LOOP_STEPS;
    }
  }

  function runBgm(): void {
    if (!ctx || !bgmGain || !unlocked || !bgmEnabled || !bgmWanted) return;
    if (bgmRunning) return;
    const bufferBgm = customBuffers.bgm || bundledBuffers.bgm;
    if (!bufferBgm && soundStyle === 'quiet') return;
    bgmGen += 1;
    killBgmVoices();
    bgmRunning = true;
    try {
      const now = ctx.currentTime;
      bgmGain.gain.cancelScheduledValues(now);
      bgmGain.gain.setValueAtTime(effectiveBgmGain(), now);
    } catch (_e) {}
    if (bufferBgm) {
      try {
        const src = ctx.createBufferSource();
        src.buffer = bufferBgm;
        src.loop = true;
        src.connect(bgmDest());
        src.start(ctx.currentTime + 0.02);
        customBgmSource = src;
      } catch (_e) {
        bgmRunning = false;
      }
      return;
    }
    nextNoteTime = ctx.currentTime + 0.05;
    stepIndex = 0;
    schedulerTick();
    bgmTimer = window.setInterval(function () {
      try {
        schedulerTick();
      } catch (_e) {}
    }, SCHEDULER_MS);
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
    startBgm: function () {
      if (!supported) return;
      bgmWanted = true;
      try {
        if (unlocked && bgmEnabled) runBgm();
      } catch (_e) {}
    },
    stopBgm: function () {
      bgmWanted = false;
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
    setStyle: function (next: SoundStyle) {
      if (soundStyle === next) return;
      soundStyle = next;
      if (bgmRunning) {
        haltBgm(0.08);
        window.setTimeout(function () {
          if (bgmWanted && bgmEnabled && unlocked) runBgm();
        }, 110);
      } else if (bgmWanted && bgmEnabled && unlocked) {
        runBgm();
      }
    },
    setBgmLayer: function (layer: BgmLayer, melody?: readonly number[]) {
      worldMelody = melody;
      bgmLayer = layer;
    },
    getBgmLayer: function (): BgmLayer {
      return bgmLayer;
    },
    setBgmDuck: function (ducked: boolean) {
      const next = !!ducked;
      if (bgmDucked === next) return;
      bgmDucked = next;
      applyBgmDuckNow(next ? 0.08 : 0.22);
    },
    isBgmDucked: function (): boolean {
      return bgmDucked;
    },
    setCustomAudio: async function (slot: AudioSlot, data: ArrayBuffer | null, label?: string) {
      if (data === null) {
        delete customRaw[slot];
        delete customBuffers[slot];
        delete customLabels[slot];
        await deleteCustomClip(slot);
        if (slot === 'bgm' && bgmRunning) {
          haltBgm(0.08);
          window.setTimeout(function () { runBgm(); }, 110);
        }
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
          if (slot === 'bgm' && bgmRunning) {
            haltBgm(0.08);
            window.setTimeout(function () { runBgm(); }, 110);
          }
        }
      }
    },
    clearAllCustomAudio: async function () {
      for (const k in customRaw) delete customRaw[k as AudioSlot];
      for (const k in customBuffers) delete customBuffers[k as AudioSlot];
      for (const k in customLabels) delete customLabels[k as AudioSlot];
      await clearCustomClips();
      if (bgmRunning) {
        haltBgm(0.08);
        window.setTimeout(function () { runBgm(); }, 110);
      }
    },
    getSourceKind: function (slot: AudioSlot): AudioSourceKind {
      return resolveAudioSource(
        Boolean(customRaw[slot] || customBuffers[slot]),
        Boolean(BUNDLED_BY_SLOT[slot]),
      );
    },
    getCustomLabel: function (slot: AudioSlot): string | null {
      return customLabels[slot] || null;
    },
  };
}
