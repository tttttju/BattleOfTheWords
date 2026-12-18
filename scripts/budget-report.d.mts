export const DEFAULT_BUDGETS: {
  fullMaxBytes: number;
  liteMaxBytes: number;
  hostedHtmlMaxBytes: number;
  hostedFirstScreenGzipMaxBytes: number;
  hostedMaxSingleGlbBytes: number;
};

export function collectBuildMetrics(rootDir?: string): any;
export function evaluateBudget(metrics: any, limits?: typeof DEFAULT_BUDGETS): { passed: boolean; violations: string[] };
