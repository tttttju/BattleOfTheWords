const clips = import.meta.glob<string>('../assets/beast-voice/*.mp3', { eager: true, import: 'default' });
let current: HTMLAudioElement | undefined;

export function stopName() {
  current?.pause();
  current = undefined;
}

export function speakName(id: string, muted: boolean) {
  stopName();
  const src = clips['../assets/beast-voice/' + id + '.mp3'];
  if (muted || !src || typeof Audio === 'undefined') return;
  current = new Audio(src);
  void current.play().catch(() => { /* 静音环境仍可看拼音 */ });
}
