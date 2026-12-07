import { describe, expect, it } from 'vitest';
import { lintRepo, lintSyntheticFixture } from '../scripts/lint-repo.mjs';

describe('仓库可执行规则检查（替代文档铁律）', () => {
  it('当前仓库全部静态规则零违规（零新增依赖 / ES2017 / Chrome 61 CSS / onTap / UTF-8 / 原创性 / 文档预算）', () => {
    expect(lintRepo()).toEqual([]);
  });

  it('能够拦截常见违规：flex+gap、ES2022 API、click 绑定、新增依赖、文档膨胀', () => {
    const errs = lintSyntheticFixture({
      'package.json': JSON.stringify({ dependencies: { lodash: '^4.0.0' }, devDependencies: { typescript: '^5.6.3' } }),
      'src/ui/demo.ts': "const x = structuredClone({}); btn.addEventListener('click', () => {});",
      'src/styles/demo.css': '.bad { display: flex; gap: 12px; } .bad2:has(span) { color: red; }',
      'AGENTS.md': 'x'.repeat(1200),
    });
    expect(errs.some((e) => e.includes('runtime dependencies'))).toBe(true);
    expect(errs.some((e) => e.includes('structuredClone'))).toBe(true);
    expect(errs.some((e) => e.includes("addEventListener('click'"))).toBe(true);
    expect(errs.some((e) => e.includes('uses gap'))).toBe(true);
    expect(errs.some((e) => e.includes(':has()'))).toBe(true);
    expect(errs.some((e) => e.includes('1024-byte prose budget'))).toBe(true);
  });
});
