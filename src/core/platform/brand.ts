import brandData from '../../../config/brand.json';

export interface BrandInfo {
  readonly projectName: string;
  readonly projectNameEn: string;
  readonly author: string;
  readonly authorLabel: string;
  readonly authorUrl: string;
}

export const BRAND: BrandInfo = Object.freeze({
  projectName: brandData.projectName,
  projectNameEn: brandData.projectNameEn,
  author: brandData.author,
  authorLabel: brandData.authorLabel,
  authorUrl: brandData.authorUrl,
});

export function resolveWatermarkEnabled(raw?: string): boolean {
  if (!raw) return true;
  return !/^(0|false|off|no)$/i.test(raw.trim());
}

/** 编译期水印开关（默认开启，传 WATERMARK=off 可关闭）。 */
export const WATERMARK_ENABLED: boolean =
  typeof __WATERMARK__ === 'undefined' ? true : Boolean(__WATERMARK__);

export function authorMetaContent(): string {
  return `${BRAND.author} (${BRAND.authorUrl})`;
}

export function parentFooterText(isLite: boolean, enabled = WATERMARK_ENABLED): string {
  if (!enabled) return '';
  return `${BRAND.projectName} · ${isLite ? '精简版' : '完整版'} · ${BRAND.authorLabel}`;
}

export function coloringCreditText(enabled = WATERMARK_ENABLED): string {
  if (!enabled) return '';
  return `${BRAND.projectName} · ${BRAND.authorLabel}`;
}

export function buildHtmlWatermarkComment(
  meta: { target: string; edition: string; version: string },
  enabled = WATERMARK_ENABLED,
): string {
  if (!enabled) return '';
  return [
    '<!--',
    `  ${BRAND.projectName} · ${BRAND.projectNameEn}`,
    `  Author: ${BRAND.authorUrl}`,
    `  Build: ${meta.target} / ${meta.edition} (v${meta.version})`,
    '-->',
  ].join('\n');
}
