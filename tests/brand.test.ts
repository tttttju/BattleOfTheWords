import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  authorMetaContent,
  BRAND,
  buildHtmlWatermarkComment,
  coloringCreditText,
  parentFooterText,
  resolveWatermarkEnabled,
  WATERMARK_ENABLED,
} from '../src/core/platform/brand';

const REPO_ROOT = resolve(fileURLToPath(import.meta.url), '..', '..');

describe('个人水印与品牌落款（极简隐形版）', () => {
  it('默认开启水印，并正确解析环境变量开关', () => {
    expect(WATERMARK_ENABLED).toBe(true);
    expect(resolveWatermarkEnabled(undefined)).toBe(true);
    expect(resolveWatermarkEnabled('')).toBe(true);
    expect(resolveWatermarkEnabled('on')).toBe(true);
    expect(resolveWatermarkEnabled('1')).toBe(true);
    expect(resolveWatermarkEnabled('off')).toBe(false);
    expect(resolveWatermarkEnabled('OFF')).toBe(false);
    expect(resolveWatermarkEnabled('false')).toBe(false);
    expect(resolveWatermarkEnabled('0')).toBe(false);
    expect(resolveWatermarkEnabled('no')).toBe(false);
  });

  it('家长中心页脚与涂色卡落款使用单一配置真源并支持关闭', () => {
    expect(BRAND.authorLabel).toBe('github.com/tttttju');
    expect(BRAND.authorUrl).toBe('https://github.com/tttttju');

    expect(parentFooterText(false, true)).toBe('星火学院 · 完整版 · github.com/tttttju');
    expect(parentFooterText(true, true)).toBe('星火学院 · 精简版 · github.com/tttttju');
    expect(parentFooterText(false, false)).toBe('');

    expect(coloringCreditText(true)).toBe('星火学院 · github.com/tttttju');
    expect(coloringCreditText(false)).toBe('');
  });

  it('HTML 注释头与 index.html author meta 保持一致，首页不接入视觉水印', () => {
    const comment = buildHtmlWatermarkComment({ target: 'singlefile', edition: 'full', version: '0.1.0' }, true);
    expect(comment).toContain('星火学院 · Spark Academy');
    expect(comment).toContain('Author: https://github.com/tttttju');
    expect(comment).toContain('Build: singlefile / full (v0.1.0)');
    expect(buildHtmlWatermarkComment({ target: 'singlefile', edition: 'full', version: '0.1.0' }, false)).toBe('');

    const html = readFileSync(resolve(REPO_ROOT, 'index.html'), 'utf8');
    expect(html).toContain(`<meta name="author" content="${authorMetaContent()}" />`);

    const homeSrc = readFileSync(resolve(REPO_ROOT, 'src/ui/screens/home.ts'), 'utf8');
    expect(homeSrc).not.toContain('platform/brand');
  });
});
