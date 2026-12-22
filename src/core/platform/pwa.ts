/**
 * 托管版（HTML 里带 manifest 且为 HTTPS / localhost）才注册 Service Worker；
 * 离线单文件没有 manifest，不注册。注册失败只记日志，不影响游戏。
 */
export function registerHosted(): void {
  if (typeof navigator === 'undefined' || typeof document === 'undefined') return;
  if (!('serviceWorker' in navigator)) return;
  if (!document.querySelector('link[rel="manifest"]')) return;
  if (typeof window === 'undefined' || !window.isSecureContext) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[pwa] Service Worker 注册失败', err);
    });
  });
}
