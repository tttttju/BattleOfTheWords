import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const BACK_BUTTON_FILES = [
  'src/ui/screens/collection.ts',
  'src/ui/common/guardian-book.ts',
  'src/ui/screens/setup.ts',
  'src/ui/screens/daily.ts',
  'src/ui/screens/forest.ts',
  'src/ui/screens/forest-camp.ts',
  'src/ui/screens/coloring.ts',
  'src/ui/screens/parent.ts',
  'src/ui/screens/user.ts',
  'src/ui/screens/lists.ts',
  'src/ui/screens/packs.ts',
  'src/ui/screens/trial.ts',
  'src/ui/screens/result.ts',
  'src/ui/battle/battle.ts',
  'src/ui/modals/unlock-modals.ts',
  'src/ui/modals/playtime-modal.ts',
  'src/ui/modals/data-export-modals.ts',
] as const;

describe('全站统一返回按钮规范', () => {
  it('所有包含返回功能的界面与弹窗均接入统一的 backButton / decorateBackButton 组件', () => {
    for (const relPath of BACK_BUTTON_FILES) {
      const src = readFileSync(resolve(relPath), 'utf8');
      expect(src, `${relPath} 应接入统一返回按钮组件`).toMatch(/back-button/);
      expect(src, `${relPath} 应调用 backButton 或 decorateBackButton`).toMatch(/\b(backButton|decorateBackButton)\s*\(/);
    }
  });

  it('统一返回按钮具备圆形左箭头徽章、浅深双主题与沉浸深色页覆盖样式', () => {
    const css = readFileSync(resolve('src/styles/screens-craft.css'), 'utf8');
    expect(css).toContain('.wa-back-btn');
    expect(css).toContain('.wa-back-icon');
    expect(css).toContain('.academy .wa-back-btn');
    expect(css).toContain('.academy .cl-room .wa-back-btn');
    expect(css).toContain('.academy .fr-map .wa-back-btn');

    const forestCss = readFileSync(resolve('src/styles/forest.css'), 'utf8');
    expect(forestCss).not.toMatch(/\.fr-head\s+span\b/);
    expect(forestCss).toContain('.fr-head > span');
  });
});
