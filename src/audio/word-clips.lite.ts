// 精简版构建：不内嵌任何英语 mp3，改由设备本机语音朗读。
export const IS_LITE_BUILD = true;

export function wordClip(_word: string): string | undefined {
  return undefined;
}

export function playWordClip(_url: string, finish: (ok: boolean) => void): () => void {
  const id = window.setTimeout(() => finish(false), 0);
  return () => window.clearTimeout(id);
}
