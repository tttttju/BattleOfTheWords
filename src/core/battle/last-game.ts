import { readKey, writeKey } from '../platform/kv';
import { parseSettings } from '../platform/storage';
import { CHOICE_SUBJECTS, type Settings } from '../types';

const KEY = 'wordarena.last-game.v1';

// 只保存上一次实际开战的设置。重新开局时从本机加载题库，不复制题目和答题记录。
export function rememberGame(settings: Settings) {
  writeKey(KEY, JSON.stringify(settings));
}

/** 同步大厅换人/收藏室换将到上次开局快照，确保首页一键开打立即生效。 */
export function syncLastGame(patch: Partial<Pick<Settings, 'names' | 'chars'>>): void {
  const prev = lastGame();
  if (!prev) return;
  rememberGame({
    ...prev,
    ...(patch.names ? { names: { ...prev.names, ...patch.names } } : {}),
    ...(patch.chars ? { chars: { ...prev.chars, ...patch.chars } } : {}),
  });
}

export function lastGame(): Settings | null {
  const raw = readKey(KEY);
  if (!raw) return null;
  try {
    const item = JSON.parse(raw);
    const settings = parseSettings(raw);
    if (!item?.config || item.config.mode !== settings.config.mode ||
        ![3000, 5000, 10000].includes(settings.config.maxHp) ||
        ![0, 5, 8, 10, 15].includes(settings.config.timePerQuestion) ||
        !item.chars || item.chars.p1 !== settings.chars.p1 || item.chars.p2 !== settings.chars.p2) return null;
    if (settings.subject === 'english') {
      if (!settings.lastListId || (settings.selectedListIds && !settings.selectedListIds.length)) return null;
    } else if (!settings.subject || !CHOICE_SUBJECTS.includes(settings.subject) || !settings.choicePackIds?.[settings.subject]) return null;
    return settings;
  } catch { return null; }
}
