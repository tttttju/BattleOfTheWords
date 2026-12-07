import { describe, expect, it } from 'vitest';
import { lintRepo } from '../scripts/lint-repo.mjs';

describe('仓库可执行规则检查（替代文档铁律）', () => {
  it('全部静态规则零违规（零新增依赖 / ES2017 / Chrome 61 CSS / onTap / UTF-8 / 原创性）', () => {
    expect(lintRepo()).toEqual([]);
  });
});
