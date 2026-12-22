import { describe, expect, it } from 'vitest';
import { resultFeedback } from '../src/core/battle/result-feedback';

describe('resultFeedback', () => {
  it('零答题不显示全对', () => {
    expect(resultFeedback(0, 0)).toBe('本局还没有答题');
    expect(resultFeedback(0, 5)).toBe('本局还没有答题');
  });

  it('全对显示夸奖', () => {
    expect(resultFeedback(5, 5)).toBe('全对，太强了！');
    expect(resultFeedback(1, 1)).toBe('全对，太强了！');
  });

  it('有错题提示再练', () => {
    expect(resultFeedback(5, 4)).toBe('这些题再练练');
    expect(resultFeedback(9, 0)).toBe('这些题再练练');
  });

  it('负数作答按零处理', () => {
    expect(resultFeedback(-1, 0)).toBe('本局还没有答题');
  });
});
