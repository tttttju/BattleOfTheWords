export function findChromium(opts?: {
  exists?: (p: string) => boolean;
  env?: Record<string, string | undefined>;
  platform?: string;
  home?: string;
  readDir?: (p: string) => string[];
}): string;

export function checkBuildArtifacts(
  rootDir?: string,
  exists?: (p: string) => boolean,
): Record<'full' | 'lite' | 'hosted', { ok: boolean; path: string; missing: string[] }>;

export function evaluateGateReport(
  reports: Record<string, { status: string; error?: string } | undefined>,
): { passed: boolean; failedBuilds: string[] };
