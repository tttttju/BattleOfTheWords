// 升级后的 Web Audio 物理乐器拟真 16 小节多场景合成编曲：
// 完整版缺省采样与精简版的统一兜底。支持大厅 / 对战 / 首领战 / 每日修炼 / 森林探索五种场景。
import type { BgmLayer, BgmScene, SoundStyle } from './types';

export const SYNTH_BARS = 16;
export const SYNTH_STEPS_PER_BAR = 16;
export const SYNTH_LOOP_STEPS = SYNTH_BARS * SYNTH_STEPS_PER_BAR;
export const SYNTH_SCENE_BPM: Record<BgmScene, number> = {
  lobby: 96,
  battle: 132,
  boss: 142,
  study: 84,
  explore: 104,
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
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(a + 0.004, dur));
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

// 统一 C 大调 / A 小调家族和弦进行（支持跨场景平滑过渡）
const CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
  [196.0, 246.94, 293.66], // G
];

const EXPLORE_CHORDS: number[][] = [
  [261.63, 329.63, 392.0], // C
  [196.0, 246.94, 293.66], // G
  [220.0, 261.63, 329.63], // Am
  [174.61, 220.0, 261.63], // F
];

const LOBBY_A: number[] = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33];
const LOBBY_B: number[] = [783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 523.25];
const LEAD_A: number[] = [523.25, 659.25, 783.99, 659.25, 587.33, 659.25, 783.99, 880.0];
const LEAD_B: number[] = [783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 523.25];
const BOSS_A: number[] = [110.0, 146.83, 164.81, 130.81, 110.0, 123.47, 146.83, 98.0];
const BOSS_B: number[] = [164.81, 196.0, 220.0, 196.0, 164.81, 146.83, 130.81, 123.47];
const EXPLORE_A: number[] = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 392.0];
const EXPLORE_B: number[] = [659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 659.25, 523.25];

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

  function osc(
    v: Voice,
    type: OscillatorType,
    freq: number,
    t: number,
    dur: number,
    peak: number,
    attack = 0.008,
    freqEnd?: number,
    filterFreq?: number,
    filterEnd?: number,
  ): void {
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
        f.frequency.setValueAtTime(Math.max(40, filterFreq), t);
        if (filterEnd != null) {
          f.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), t + Math.max(0.02, dur));
        }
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

  // ── 物理乐器拟真音色库 ──────────────────────────────────────────────

  // 温暖马林巴木琴：基频正弦 + 4x 泛音短木槌瞬态
  function marimba(t: number, freq: number, dur = 0.24, peak = 0.14): void {
    const v = newVoice(t, dur + 0.06);
    const s = peakScale();
    osc(v, 'sine', freq, t, dur, peak * s, 0.004);
    if (!lowFx) {
      osc(v, 'sine', freq * 4, t, Math.min(0.045, dur * 0.25), peak * 0.28 * s, 0.002);
    }
  }

  // 钢片琴 / 八音盒：微失谐双正弦 + 轻亮 2x 泛音
  function celesta(t: number, freq: number, dur = 0.36, peak = 0.09): void {
    const v = newVoice(t, dur + 0.08);
    const s = peakScale();
    osc(v, 'sine', freq, t, dur, peak * s, 0.004);
    if (!lowFx) {
      osc(v, 'sine', freq * 1.0018, t, dur * 0.9, peak * 0.45 * s, 0.005);
      osc(v, 'sine', freq * 2, t, dur * 0.45, peak * 0.22 * s, 0.003);
    }
  }

  // 拨弦贝斯（Pizzicato）：三角波 + 动态低通扫频衰减，告别生硬锯齿嗡鸣
  function pizzicato(t: number, freq: number, dur = 0.16, peak = 0.22): void {
    const v = newVoice(t, dur + 0.06);
    const s = peakScale();
    const startCut = clamp(freq * 5.5, 320, 1600);
    const endCut = clamp(freq * 1.5, 120, 420);
    osc(v, 'triangle', freq, t, dur, peak * s, 0.004, undefined, startCut, endCut);
  }

  // 竖琴拨弦（Harp）：三角波 + 柔正弦泛音，用于修炼与森林探索
  function harp(t: number, freq: number, dur = 0.42, peak = 0.085): void {
    const v = newVoice(t, dur + 0.08);
    const s = peakScale();
    osc(v, 'triangle', freq, t, dur, peak * s, 0.008, undefined, 2600, 900);
    if (!lowFx) {
      osc(v, 'sine', freq * 2, t, dur * 0.55, peak * 0.25 * s, 0.01);
    }
  }

  // 柔和木笛（Woodwind Flute）：慢起音柔正弦 + 轻 2x 气声泛音
  function flute(t: number, freq: number, dur = 0.38, peak = 0.075): void {
    const v = newVoice(t, dur + 0.08);
    const s = peakScale();
    osc(v, 'sine', freq, t, dur, peak * s, 0.028, undefined, 2800);
    if (!lowFx) {
      osc(v, 'triangle', freq * 2, t, dur * 0.85, peak * 0.14 * s, 0.04, undefined, 2200);
    }
  }

  // 温暖圆号（Brass Horn）：用于首领战英雄动机，动态滤波避免刺耳
  function brassHorn(t: number, freq: number, dur = 0.24, peak = 0.11): void {
    const v = newVoice(t, dur + 0.08);
    const s = peakScale();
    osc(v, 'sawtooth', freq, t, dur, peak * s, 0.018, undefined, 1350, 620);
  }

  // 暖弦乐铺底（Warm Pad）：微失谐双滤波三角波营造立体氛围
  function pad(t: number, chord: number[], dur: number, peak = 0.036): void {
    if (lowFx) return;
    const v = newVoice(t, dur + 0.2);
    const s = peakScale();
    const atk = Math.min(0.65, dur * 0.3);
    for (let i = 0; i < chord.length; i++) {
      osc(v, 'triangle', chord[i], t, dur, peak * s, atk, undefined, 1150);
      osc(v, 'triangle', chord[i] * 1.0023, t, dur, peak * 0.55 * s, atk, undefined, 980);
    }
  }

  // 打击乐：温润底鼓 / 轻刷子军鼓 / 沙锤
  function kick(t: number, heavy = false): void {
    const v = newVoice(t, 0.2);
    const s = peakScale();
    osc(v, 'sine', heavy ? 92 : 100, t, heavy ? 0.18 : 0.13, (heavy ? 0.58 : 0.48) * s, 0.003, heavy ? 40 : 46, 200);
    if (!lowFx) noise(v, t, 0.022, 0.06 * s, 'bandpass', 650, 1.2);
  }

  function snare(t: number): void {
    const v = newVoice(t, 0.14);
    const s = peakScale();
    noise(v, t, 0.085, 0.15 * s, 'bandpass', 1950, 1.0);
    osc(v, 'triangle', 190, t, 0.048, 0.085 * s, 0.002, 125);
  }

  function shaker(t: number, accent: boolean): void {
    if (lowFx) return;
    const v = newVoice(t, 0.055);
    const s = peakScale();
    noise(v, t, accent ? 0.032 : 0.02, (accent ? 0.028 : 0.015) * s, 'highpass', 5800, 0.8);
  }

  // ── 五大场景 16 小节编曲 ────────────────────────────────────────────

  function lobbyStep(_step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const sectionB = bar >= 8;
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0) {
      pad(t, chord, stepDur * 16 * 0.94, 0.032);
      pizzicato(t, chord[0] / 2, 0.26, 0.18);
    }
    if (inBar === 8) pizzicato(t, chord[2] / 2, 0.22, 0.13);
    if (inBar % 4 === 0) {
      const seq = sectionB ? LOBBY_B : LOBBY_A;
      const note = seq[(bar * 4 + (inBar >> 2)) % seq.length];
      if (sectionB) celesta(t, note, 0.34, 0.085);
      else marimba(t, note, 0.26, 0.11);
    }
    if (inBar === 6 || inBar === 14) {
      celesta(t, chord[2] * 2, 0.24, 0.045);
    }
    if (inBar % 4 === 2) shaker(t, false);
  }

  function battleStep(_step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const sectionB = bar >= 8;
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0 || inBar === 8) kick(t, false);
    if (bar % 4 === 3 && inBar === 10) kick(t, false);
    if (inBar === 4 || inBar === 12) snare(t);
    if (inBar % 2 === 0) shaker(t, inBar % 4 === 0);
    if (inBar === 0) pad(t, chord, stepDur * 16 * 0.9, 0.028);
    if (inBar % 2 === 0) {
      const pattern = [0, 0, 7, 0, 12, 7, 0, 4];
      const semi = pattern[(bar * 8 + (inBar >> 1)) % pattern.length];
      pizzicato(t, (chord[0] / 2) * Math.pow(2, semi / 12), 0.12, 0.21);
    }
    if (inBar % 4 === 0) {
      const lead = melody && melody.length ? melody : sectionB ? LEAD_B : LEAD_A;
      const note = lead[(bar * 4 + (inBar >> 2)) % lead.length];
      marimba(t, note, 0.22, 0.15);
      if (sectionB && !lowFx && inBar === 0) celesta(t, note * 2, 0.22, 0.045);
    }
    if (layer === 'intense' && !lowFx && inBar % 2 === 0) {
      const arp = [659.25, 783.99, 880.0, 1046.5];
      celesta(t, arp[(bar + (inBar >> 1)) % arp.length], 0.13, 0.06);
    }
    if (layer === 'boss' && !lowFx && (inBar === 0 || inBar === 6 || inBar === 10)) {
      brassHorn(t, chord[0] / 2, 0.18, 0.095);
    }
  }

  function bossStep(_step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const sectionB = bar >= 8;
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0 || inBar === 8 || (bar % 4 === 3 && inBar === 14)) kick(t, true);
    if (inBar === 4 || inBar === 12) snare(t);
    if (inBar % 2 === 0) shaker(t, inBar % 4 === 0);
    if (inBar === 0) pad(t, chord, stepDur * 16 * 0.9, 0.032);
    if (inBar % 2 === 0) {
      const ost = [0, 7, 12, 7, 0, 7, 12, 15];
      const semi = ost[(bar * 8 + (inBar >> 1)) % ost.length];
      pizzicato(t, (chord[0] / 2) * Math.pow(2, semi / 12), 0.1, 0.22);
      if (!lowFx && inBar % 4 === 0) {
        marimba(t, (chord[0] * 2) * Math.pow(2, semi / 12), 0.1, 0.055);
      }
    }
    if (inBar % 4 === 0) {
      const motif = melody && melody.length ? melody : sectionB ? BOSS_B : BOSS_A;
      const note = motif[(bar * 4 + (inBar >> 2)) % motif.length];
      brassHorn(t, note * 2, 0.22, 0.115);
    }
  }

  function studyStep(_step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0) {
      pad(t, chord, stepDur * 16 * 0.96, 0.03);
      pizzicato(t, chord[0] / 2, 0.42, 0.13);
    }
    if (inBar % 2 === 0) {
      const arp = [0, 1, 2, 1, 0, 2, 1, 2];
      const note = chord[arp[(bar * 8 + (inBar >> 1)) % arp.length] % chord.length] * 2;
      harp(t, note, 0.36, 0.075);
    }
    if (inBar === 8 && bar % 2 === 1) {
      celesta(t, chord[0] * 4, 0.5, 0.042);
    }
  }

  function exploreStep(_step: number, bar: number, inBar: number, t: number, chord: number[]): void {
    const sectionB = bar >= 8;
    const stepDur = 60 / (bpm * speed) / 4;
    if (inBar === 0) {
      pad(t, chord, stepDur * 16 * 0.92, 0.026);
      pizzicato(t, chord[0] / 2, 0.24, 0.17);
    }
    if (inBar === 6 || inBar === 12) {
      pizzicato(t, chord[1] / 2, 0.18, 0.12);
    }
    if (inBar % 4 === 2) shaker(t, inBar === 6 || inBar === 14);
    if (inBar % 4 === 0) {
      const seq = sectionB ? EXPLORE_B : EXPLORE_A;
      const note = seq[(bar * 4 + (inBar >> 2)) % seq.length];
      marimba(t, note, 0.24, 0.115);
      if (sectionB && inBar % 8 === 0) {
        flute(t, note, 0.42, 0.07);
      }
    }
    if (!lowFx && (inBar === 2 || inBar === 10)) {
      harp(t, chord[(inBar === 2 ? 1 : 2)] * 2, 0.28, 0.05);
    }
  }

  function scheduleStep(step: number, t: number): void {
    const bar = Math.floor(step / SYNTH_STEPS_PER_BAR) % SYNTH_BARS;
    const inBar = step % SYNTH_STEPS_PER_BAR;
    const chordList = scene === 'explore' ? EXPLORE_CHORDS : CHORDS;
    const chord = chordList[(bar + (scene === 'battle' && bar >= 8 ? 1 : 0)) % chordList.length];
    if (scene === 'lobby') lobbyStep(step, bar, inBar, t, chord);
    else if (scene === 'battle') battleStep(step, bar, inBar, t, chord);
    else if (scene === 'boss') bossStep(step, bar, inBar, t, chord);
    else if (scene === 'explore') exploreStep(step, bar, inBar, t, chord);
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
