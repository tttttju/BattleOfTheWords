export const AWAKEN = { ring: 2, glow: 3, wings: 5, guardian: 8 } as const;
export const GROWTH = [
  { goal: 0, name: '幼年' }, { goal: 10, name: '成长' },
  { goal: 30, name: '闪耀' }, { goal: 60, name: '传说' },
] as const;

export function growthStage(correct: number) {
  return GROWTH.reduce((stage, step, i) => correct >= step.goal ? i : stage, 0);
}

export function awakening(streak: number) {
  return {
    ring: streak >= AWAKEN.ring, glow: streak >= AWAKEN.glow,
    wings: streak >= AWAKEN.wings, guardian: streak >= AWAKEN.guardian,
    call: streak === AWAKEN.guardian ? '星灵降临' : streak === AWAKEN.wings ? '变身觉醒'
      : streak === AWAKEN.glow ? '3连对！火热' : streak >= AWAKEN.ring ? streak + '连对' : '命中',
  };
}

export function bossPhase(hits: number, target: number) {
  if (hits >= target) return 'clear';
  if (hits * 2 >= target) return 'rage';
  return 'calm';
}
