import { readKey, writeKey } from './kv';
import { rosterNames } from '../battle/roster';

export const USER_KEY = 'wordarena.user.v1';
export const GUEST_NAME = '游客';

export interface CurrentUser {
  name: string;
  guest: boolean;
  at: number;
}

/** 读取已选玩家；没有选择或数据损坏时返回 null，启动时会要求重新选择。 */
export function loadCurrentUser(): CurrentUser | null {
  const raw = readKey(USER_KEY);
  if (!raw) return null;
  try {
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object' || typeof p.guest !== 'boolean') return null;
    const at = typeof p.at === 'number' && Number.isFinite(p.at) && p.at > 0 ? p.at : 0;
    if (p.guest) return { name: '', guest: true, at };
    if (typeof p.name !== 'string') return null;
    const name = rosterNames(p.name)[0] || '';
    if (!name) return null;
    return { name, guest: false, at };
  } catch {
    return null;
  }
}

/** 保存当前玩家。名字按名单规则清洗（去空白、最多 8 字）；游客不占名字。 */
export function saveCurrentUser(rawName: string, guest: boolean, now = Date.now()): CurrentUser | null {
  let user: CurrentUser;
  if (guest) {
    user = { name: '', guest: true, at: now };
  } else {
    const name = rosterNames(rawName)[0] || '';
    if (!name) return null;
    user = { name, guest: false, at: now };
  }
  writeKey(USER_KEY, JSON.stringify(user));
  return user;
}

export function userLabel(user: CurrentUser | null): string {
  if (!user) return '未选择';
  return user.guest ? GUEST_NAME : user.name;
}

/** 写入对局设置 names.p1 的值：游客沿用匿名共用档案。 */
export function userProfileName(user: CurrentUser): string {
  return user.guest ? '' : user.name;
}
