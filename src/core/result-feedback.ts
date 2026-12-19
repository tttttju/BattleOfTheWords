/** 结算错题区反馈文案（质量收尾 · 评审 P0-3）：零答题不再误报「全对」。 */

export function resultFeedback(answered: number, correct: number): string {
  if (!(answered > 0)) return '本局还没有答题';
  if (correct >= answered) return '全对，太强了！';
  return '这些题再练练';
}
