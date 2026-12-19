// 文件名对应英文词条；各入口共享同一份内嵌音频。
import { reportError } from '../core/error-report';

let reportedClipError = false;
const clips = import.meta.glob<string>('../assets/voice/*/*.mp3', { eager: true, import: 'default' });

const byWord = new Map<string, string>();
for (const path of Object.keys(clips)) {
  const name = path.slice(path.lastIndexOf('/') + 1, -4);
  byWord.set(name, clips[path]);
}

export const IS_LITE_BUILD = false;

export function wordClip(word: string): string | undefined {
  return byWord.get(word.trim().toLowerCase());
}

export function playWordClip(url: string, finish: (ok: boolean) => void): () => void {
  let audio: HTMLAudioElement;
  try {
    audio = new Audio(url);
  } catch {
    const failureTimer = window.setTimeout(() => finish(false), 0);
    return () => window.clearTimeout(failureTimer);
  }
  let live = true;
  const stop = () => {
    live = false;
    window.clearTimeout(timer);
    audio.onended = null;
    audio.onerror = null;
    audio.pause();
  };
  const done = (ok: boolean) => {
    if (!live) return;
    stop();
    finish(ok);
  };
  const timer = window.setTimeout(() => done(false), 15000);
  audio.onended = () => done(true);
  audio.onerror = () => {
    if (!reportedClipError) {
      reportedClipError = true;
      reportError('audio', 'clip decode failed');
    }
    done(false);
  };
  try {
    const started = audio.play();
    if (started) started.catch(() => done(false));
  } catch {
    window.setTimeout(() => done(false), 0);
  }
  return stop;
}
