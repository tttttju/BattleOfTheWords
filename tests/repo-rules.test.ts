import { describe, expect, it } from 'vitest';
import { lintRepo, lintSyntheticFixture } from '../scripts/check/lint-repo.mjs';

describe('仓库可执行规则检查（替代文档铁律）', () => {
  it('当前仓库全部静态规则零违规（零新增依赖 / ES2017 / Chrome 61 CSS / onTap / UTF-8 / 原创性 / 文档预算）', () => {
    expect(lintRepo()).toEqual([]);
  });

  it('新增角色不能漏画、复用同一张画稿或放空文件', () => {
    const errors = lintSyntheticFixture({
      'src/assets/chars/new-idle.webp': '',
      'src/assets/coloring/new-3.webp': 'RIFF0000WEBP',
      'src/assets/coloring/new-5.webp': 'RIFF0000WEBP',
      'src/assets/coloring/new-10.webp': '',
    });
    expect(errors).toContain('src/assets/coloring/new-15.webp: missing coloring card');
    expect(errors).toContain('src/assets/coloring/new-10.webp: invalid WebP header');
    expect(errors).toContainEqual(expect.stringContaining('new-5.webp: duplicate coloring card'));
  });

  it('AGENTS.md 按 UTF-8 字节计量，允许 4096 字节，超出一字节即报错', () => {
    const atLimit = '字'.repeat(1365) + 'a';
    expect(lintSyntheticFixture({ 'AGENTS.md': atLimit })).toEqual([]);
    const errors = lintSyntheticFixture({ 'AGENTS.md': atLimit + 'b' });
    expect(errors).toEqual([expect.stringContaining('4097 bytes exceeds 4096-byte prose budget')]);
  });

  it('能够拦截常见违规：flex+gap、ES2022 API、click 绑定、新增依赖', () => {
    const errs = lintSyntheticFixture({
      'package.json': JSON.stringify({ dependencies: { lodash: '^4.0.0' }, devDependencies: { typescript: '^5.6.3' } }),
      'src/ui/demo.ts': "const x = structuredClone({}); btn.addEventListener('click', () => {});",
      'src/styles/demo.css': '.bad { display: flex; gap: 12px; } .bad2:has(span) { color: red; }',
    });
    expect(errs.some((e) => e.includes('runtime dependencies'))).toBe(true);
    expect(errs.some((e) => e.includes('structuredClone'))).toBe(true);
    expect(errs.some((e) => e.includes("addEventListener('click'"))).toBe(true);
    expect(errs.some((e) => e.includes('uses gap'))).toBe(true);
    expect(errs.some((e) => e.includes(':has()'))).toBe(true);
  });
});
