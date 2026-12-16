// 轻量错误上报钩子：底层模块避免直接依赖 metrics，由 app 启动时接管。
type ErrorReporter = (where: string, msg: string) => void;

let reporter: ErrorReporter | null = null;
const reported = new Set<string>();
const MAX_UNIQUE_ERRORS = 30;

export function setErrorReporter(fn: ErrorReporter | null): void {
  reporter = fn;
}

export function reportError(where: string, msg: unknown): void {
  try {
    if (!reporter) return;
    const text = msg instanceof Error ? msg.message : String(msg);
    const clipped = text.slice(0, 120);
    const key = where + '|' + clipped;
    if (reported.has(key) || reported.size >= MAX_UNIQUE_ERRORS) return;
    reported.add(key);
    reporter(where, clipped);
  } catch {
    // 上报失败静默
  }
}
