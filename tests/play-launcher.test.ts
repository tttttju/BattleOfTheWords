import { describe, expect, it } from 'vitest';
import {
  needsBuild,
  needsInstall,
  npmCommand,
  openCommand,
  parseArgs,
  targetHtmlPath,
  type PlayDirEntry,
} from '../scripts/build/play.mjs';

function makeMockFs(files: Record<string, number>, dirs: Record<string, PlayDirEntry[]> = {}) {
  return {
    exists: (p: string) => p in files || p in dirs,
    mtimeMs: (p: string) => files[p] ?? 0,
    readDir: (p: string) => dirs[p] ?? [],
  };
}

describe('一键启动脚本 scripts/build/play.mjs', () => {
  it('parseArgs 支持默认与全部开关组合', () => {
    expect(parseArgs([])).toEqual({
      lite: false,
      rebuild: false,
      dev: false,
      noOpen: false,
      help: false,
    });
    expect(parseArgs(['--lite', '-f', '--no-open'])).toEqual({
      lite: true,
      rebuild: true,
      dev: false,
      noOpen: true,
      help: false,
    });
    expect(parseArgs(['--dev', '--rebuild', '-h'])).toEqual({
      lite: false,
      rebuild: true,
      dev: true,
      noOpen: false,
      help: true,
    });
  });

  it('targetHtmlPath 返回更名后的完整版与精简版路径', () => {
    expect(targetHtmlPath('/repo', false)).toBe('/repo/dist/星火学院.html');
    expect(targetHtmlPath('/repo', true)).toBe('/repo/dist/星火学院-精简版.html');
  });

  it('needsInstall 在缺依赖、缺锁文件记录或 lockfile 更新时返回 true', () => {
    expect(needsInstall('/repo', makeMockFs({}), 'linux')).toBe(true);
    expect(
      needsInstall(
        '/repo',
        makeMockFs({
          '/repo/node_modules/.bin/vite': 10,
        }),
        'linux',
      ),
    ).toBe(true);
    expect(
      needsInstall(
        '/repo',
        makeMockFs({
          '/repo/node_modules/.bin/vite': 10,
          '/repo/node_modules/.package-lock.json': 10,
          '/repo/package-lock.json': 20,
        }),
        'linux',
      ),
    ).toBe(true);
    expect(
      needsInstall(
        '/repo',
        makeMockFs({
          '/repo/node_modules/.bin/vite': 10,
          '/repo/node_modules/.package-lock.json': 20,
          '/repo/package-lock.json': 20,
        }),
        'linux',
      ),
    ).toBe(false);
    expect(
      needsInstall(
        '/repo',
        makeMockFs({
          '/repo/node_modules/.bin/vite.cmd': 10,
          '/repo/node_modules/.package-lock.json': 20,
          '/repo/package-lock.json': 20,
        }),
        'win32',
      ),
    ).toBe(false);
  });

  it('needsBuild 在缺产物或源文件更新时返回 true，最新时跳过', () => {
    const target = '/repo/dist/星火学院.html';
    expect(needsBuild('/repo', false, makeMockFs({}))).toBe(true);
    expect(
      needsBuild(
        '/repo',
        false,
        makeMockFs(
          {
            [target]: 100,
            '/repo/src/app.ts': 101,
          },
          {
            '/repo/src': [{ name: 'app.ts', isDirectory: false }],
          },
        ),
      ),
    ).toBe(true);
    expect(
      needsBuild(
        '/repo',
        false,
        makeMockFs(
          {
            [target]: 100,
            '/repo/package.json': 90,
            '/repo/src/core/types.ts': 95,
          },
          {
            '/repo/src': [{ name: 'core', isDirectory: true }],
            '/repo/src/core': [{ name: 'types.ts', isDirectory: false }],
          },
        ),
      ),
    ).toBe(false);
  });

  it('openCommand 与 npmCommand 适配 darwin / win32 / linux', () => {
    expect(openCommand('/a/b.html', 'darwin')).toEqual({ cmd: 'open', args: ['/a/b.html'] });
    expect(openCommand('C:\\a\\b.html', 'win32')).toEqual({
      cmd: 'cmd',
      args: ['/c', 'start', '', 'C:\\a\\b.html'],
    });
    expect(openCommand('/a/b.html', 'linux')).toEqual({ cmd: 'xdg-open', args: ['/a/b.html'] });

    expect(npmCommand('win32')).toEqual({ cmd: 'npm.cmd', shell: true });
    expect(npmCommand('darwin')).toEqual({ cmd: 'npm', shell: false });
    expect(npmCommand('linux')).toEqual({ cmd: 'npm', shell: false });
  });
});
