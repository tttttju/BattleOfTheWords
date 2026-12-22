import { reportError } from '../core/platform/error-report';

let reportedClipError = false;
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
