import type { PlayMode, QuestionMode } from '../types';

export const QUESTION_LABELS: Record<QuestionMode, string> = {
  en2zh: '看英文选中文', zh2en: '看中文选英文', pic2en: '看图选英文',
  listen: '听英文选中文', mixed: '中英混合',
};
export const PLAY_LABELS: Record<PlayMode | 'dragon', string> = {
  duel: '双人对战', coop: '双人合作', dragon: '云海巨龙',
};
export const REVIEW_MIN = 4;
