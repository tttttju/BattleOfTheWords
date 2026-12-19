import { playWordClip, wordClip } from './word-clips';
import { beginSpeechDuck, pickEnglishVoice } from './speech';

export function localEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return null;
  try {
    return pickEnglishVoice(window.speechSynthesis.getVoices().filter(voice => voice.localService));
  } catch {
    return null;
  }
}

/** Returns a cancellation function. Cancellation never completes the question. */
export function readLocalWord(word: string, finish: (ok: boolean) => void): () => void {
  const clip = wordClip(word);
  if (!clip) return readSystemWord(word, finish);
  const release = beginSpeechDuck();
  const cancel = playWordClip(clip, ok => {
    release();
    finish(ok);
  });
  return () => {
    cancel();
    release();
  };
}

export function readSystemWord(word: string, finish: (ok: boolean) => void): () => void {
  let live = true;
  const synth = window.speechSynthesis;
  const release = beginSpeechDuck();
  const done = (ok: boolean) => {
    if (!live) return;
    live = false;
    window.clearTimeout(timer);
    release();
    if (!ok && synth) synth.cancel();
    finish(ok);
  };
  const timer = window.setTimeout(() => done(false), 15000);
  try {
    const voice = localEnglishVoice();
    if (!voice) throw new Error('missing voice');
    const utterance = new SpeechSynthesisUtterance(word);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.92;
    utterance.onend = () => done(true);
    utterance.onerror = () => done(false);
    synth.speak(utterance);
  } catch {
    window.setTimeout(() => done(false), 0);
  }
  return () => {
    if (!live) return;
    live = false;
    window.clearTimeout(timer);
    release();
    if (synth) synth.cancel();
  };
}

interface Request {
  id: number;
  word: string;
  replay: boolean;
  start(): void;
  finish(ok: boolean): void;
}

export class ListeningQueue {
  private pending: Request[] = [];
  private active?: Request;
  private cancel?: () => void;
  constructor(private read = readLocalWord) {}

  add(request: Request): void {
    if (this.active?.id === request.id || this.pending.some(item => item.id === request.id)) return;
    this.pending.push(request);
    this.pump();
  }

  remove(id?: number): void {
    this.pending = id === undefined ? [] : this.pending.filter(item => item.id !== id);
    if (this.active && (id === undefined || this.active.id === id)) {
      this.active = undefined;
      this.cancel?.();
      this.cancel = undefined;
    }
    this.pump();
  }

  private pump(): void {
    if (this.active || !this.pending.length) return;
    const first = this.pending.findIndex(item => !item.replay);
    const request = this.pending.splice(Math.max(0, first), 1)[0];
    this.active = request;
    request.start();
    this.cancel = this.read(request.word, ok => {
      if (this.active !== request) return;
      this.active = undefined;
      this.cancel = undefined;
      request.finish(ok);
      this.pump();
    });
  }
}
