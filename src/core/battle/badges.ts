import type { PlayerSummary } from '../types';

export interface PlayerBadge {
  title: string;
  cheer: string;
}

/** 根据单局实际表现颁发称号与鼓励文案（胜负双方皆有正向反馈）。maxHp 传入满血值用于判定「完美胜利」。 */
export function pickPlayerBadge(
  sum: PlayerSummary,
  isWinner: boolean,
  isDraw: boolean,
  maxHp = 0,
): PlayerBadge {
  if (sum.answered >= 3 && sum.wrong === 0 && sum.timeouts === 0) {
    return { title: '零失误大师', cheer: '一题未错，太稳啦！' };
  }
  if (isWinner && !isDraw && maxHp > 0 && sum.hpLeft >= maxHp) {
    return { title: '完美胜利', cheer: '一滴血没掉，赢得漂亮！' };
  }
  if (isWinner && !isDraw && sum.hpLeft > 0 && sum.hpLeft <= 200) {
    return { title: '绝地翻盘', cheer: '稳住关键一击！' };
  }
  if (sum.maxCombo >= 5) {
    return { title: '连击小达人', cheer: '一口气连对 ' + sum.maxCombo + ' 题！' };
  }
  if (sum.answered >= 4 && sum.accuracy >= 0.85) {
    return { title: '神准射手', cheer: '正确率 ' + Math.round(sum.accuracy * 100) + '%！' };
  }
  if (!isWinner && !isDraw && sum.correct >= 5) {
    return { title: '越战越勇', cheer: '答对 ' + sum.correct + ' 题，进步真大！' };
  }
  if (sum.damageDealt >= 1500) {
    return { title: '火力全开', cheer: '打出 ' + sum.damageDealt + ' 点伤害！' };
  }
  if (isDraw) {
    return { title: '势均力敌', cheer: '旗鼓相当的好对手！' };
  }
  if (isWinner) {
    return { title: '本局冠军', cheer: '状态超棒，继续保持！' };
  }
  return {
    title: '勇敢挑战者',
    cheer: sum.correct > 0 ? '答对 ' + sum.correct + ' 题，下局更强！' : '再接再厉，下局加油！',
  };
}
