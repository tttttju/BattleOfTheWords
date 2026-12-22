// 手机竖屏温和引导判定（纯函数，便于单测）：
// 仅窄屏竖屏（高 > 宽 且 宽 < 900px）且当次会话未点关闭时展示；桌面/平板横屏永不触发。
export const PORTRAIT_MAX_WIDTH = 900;

export function shouldShowPortraitGuard(width: number, height: number, dismissed: boolean): boolean {
  if (dismissed) return false;
  if (!(width > 0 && height > 0)) return false;
  return height > width && width < PORTRAIT_MAX_WIDTH;
}
