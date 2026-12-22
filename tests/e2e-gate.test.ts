import { describe, expect, it } from 'vitest';
import { checkBuildArtifacts, evaluateGateReport, findChromium } from '../scripts/verify/e2e.mjs';

describe('E2E 发布门禁与 macOS 浏览器发现（N03）', () => {
  it('在 macOS 上自动发现系统 Google Chrome，且支持 CHROMIUM_PATH 覆盖', () => {
    const macChrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    const found = findChromium({
      platform: 'darwin',
      env: {},
      home: '/Users/tester',
      exists: (p) => p === macChrome,
      readDir: () => [],
    });
    expect(found).toBe(macChrome);

    const custom = '/custom/bin/chromium';
    const overridden = findChromium({
      platform: 'darwin',
      env: { CHROMIUM_PATH: custom },
      home: '/Users/tester',
      exists: (p) => p === custom || p === macChrome,
      readDir: () => [],
    });
    expect(overridden).toBe(custom);

    expect(() =>
      findChromium({
        platform: 'darwin',
        env: { CHROMIUM_PATH: '/does/not/exist' },
        home: '/Users/tester',
        exists: (p) => p === macChrome,
        readDir: () => [],
      }),
    ).toThrow(/CHROMIUM_PATH/);
  });

  it('缺失精简版或托管版产物时明确报告缺失，门禁绝不绿色通过', () => {
    const res = checkBuildArtifacts('/repo', (p) => p.endsWith('单词擂台.html'));
    expect(res.full.ok).toBe(true);
    expect(res.lite.ok).toBe(false);
    expect(res.lite.missing[0]).toContain('build:lite');
    expect(res.hosted.ok).toBe(false);

    const gateWithSkip = evaluateGateReport({
      full: { status: 'passed' },
      lite: { status: 'skipped' },
      hosted: { status: 'passed' },
    });
    expect(gateWithSkip.passed).toBe(false);
    expect(gateWithSkip.failedBuilds[0]).toContain('lite: skipped');

    const gateAllPassed = evaluateGateReport({
      full: { status: 'passed' },
      lite: { status: 'passed' },
      hosted: { status: 'passed' },
    });
    expect(gateAllPassed.passed).toBe(true);
    expect(gateAllPassed.failedBuilds).toEqual([]);
  });
});
