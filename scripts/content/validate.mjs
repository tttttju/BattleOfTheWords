// 多学科四选一题库自动校验入口（F07）
import { spawnSync } from 'node:child_process';

const res = spawnSync('npx', ['vitest', 'run', 'tests/content-validate.test.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(res.status ?? 1);
