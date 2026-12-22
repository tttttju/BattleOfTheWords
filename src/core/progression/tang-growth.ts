import { REWARDS, type Reward } from './collection';

export const TANG_REWARDS: Record<Reward['id'], string> = {
  base: '围巾小拳手', smile: '飞鱼搭档', jump: '飞行探险家', trail: '流星爪印',
  tint: '月牙护盾', entry: '晶翼骑士', royal: '十二星盘',
};

export function tangSuit(level: number) {
  if (level >= REWARDS[5].level) return 'tang-knight';
  if (level >= REWARDS[2].level) return 'tang-pilot';
  return 'tang-cat';
}
