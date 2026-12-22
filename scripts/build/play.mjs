// 跨平台一键启动脚本：在新设备上自动安装依赖、按需构建离线单文件并打开浏览器。
// 用法：npm start [-- [--lite] [--rebuild] [--dev] [--no-open] [--help]]
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
export const REPO_ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

const BUILD_INPUT_FILES = [
  'index.html',
  'package.json',
  'package-lock.json',
  'tsconfig.json',
  'vite.config.ts',
  'scripts/build/copy-single.mjs',
];
const BUILD_INPUT_DIRS = ['src', 'public'];

export function parseArgs(argv = []) {
  const opts = {
    lite: false,
    rebuild: false,
    dev: false,
    noOpen: false,
    help: false,
  };
  for (const arg of argv) {
    if (arg === '--lite') opts.lite = true;
    else if (arg === '--rebuild' || arg === '-f') opts.rebuild = true;
    else if (arg === '--dev') opts.dev = true;
    else if (arg === '--no-open') opts.noOpen = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
  }
  return opts;
}

export function targetHtmlPath(rootDir = REPO_ROOT, lite = false) {
  return resolve(rootDir, 'dist', lite ? '星火学院-精简版.html' : '星火学院.html');
}

export function npmCommand(platform = process.platform) {
  if (platform === 'win32') return { cmd: 'npm.cmd', shell: true };
  return { cmd: 'npm', shell: false };
}

export function openCommand(target, platform = process.platform) {
  if (platform === 'darwin') return { cmd: 'open', args: [target] };
  if (platform === 'win32') return { cmd: 'cmd', args: ['/c', 'start', '', target] };
  return { cmd: 'xdg-open', args: [target] };
}

const defaultIo = {
  exists: existsSync,
  mtimeMs: (p) => statSync(p).mtimeMs,
  readDir: (p) => readdirSync(p, { withFileTypes: true }).map((entry) => ({
    name: entry.name,
    isDirectory: entry.isDirectory(),
  })),
};

export function needsInstall(rootDir = REPO_ROOT, io = {}, platform = process.platform) {
  const { exists = defaultIo.exists, mtimeMs = defaultIo.mtimeMs } = io;
  const viteBin = resolve(rootDir, 'node_modules', '.bin', platform === 'win32' ? 'vite.cmd' : 'vite');
  const installedLock = resolve(rootDir, 'node_modules', '.package-lock.json');
  if (!exists(viteBin) || !exists(installedLock)) return true;
  const rootLock = resolve(rootDir, 'package-lock.json');
  if (exists(rootLock) && mtimeMs(rootLock) > mtimeMs(installedLock)) return true;
  return false;
}

function newestMtimeInDir(dir, io) {
  let latest = 0;
  if (!io.exists(dir)) return latest;
  for (const entry of io.readDir(dir)) {
    const full = join(dir, entry.name);
    if (entry.isDirectory) {
      const sub = newestMtimeInDir(full, io);
      if (sub > latest) latest = sub;
    } else {
      const mt = io.mtimeMs(full);
      if (mt > latest) latest = mt;
    }
  }
  return latest;
}

export function needsBuild(rootDir = REPO_ROOT, lite = false, io = {}) {
  const fullIo = {
    exists: io.exists ?? defaultIo.exists,
    mtimeMs: io.mtimeMs ?? defaultIo.mtimeMs,
    readDir: io.readDir ?? defaultIo.readDir,
  };
  const target = targetHtmlPath(rootDir, lite);
  if (!fullIo.exists(target)) return true;
  const targetTime = fullIo.mtimeMs(target);
  for (const relFile of BUILD_INPUT_FILES) {
    const file = resolve(rootDir, relFile);
    if (fullIo.exists(file) && fullIo.mtimeMs(file) > targetTime) return true;
  }
  for (const relDir of BUILD_INPUT_DIRS) {
    const dir = resolve(rootDir, relDir);
    if (newestMtimeInDir(dir, fullIo) > targetTime) return true;
  }
  return false;
}

function printHelp() {
  console.log([
    '星火学院 · 一键启动脚本',
    '',
    '用法：',
    '  npm start                      # 自动装依赖、按需构建完整版并打开浏览器',
    '  npm start -- --lite            # 使用精简版离线单文件（不内嵌发音 MP3）',
    '  npm start -- --rebuild         # 强制重新构建（别名 -f）',
    '  npm start -- --dev             # 启动 Vite 开发服务器（支持热更新）',
    '  npm start -- --no-open         # 仅准备产物，不自动打开浏览器',
    '  npm start -- --help            # 显示本帮助（别名 -h）',
    '',
    '双击入口：macOS/Linux 运行 start.command，Windows 双击 start.bat。',
  ].join('\n'));
}

function runNpm(args) {
  const { cmd, shell } = npmCommand();
  const res = spawnSync(cmd, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    shell,
  });
  if (res.error) {
    console.error(`执行 ${cmd} ${args.join(' ')} 失败：${res.error.message}`);
    process.exit(1);
  }
  if ((res.status ?? 1) !== 0) {
    process.exit(res.status ?? 1);
  }
}

function openInBrowser(target) {
  const { cmd, args } = openCommand(target);
  const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
  child.on('error', (err) => {
    console.warn(`未能自动打开浏览器（${err.message}），请手动打开：${pathToFileURL(target).href}`);
  });
  child.unref();
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const nodeMajor = Number.parseInt(process.versions.node.split('.')[0], 10);
  if (nodeMajor < 20) {
    console.error(`需要 Node.js 20+，当前版本为 ${process.version}：https://nodejs.org/`);
    process.exit(1);
  }

  if (needsInstall(REPO_ROOT)) {
    console.log('首次运行或依赖已更新，正在执行 npm ci ...');
    runNpm(['ci']);
  }

  if (opts.dev) {
    const devArgs = opts.noOpen ? ['run', 'dev'] : ['run', 'dev', '--', '--open'];
    runNpm(devArgs);
    return;
  }

  const target = targetHtmlPath(REPO_ROOT, opts.lite);
  if (opts.rebuild || needsBuild(REPO_ROOT, opts.lite)) {
    console.log(opts.lite ? '正在构建精简版离线单文件 ...' : '正在构建完整版离线单文件 ...');
    runNpm(['run', opts.lite ? 'build:lite' : 'build']);
  } else {
    console.log('离线产物已是最新，跳过构建（强制重打可加 --rebuild）。');
  }

  console.log(`产物路径：${target}`);
  console.log(`打开地址：${pathToFileURL(target).href}`);

  if (!opts.noOpen) {
    openInBrowser(target);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main();
}
