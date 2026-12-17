// 升级后的 Web Audio 16 小节多场景合成编曲：完整版缺省采样与精简版的统一兜底。
// 支持大厅 / 对战 / 首领战 / 每日修炼四种场景，按行程序推进和声与 A/B 段落。
import type { BgmLayer, BgmScene, SoundStyle } from './types';

export const SYNTH_BARS = 16;
export const SYNTH_STEPS_PER_BAR = 16;
export const SYNTH_LOOP_STEPS = SYNTH_BARS * SYNTH_STEPS_PER_BAR;
export const SYNTH_SCENE_BPM: Record<BgmScene, number> = {
  lobby: 96,
  battle: 132,
  boss: 142,
  study: 84,
};

export interface SynthTrackOptions {
  scene: BgmScene;
  style: SoundStyle;
  layer: BgmLayer;
  melody?: readonly number[];
  lowFx: boolean;
  speed: number;
}

export interface SynthTrackHandle {
  readonly scene: BgmScene;
  start(now?: number): void;
  stop(): void;
  setSpeed(rate: number): void;
  setLayer(layer: BgmLayer, melody?: readonly number[]): void;
  setStyle(style: SoundStyle): void;
  setLowFx(lowFx: boolean): void;
}

type Ctx = AudioContext;

interface Voice {
  sources: AudioScheduledSourceNode[];
  nodes: AudioNode[];
}

const LOOKAHEAD = 0.12;
const SCHEDULER_MS = 25;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function env(g: GainNode, t0: number, peak: number, attack: number, dur: number, release?: number): void {
  const p = clamp(peak, 0.0001, 1);
  const a = Math.max(0.002, attack);
  const rel = release != null ? Math.max(0.002, release) : Math.max(0.002, dur - a);
  const holdEnd = t0 + Math.max(a, dur - rel);
  try {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(p, t0 + a);
    if (holdEnd > t0 + a + 0.002) g.gain.setValueAtTime(p, holdEnd);
    g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
  } catch (_e) {}
}

function releaseVoice(v: Voice): void {
  for (let i = 0; i < v.sources.length; i++) {
    try { v.sources[i].stop(); } catch (_e) {}
  }
  for (let i = 0; i < v.nodes.length; i++) {
    try { v.nodes[i].disconnect(); } catch (_e) {}
  }
}

const CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
  [196.0, 246.94, 293.66], // G
];

const LEAD_A: number[] = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 783.99, 880.0];
const LEAD_B: number[] = [783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 523.25];
const BOSS_A: number[] = [110.0, 146.83, 164.81, 130.81, 110.0, 123.47, 146.83, 98.0];
const BOSS_B: number[] = [164.81, 196.0, 220.0, 196.0, 164.81, 146.83, 130.81, 123.47];

export function createSynthTrack(ctx: Ctx, dest: AudioNode, noiseBuf: AudioBuffer, options: SynthTrackOptions): SynthTrackHandle {
  const scene = options.scene;
  const bpm = SYNTH_SCENE_BPM[scene];
  let style: SoundStyle = options.style;
  let layer: BgmLayer = options.layer;
  let melody: readonly number[] | undefined = options.melody;
  let lowFx = options.lowFx;
  let speed = clamp(options.speed || 1, 0.8, 1.3);
  const voices: Voice[] = [];
  let alive = false;
  let timer = 0;
  let stepIndex = 0;
  let nextTime = 0;

  function newVoice(t0: number, dur: number): Voice {
    const v: Voice = { sources: [], nodes: [] };
    voices.push(v);
    if (voices.length > 96) {
      const old = voices.splice(0, voices.length - 48);
      for (let i = 0; i < old.length; i++) releaseVoice(old[i]);
    }
    const ms = Math.max(0, (t0 + dur - ctx.currentTime) * 1000) + 120;
    setTimeout(function () {
      releaseVoice(v);
      const idx = voices.indexOf(v);
      if (idx >= 0) voices.splice(idx, 1);
    }, ms);
    return v;
  }

  function osc(v: Voice, type: OscillatorType, freq: number, t: number, dur: number, peak: number, attack = 0.008, freqEnd?: number, filterFreq?: number): void {
    try {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(20, freq), t);
      if (freqEnd != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
      env(g, t, peak, attack, dur);
      o.connect(g);
      if (filterFreq != null) {
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(filterFreq, t);
        g.connect(f);
        f.connect(dest);
        v.nodes.push(f);
      } else {
        g.connect(dest);
      }
      o.start(t);
      o.stop(t + dur + 0.04);
      v.sources.push(o);
      v.nodes.push(o, g);
    } catch (_e) {}
  }

  function noise(v: Voice, t: number, dur: number, peak: number, filterType: BiquadFilterType, freq: number, q = 0.7): void {
    try {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = filterType;
      f.frequency.setValueAtTime(freq, t);
      f.Q.setValueAtTime(q, t);
      env(g, t, peak, 0.002, dur);
      src.connect(f);
      f.connect(g);
      g.connect(dest);
      src.start(t);
      src.stop(t + dur + 0.03);
      v.sources.push(src);
      v.nodes.push(src, g, f);
    } catch (_e) {}
  }

  function peakScale(): number {
    return style === 'quiet' ? 0.55 : style === 'playful' ? 0.88 : 1;
  }

  function kick(t: number, heavy = false): void {
    const v = newVoice(t, 0.2);
    const s = peakScale();
    osc(v, 'sine', heavy ? 86 : 94, t, heavy ? 0.16 : 0.12, (heavy ? 0.62 : 0.52) * s, 0.003, heavy ? 42 : 48, 220);
    if (!lowFx) noise(v, t, 0.03, 0.09 * s, 'highpass', 400);
  }

  function snare(t: number): void {
    const v = newVoice(t, 0.14);
    const s = peakScale();
    noise(v, t, 0.09, 0.19 * s, 'bandpass', 1800, 0.9);
    osc(v, 'sine', 185, t, 0.05, 0.09 * s, 0.002, 120);
  }

  function hat(t: number, accent: boolean): void {
    if (lowFx) return;
    const v = newVoice(t, 0.06);
    const s = peakScale();
    noise(v, t, accent ? 0.035 : 0.024, (accent ? 0.032 : 0.018) * s, 'highpass', 5500, 0.6);
  }

  function bass(t: number, freq: number, dur = 0.1): void {
    const v = newVoice(t, dur + 0.08);
    const s = peakScale();
    osc(v, 'sawtooth', freq, t, dur, 0.18 * s, 0.008, undefined, 380);
  }

  function pad(t: number, chord: number[], dur: number): void {
    if (lowFx) return;
    const v = newVoice(t, dur + 0.2);
    const s = peakScale();
    for (let i = 0; i < chord.length; i++) {
      osc(v, 'triangle', chord[i], t, dur, 0.045 * s, Math.min(0.8, dur * 0.35));
    }
  }

  function stab(t: number, chord: number[], dur = 0.16, peak = 0.07): void {
    const v = newVoice(t, dur + 0.08);
    const s = peakScale();
    for (let i = 0; i < chord.length; i++) {
      osc(v, 'sawtooth', chord[i], t, dur, peak * s, 0.006, undefined, 900);
    }
  }

  function lobbyStep(step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const s = peakScale();
    if (inBar === 0) {
      pad(t, chord, (60 / (bpm * speed)) * 4 * 0.92);
      bass(t, chord[0] / 4, 0.22);
    }
    if (inBar % 4 === 0) {
      const box = [523.25, 659.25, 783.99, 880.0, 1046.5, 880.0, 783.99, 659.25];
      const note = box[(bar * 4 + (inBar >> 2) + (bar >= 8 ? 2 : 0)) % box.length];
      const v = newVoice(t, 0.24);
      osc(v, 'triangle', note, t, 0.22, 0.1 * s, 0.006);
    }
    if (inBar % 8 === 4) {
      const v = newVoice(t, 0.2);
      osc(v, 'sine', chord[2] * 2, t, 0.18, 0.065 * s, 0.005);
    }
    if (inBar % 4 === 2) hat(t, false);
  }

  function battleStep(step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const s = peakScale();
    const sectionB = bar >= 8;
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0 || inBar === 8) kick(t, false);
    if (bar % 4 === 3 && inBar === 10) kick(t, false);
    if (inBar === 4 || inBar === 12) snare(t);
    if (inBar % 2 === 0) hat(t, inBar % 4 === 0);
    if (inBar === 0) pad(t, chord, stepDur * 16 * 0.9);
    if (inBar % 2 === 0) {
      const pattern = [0, 0, 7, 0, 12, 7, 0, 4];
      const semi = pattern[(bar * 8 + (inBar >> 1)) % pattern.length];
      bass(t, (chord[0] / 2) * Math.pow(2, semi / 12), 0.086);
    }
    if (inBar % 4 === 0) {
      const lead = melody && melody.length ? melody : sectionB ? LEAD_B : LEAD_A;
      const note = lead[(bar * 4 + (inBar >> 2)) % lead.length];
      const v = newVoice(t, 0.2);
      osc(v, 'triangle', note, t, 0.18, 0.14 * s, 0.005, undefined, 3200);
    }
    if (inBar === 0 && (bar === 0 || bar === 2 || (sectionB && bar === 8) || (sectionB && bar === 10))) stab(t, chord, 0.14, 0.055);
    if (layer === 'intense' && !lowFx && inBar % 4 === 0) {
      const arp = [659.25, 783.99, 880.0, 1046.5];
      const v = newVoice(t, 0.14);
      osc(v, 'triangle', arp[(bar + (inBar >> 2)) % arp.length], t, 0.12, 0.075 * s, 0.004);
    }
    if (layer === 'boss' && !lowFx && (inBar === 0 || inBar === 6 || inBar === 10)) {
      const v = newVoice(t, 0.18);
      osc(v, 'sawtooth', chord[0] / 2, t, 0.14, 0.1 * s, 0.006, undefined, 320);
    }
  }

  function bossStep(step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const s = peakScale();
    const sectionB = bar >= 8;
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0 || inBar === 8) kick(t, true);
    if (inBar === 4 || inBar === 12) snare(t);
    if (inBar % 2 === 0) hat(t, inBar % 4 === 0);
    if (inBar === 0) pad(t, chord, stepDur * 16 * 0.9);
    if (inBar % 2 === 0) {
      const ost = [0, 7, 12, 7, 0, 7, 12, 15];
      const semi = ost[(bar * 8 + (inBar >> 1)) % ost.length];
      bass(t, (chord[0] / 2) * Math.pow(2, semi / 12), 0.07);
      if (!lowFx && inBar % 4 === 0) {
        const v = newVoice(t, 0.1);
        osc(v, 'triangle', (chord[0] * 2) * Math.pow(2, semi / 12), t, 0.085, 0.035 * s, 0.003);
      }
    }
    if (inBar % 4 === 0) {
      const motif = melody && melody.length ? melody : sectionB ? BOSS_B : BOSS_A;
      const note = motif[(bar * 4 + (inBar >> 2)) % motif.length];
      const v = newVoice(t, 0.22);
      osc(v, 'sawtooth', note * 2, t, 0.18, 0.11 * s, 0.006, undefined, 1200);
    }
    if (inBar === 0 && bar % 2 === 0) stab(t, [chord[0] / 2, chord[1] / 2, chord[2] / 2], 0.2, 0.06);
  }

  function studyStep(step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const s = peakScale();
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0) {
      pad(t, chord, stepDur * 16 * 0.96);
      bass(t, chord[0] / 4, 0.4);
    }
    if (inBar % 2 === 0) {
      const arp = [0, 1, 2, 1, 0, 2, 1, 2];
      const note = chord[arp[(bar * 8 + (inBar >> 1)) % arp.length] % chord.length] * 2;
      const v = newVoice(t, 0.34);
      osc(v, 'sine', note, t, 0.3, 0.075 * s, 0.012);
    }
    if (inBar === 8 && bar % 2 === 1) {
      const v = newVoice(t, 0.5);
      osc(v, 'triangle', chord[0] * 4, t, 0.45, 0.04 * s, 0.02);
    }
  }

  function scheduleStep(step: number, t: number): void {
    const bar = Math.floor(step / SYNTH_STEPS_PER_BAR) % SYNTH_BARS;
    const inBar = step % SYNTH_STEPS_PER_BAR;
    const chord = CHORDS[(bar + (scene === 'battle' && bar >= 8 ? 1 : 0)) % CHORDS.length];
    if (scene === 'lobby') lobbyStep(step, bar, inBar, t, chord);
    else if (scene === 'battle') battleStep(step, bar, inBar, t, chord);
    else if (scene === 'boss') bossStep(step, bar, inBar, t, chord);
    else studyStep(step, bar, inBar, t, chord);
  }

  function tick(): void {
    if (!alive) return;
    const now = ctx.currentTime;
    if (nextTime < now - 0.2) nextTime = now + 0.05;
    const horizon = now + LOOKAHEAD;
    while (nextTime < horizon) {
      scheduleStep(stepIndex, nextTime);
      nextTime += 60 / (bpm * speed) / 4;
      stepIndex = (stepIndex + 1) % SYNTH_LOOP_STEPS;
    }
  }

  return {
    scene,
    start(now?: number) {
      if (alive) return;
      alive = true;
      stepIndex = 0;
      nextTime = (now != null ? now : ctx.currentTime) + 0.05;
      tick();
      timer = setInterval(function () {
        try { tick(); } catch (_e) {}
      }, SCHEDULER_MS) as any;
    },
    stop() {
      alive = false;
      if (timer) {
        clearInterval(timer as any);
        timer = 0;
      }
      for (let i = 0; i < voices.length; i++) releaseVoice(voices[i]);
      voices.length = 0;
    },
    setSpeed(rate: number) {
      speed = clamp(rate, 0.8, 1.3);
    },
    setLayer(next: BgmLayer, nextMelody?: readonly number[]) {
      layer = next;
      if (nextMelody !== undefined) melody = nextMelody;
    },
    setStyle(next: SoundStyle) {
      style = next;
    },
    setLowFx(next: boolean) {
      lowFx = !!next;
    },
  };
}
