// 文件名对应英文词条；各入口共享同一份内嵌音频。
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

export { playWordClip } from './clip-player';
