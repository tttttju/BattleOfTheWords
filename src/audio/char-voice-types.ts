// 角色语音槽位定义（完整版与精简版共用的类型与常量，避免 lite 构建拖入 mp3 资产）。
export type CharVoiceKind = 'name' | 'call' | 'super' | 'end';

/** 跨槽抢占优先级：super > name > call > end */
export const CHAR_VOICE_PRIORITY: Record<CharVoiceKind, number> = { super: 5, name: 4, call: 3, end: 2 };

/** 槽位时长上限（秒），运行时到点 60ms 淡出截断。 */
export const CHAR_VOICE_CAP: Record<CharVoiceKind, number> = { name: 0.8, call: 1.8, super: 1.15, end: 1.6 };

/** 音色族（生成用音色卡分派，docs/character-voice.md「音色族」；运行时只用于同族撞声变速判定）。 */
export const CHAR_VOICE_FAMILY: Record<string, string> = {
  // V1 少年热血
  blaze: 'V1', volt: 'V1', wukong: 'V1', erlang: 'V1', nezha: 'V1', bao: 'V1', shark: 'V1', falcon: 'V1',
  // V2 少女清冷
  frost: 'V2', luna: 'V2', jiuwei: 'V2', dream: 'V2', pearl: 'V2', penguin: 'V2',
  // V3 幼童软萌
  sprout: 'V3', tuantuan: 'V3', paopao: 'V3', tangtang: 'V3', dou: 'V3',
  // V4 壮汉暖厚
  titan: 'V4', tide: 'V4', dune: 'V4', bajie: 'V4', wujing: 'V4', bullking: 'V4', fang: 'V4', stripe: 'V4', otter: 'V4', crab: 'V4',
  // V5 长者仙风
  ink: 'V5', bailong: 'V5', luwu: 'V5', dijiang: 'V5', basalt: 'V5', qilin: 'V5', baize: 'V5', xiezhi: 'V5', diting: 'V5',
  // V6 猛兽浑厚
  kui: 'V6', bo: 'V6', huan: 'V6', azure: 'V6', emperor: 'V6', pixiu: 'V6', suanni: 'V6', yinglong: 'V6',
  // V7 灵俏中音
  nova: 'V7', breeze: 'V7', chime: 'V7', tieshan: 'V7', jingwei: 'V7', bifang: 'V7', luoyu: 'V7', vermilion: 'V7', jade: 'V7',
  // V8 机甲电子
  zero: 'V8',
};

/** 同族撞声判定：同族时 P2 侧 playbackRate = 1.06（约高半音），跟随玩家侧。 */
export function sameVoiceFamily(a: string, b: string): boolean {
  const fa = CHAR_VOICE_FAMILY[a];
  const fb = CHAR_VOICE_FAMILY[b];
  return Boolean(fa && fb && fa === fb);
}
