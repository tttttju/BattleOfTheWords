// 星火学院端到端发布门禁回归（F08 / N03）：零第三方依赖，使用 Node 原生 CDP 驱动无头 Chromium。
// 覆盖完整版（full）、精简版（lite）、托管版（hosted）三条构建路径；缺任一构建产物或任一检查失败均判发布门禁不通过。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { homedir, tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.mp3': 'audio/mpeg',
  '.wasm': 'application/wasm',
};

export function findChromium(opts = {}) {
  const exists = opts.exists || existsSync;
  const env = opts.env || process.env;
  const platform = opts.platform || process.platform;
  const home = opts.home || homedir();
  const readDir = opts.readDir || readdirSync;

  if (env.CHROMIUM_PATH) {
    if (exists(env.CHROMIUM_PATH)) return env.CHROMIUM_PATH;
    throw new Error(`CHROMIUM_PATH 指向的文件不存在: ${env.CHROMIUM_PATH}`);
  }

  if (platform === 'darwin') {
    const macApps = [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      join(home, 'Applications', 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome'),
      join(home, 'Applications', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
    ];
    for (const bin of macApps) {
      if (exists(bin)) return bin;
    }
  }

  const cacheDirs = [
    join(home, '.cache', 'ms-playwright'),
    ...(platform === 'darwin' ? [join(home, 'Library', 'Caches', 'ms-playwright')] : []),
  ];
  for (const cacheDir of cacheDirs) {
    if (!exists(cacheDir)) continue;
    let dirs = [];
    try {
      dirs = readDir(cacheDir)
        .filter((d) => d.startsWith('chromium-') || d.startsWith('chromium_headless_shell-'))
        .sort()
        .reverse();
    } catch {
      continue;
    }
    for (const d of dirs) {
      const candidates = [
        join(cacheDir, d, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        join(cacheDir, d, 'chrome-mac', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        join(cacheDir, d, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
        join(cacheDir, d, 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'),
        join(cacheDir, d, 'chrome-headless-shell-mac-x64', 'chrome-headless-shell'),
        join(cacheDir, d, 'chrome-linux64', 'chrome'),
        join(cacheDir, d, 'chrome-linux', 'chrome'),
        join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
      ];
      for (const c of candidates) {
        if (exists(c)) return c;
      }
    }
  }

  const linuxBins = ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome'];
  for (const bin of linuxBins) {
    if (exists(bin)) return bin;
  }
  throw new Error('未找到 Chrome / Chromium 可执行文件，请安装浏览器或设置 CHROMIUM_PATH 环境变量');
}

export function checkBuildArtifacts(rootDir = resolve('.'), exists = existsSync) {
  const fullHtml = resolve(rootDir, 'dist', '星火学院.html');
  const liteHtml = resolve(rootDir, 'dist', '星火学院-精简版.html');
  const hostedDir = resolve(rootDir, 'dist-hosted');
  const hostedIndex = resolve(hostedDir, 'index.html');
  const hostedManifest = resolve(hostedDir, 'manifest.webmanifest');
  const hostedSw = resolve(hostedDir, 'sw.js');

  const builds = {
    full: {
      ok: exists(fullHtml),
      path: fullHtml,
      missing: exists(fullHtml) ? [] : ['dist/星火学院.html（请先运行 npm run build）'],
    },
    lite: {
      ok: exists(liteHtml),
      path: liteHtml,
      missing: exists(liteHtml) ? [] : ['dist/星火学院-精简版.html（请先运行 npm run build:lite）'],
    },
    hosted: {
      ok: exists(hostedIndex) && exists(hostedManifest) && exists(hostedSw),
      path: hostedDir,
      missing: [
        ...(!exists(hostedIndex) ? ['dist-hosted/index.html（请先运行 npm run build:hosted）'] : []),
        ...(!exists(hostedManifest) ? ['dist-hosted/manifest.webmanifest'] : []),
        ...(!exists(hostedSw) ? ['dist-hosted/sw.js'] : []),
      ],
    },
  };
  return builds;
}

export function evaluateGateReport(reports) {
  const required = ['full', 'lite', 'hosted'];
  const missingOrFailed = [];
  for (const name of required) {
    const r = reports[name];
    if (!r || r.status !== 'passed') {
      missingOrFailed.push(`${name}: ${r ? r.status + (r.error ? ' (' + r.error + ')' : '') : 'missing'}`);
    }
  }
  return {
    passed: missingOrFailed.length === 0,
    failedBuilds: missingOrFailed,
  };
}

function dirBytes(dir) {
  if (!existsSync(dir)) return 0;
  let sum = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) sum += dirBytes(p);
    else sum += statSync(p).size;
  }
  return sum;
}

class CdpClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }
  async connect() {
    await new Promise((ok, fail) => {
      this.ws.addEventListener('open', ok, { once: true });
      this.ws.addEventListener('error', fail, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: res, reject: rej } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
        else res(msg.result);
      } else if (msg.method) {
        const list = this.listeners.get(msg.method);
        if (list) list.forEach((fn) => fn(msg.params));
      }
    });
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((res, rej) => {
      this.pending.set(id, { resolve: res, reject: rej });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const res = await this.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      const desc = res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'Unknown exception';
      throw new Error(`页面脚本异常: ${desc} [expr: ${String(expr).replace(/\s+/g, ' ').slice(0, 160)}]`);
    }
    return res.result ? res.result.value : undefined;
  }
  close() {
    try {
      this.ws.close();
    } catch {
      // ignore
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(cdp, expr, timeoutMs = 10000, desc = expr) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const v = await cdp.eval(expr);
    if (v) return v;
    await sleep(100);
  }
  throw new Error(`等待超时 (${timeoutMs}ms): ${desc}`);
}

async function tapSelector(cdp, selector) {
  const ok = await cdp.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    return true;
  })()`);
  assert.equal(ok, true, `未找到可点元素: ${selector}`);
}

async function tapButtonByText(cdp, text) {
  const labels = Array.isArray(text) ? text : [text];
  const ok = await cdp.eval(`(() => {
    const labels = ${JSON.stringify(labels)};
    const btns = Array.from(document.querySelectorAll('button'));
    const el = btns.find((b) => !b.hidden && !b.disabled && b.textContent && labels.some((t) => b.textContent.includes(t)));
    if (!el) return false;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    return true;
  })()`);
  assert.equal(ok, true, `未找到按钮: ${labels.join('/')}`);
}

async function sampleFps(cdp, durationMs = 800) {
  return await cdp.eval(`new Promise(res => {
    let frames = 0; const s = performance.now();
    const step = (now) => { frames++; if (now - s >= ${durationMs}) res(Math.round(frames * 1000 / (now - s))); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  })`);
}

async function launchBrowser(chromePath, userDataDir) {
  const proc = spawn(
    chromePath,
    [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--remote-debugging-port=0',
      '--window-size=1280,720',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let stderr = '';
  const wsBrowserUrl = await new Promise((res, rej) => {
    const timer = setTimeout(() => rej(new Error('启动 Chromium 超时: ' + stderr)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        res(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      rej(new Error(`Chromium 提前退出 (${code}): ${stderr}`));
    });
  });
  const port = new URL(wsBrowserUrl).port;
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
  assert.ok(pageTarget && pageTarget.webSocketDebuggerUrl, '未获取到页面调试地址');
  return { proc, pageWsUrl: pageTarget.webSocketDebuggerUrl };
}

function solveArithmetic(prompt) {
  const m3 = String(prompt).match(/(\d+)\s*[×x*]\s*(\d+)\s*\+\s*(\d+)/);
  if (m3) return Number(m3[1]) * Number(m3[2]) + Number(m3[3]);
  const m = String(prompt).match(/(\d+)\s*([+\-×x*÷/])\s*(\d+)/);
  assert.ok(m, `无法解析家长算术题: ${prompt}`);
  const a = Number(m[1]);
  const b = Number(m[3]);
  const op = m[2];
  if (op === '+') return a + b;
  if (op === '-') return a - b;
  if (op === '×' || op === 'x' || op === '*') return a * b;
  return Math.floor(a / b);
}

async function withBrowser(chromePath, fn) {
  const profileDir = mkdtempSync(join(tmpdir(), 'word-arena-e2e-'));
  const downloadDir = join(profileDir, 'downloads');
  mkdirSync(downloadDir, { recursive: true });
  // 预先写入临时配置默认下载目录，配合 CDP 下载重定向，避免测试导出污染系统 ~/Downloads。
  const defaultPrefDir = join(profileDir, 'Default');
  mkdirSync(defaultPrefDir, { recursive: true });
  writeFileSync(
    join(defaultPrefDir, 'Preferences'),
    JSON.stringify({ download: { default_directory: downloadDir, prompt_for_download: false } }),
    'utf8',
  );
  let proc = null;
  let cdp = null;
  try {
    const launched = await launchBrowser(chromePath, profileDir);
    proc = launched.proc;
    cdp = new CdpClient(launched.pageWsUrl);
    await cdp.connect();
    const errors = [];
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Network.enable');
    try {
      await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
    } catch {
      try {
        await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloadDir });
      } catch {
        // 旧版 CDP 忽略，已由 Preferences 兜底
      }
    }
    cdp.on('Runtime.exceptionThrown', (ev) => {
      errors.push(ev.exceptionDetails?.text || 'Runtime exception');
    });
    return await fn(cdp, errors);
  } finally {
    if (cdp) cdp.close();
    if (proc) proc.kill('SIGKILL');
    // Chrome 被 SIGKILL 后可能仍在异步写临时档案目录，删除失败重试；
    // 仍失败时仅记录——临时目录由系统回收，不据此判发布失败（检查项已在 fn 内断言）。
    for (let attempt = 0; attempt < 8; attempt++) {
      try {
        rmSync(profileDir, { recursive: true, force: true, maxRetries: 5 });
        break;
      } catch (err) {
        if (attempt === 7) console.log(`[e2e] 临时目录清理未完成（不影响检查结果）：${err.message}`);
        else await new Promise((r) => setTimeout(r, 300));
      }
    }
  }
}

async function startStaticServer(rootDir) {
  const server = createServer((req, res) => {
    let pathname = '/';
    try {
      pathname = decodeURIComponent(new URL(req.url || '/', 'http://127.0.0.1').pathname);
    } catch {
      res.writeHead(400);
      res.end('bad url');
      return;
    }
    let file = join(rootDir, pathname);
    if (!file.startsWith(rootDir)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
    if (!existsSync(file)) file = join(rootDir, 'index.html');
    res.writeHead(200, {
      'content-type': MIME[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(readFileSync(file));
  });
  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return { server, url: `http://127.0.0.1:${port}/` };
}

// 打开速度门禁：不限制文件体积，改为限制打开耗时（本机 Chrome 口径）。
// bootMs 是从打开页面到可以选玩家的耗时；firstQuestionMs 是从点「一个人打」到首题出现的耗时。
export const OPEN_SPEED_LIMITS = { bootMs: 2000, firstQuestionMs: 5000 };

function assertOpenSpeed(build, bootMs, firstQuestionMs) {
  assert.ok(bootMs <= OPEN_SPEED_LIMITS.bootMs, `${build} 打开到可选玩家 ${bootMs}ms 超过 ${OPEN_SPEED_LIMITS.bootMs}ms`);
  assert.ok(firstQuestionMs <= OPEN_SPEED_LIMITS.firstQuestionMs, `${build} 首页到首题 ${firstQuestionMs}ms 超过 ${OPEN_SPEED_LIMITS.firstQuestionMs}ms`);
}

async function runFullBuild(chromePath, fullHtml) {
  const tStart = Date.now();
  const checks = [];
  let firstQuestionMs = null;
  let fps = null;
  const bytes = statSync(fullHtml).size;

  return await withBrowser(chromePath, async (cdp, errors) => {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });

    console.log('[full 1/5] 断网打开 dist/星火学院.html，选择游客进入首页 ...');
    const tBoot = Date.now();
    await cdp.send('Page.navigate', { url: pathToFileURL(fullHtml).href });
    await waitFor(cdp, "Boolean(document.querySelector('.sc-user-guest'))", 10000, '启动选人页');
    const bootMs = Date.now() - tBoot;
    console.log(`           打开到可选玩家 ${bootMs}ms`);
    assert.equal(await cdp.eval("Boolean(document.querySelector('.sc-home-solo'))"), false, '未选择玩家不应直接进入大厅');
    assert.equal(await cdp.eval("localStorage.getItem('wordarena.user.v1')"), null, '启动前不应已有玩家记录');
    await tapSelector(cdp, '.sc-user-guest');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-home-solo'))", 10000, '首页主按钮');
    assert.equal(await cdp.eval("JSON.parse(localStorage.getItem('wordarena.user.v1')).guest"), true, '游客选择未保存');

    const homeStats = await cdp.eval(`(() => {
      const today = document.querySelector('.sc-home-today');
      const solo = document.querySelector('.sc-home-solo');
      const duo = document.querySelector('.sc-home-duo');
      const parent = document.querySelector('.sc-parent-entry');
      const visibleBtns = Array.from(document.querySelectorAll('.sc-home-actions button')).filter((b) => !b.hidden).length;
      return {
        hasToday: Boolean(today), hasSolo: Boolean(solo), hasDuo: Boolean(duo), hasParent: Boolean(parent),
        soloW: solo ? solo.offsetWidth : 0, soloH: solo ? solo.offsetHeight : 0, actionBtns: visibleBtns,
      };
    })()`);
    assert.equal(homeStats.hasToday, true, '首页缺少「继续今日修炼」主推荐按钮');
    assert.equal(homeStats.hasSolo, true);
    assert.equal(homeStats.hasDuo, true);
    assert.equal(homeStats.hasParent, true);
    assert.ok(homeStats.soloW >= 360 && homeStats.soloH >= 180, '主按钮尺寸不足');
    assert.ok(homeStats.actionBtns <= 10, `首页主区按钮过多: ${homeStats.actionBtns}`);
    checks.push('offline-boot-and-home-layout');

    await tapButtonByText(cdp, '收藏室');
    await tapSelector(cdp, '.gg-open');
    await waitFor(cdp, "document.querySelector('.gg-stage img')?.naturalWidth > 0");
    assert.equal(await cdp.eval("document.querySelectorAll('.gg-card').length"), 4);
    const unlocks = await cdp.eval("localStorage.getItem('wordarena.unlocks.v1')");
    await tapButtonByText(cdp, ['看变身', '看觉醒']);
    await tapButtonByText(cdp, '免费练习');
    await tapSelector(cdp, '.gg-panel .gg-row:last-child button');
    await tapButtonByText(cdp, '结束练习');
    await tapSelector(cdp, '.gg-panel .gg-row:first-child button');
    await tapSelector(cdp, '.cl-head-left > button');
    assert.equal(await cdp.eval("localStorage.getItem('wordarena.unlocks.v1')"), unlocks);
    checks.push('guardian-preview-free-practice');

    console.log('[full 2/5] 首页一键快速开局 → 首题出现 → 答题与帧率采样 ...');
    const t0 = Date.now();
    await tapSelector(cdp, '.sc-home-solo');
    await waitFor(
      cdp,
      "document.querySelectorAll('.bt-panel-p1 .bt-option').length === 4 && !document.querySelector('.bt-panel-p1 .bt-option').disabled && document.querySelector('.bt-panel-p1 .bt-prompt')?.textContent?.trim() !== '准备迎战'",
      9000,
      '首题出现',
    );
    firstQuestionMs = Date.now() - t0;
    fps = await sampleFps(cdp, 800);
    console.log(`           首题耗时 ${firstQuestionMs}ms，采样帧率 ${fps} FPS`);
    assertOpenSpeed('完整版', bootMs, firstQuestionMs);
    checks.push('open-speed');
    await tapSelector(cdp, '.bt-panel-p1 .bt-option');
    await sleep(300);

    const metricKinds = await cdp.eval("JSON.parse(localStorage.getItem('wordarena.metrics.v1') || '[]').map(x => x.e)");
    assert.ok(metricKinds.includes('home') && metricKinds.includes('start') && metricKinds.includes('first-q'), '度量事件缺失: ' + JSON.stringify(metricKinds));
    checks.push('quick-start-answer-and-metrics');

    console.log('[full 3/5] 每日任务打卡 + 家长算术验证 → 家长中心与自动存档 ...');
    await cdp.send('Page.navigate', { url: pathToFileURL(fullHtml).href });
    await waitFor(cdp, "Boolean(document.querySelector('.ul-quest-entry'))", 8000, '回到首页');
    await tapSelector(cdp, '.ul-quest-entry');
    await waitFor(cdp, "Boolean(document.querySelector('.ul-quest-modal'))", 5000, '每日任务弹窗');
    await tapButtonByText(cdp, '回大厅');
    await sleep(150);

    await cdp.eval("localStorage.setItem('wordarena.forest.v1', JSON.stringify({ stars: [3, 2, 1] }))");
    await tapSelector(cdp, '.sc-parent-entry');
    const qText = await waitFor(cdp, "document.querySelector('.sc-pt-gate-q')?.textContent?.trim()", 5000, '家长算术题');
    const ans = solveArithmetic(qText);
    await tapButtonByText(cdp, String(ans));
    await waitFor(cdp, "Boolean(document.querySelector('.sc-parent'))", 5000, '家长中心');

    await tapButtonByText(cdp, '本机自动备份');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-snap-modal'))", 5000, '自动存档弹窗');
    const snapRows = await waitFor(cdp, "document.querySelectorAll('.sc-snap-row').length", 5000, '自动存档列表');
    assert.ok(snapRows >= 1, '进入家长中心后应生成自动快照');
    await tapButtonByText(cdp, '立即存一份');
    await waitFor(cdp, "document.querySelectorAll('.sc-snap-row').length >= 1", 5000, '手动存档后仍有列表');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);
    checks.push('parent-gate-and-snapshots');

    console.log('[full 4/5] 本周战报、匿名分析包导出与低特效模式 ...');
    await tapButtonByText(cdp, ['省电流畅模式：关', '开启低特效模式']);
    assert.equal(await cdp.eval("document.documentElement.classList.contains('low-fx')"), true, '低特效模式未生效');
    await sleep(250);
    await tapButtonByText(cdp, ['省电流畅模式：开', '关闭低特效模式']);
    assert.equal(await cdp.eval("document.documentElement.classList.contains('low-fx')"), false, '关闭低特效模式未生效');

    await tapButtonByText(cdp, '本周战报');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-wk-modal'))", 5000, '本周战报弹窗');
    assert.equal(await cdp.eval("document.querySelectorAll('.sc-wk-advice-item').length"), 3, '本周战报应展示三条行动建议');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);

    await tapButtonByText(cdp, '匿名使用反馈');
    await waitFor(
      cdp,
      "(() => { const b = Array.from(document.querySelectorAll('.sc-de-mask button')).find(x => x.textContent?.includes('全选复制')); return Boolean(b && !b.disabled); })()",
      5000,
      '匿名分析包就绪',
    );
    await tapButtonByText(cdp, '全选复制');
    const analysisJson = await waitFor(cdp, "document.querySelector('.sc-parent-textarea')?.value", 5000, '匿名分析包文本');
    const parsedAnalysis = JSON.parse(analysisJson);
    assert.equal(parsedAnalysis.kind, 'analysis');
    assert.ok(parsedAnalysis.install?.id, '应带装机 ID');
    assert.ok(Array.isArray(parsedAnalysis.metrics) && parsedAnalysis.metrics.length >= 1, '应包含度量事件');
    assert.ok(parsedAnalysis.summary && typeof parsedAnalysis.summary.firstSessionRematchDen === 'number', '应包含结构化 N01 summary');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);
    checks.push('weekly-lowfx-and-analysis-export');

    console.log('[full 5/5] 档案导出与清空后导入恢复 ...');
    await cdp.eval("localStorage.setItem('wordarena.forest.v1', JSON.stringify({ stars: [3, 2, 1] }))");
    await tapButtonByText(cdp, ['导出进度备份', '全量存档']);
    const backupJson = await waitFor(cdp, "document.querySelector('.sc-parent-textarea')?.value", 5000, '存档 JSON');
    const parsedBackup = JSON.parse(backupJson);
    assert.equal(parsedBackup.kind, 'backup');
    assert.ok(parsedBackup.keys['wordarena.forest.v1']);
    assert.ok(parsedBackup.keys['wordarena.user.v1'], '当前玩家应随存档备份');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);

    await cdp.eval('localStorage.clear()');
    assert.equal(await cdp.eval("localStorage.getItem('wordarena.forest.v1')"), null);
    await tapButtonByText(cdp, ['恢复备份文件', '从文件导入']);
    await waitFor(cdp, "Boolean(document.querySelector('.sc-parent-textarea'))", 5000, '导入文本框');
    await cdp.eval(`(() => { const ta = document.querySelector('.sc-parent-textarea'); ta.value = ${JSON.stringify(backupJson)}; })()`);
    await tapButtonByText(cdp, '检查并恢复');
    await waitFor(cdp, "!document.querySelector('.sc-parent-confirm').hidden", 5000, '确认覆盖按钮');
    await tapButtonByText(cdp, '确认替换并重启页面');
    await sleep(200);
    const restored = await cdp.eval("localStorage.getItem('wordarena.forest.v1')");
    assert.equal(restored, JSON.stringify({ stars: [3, 2, 1] }));
    checks.push('backup-and-restore');

    console.log('[full] 认识钟表专题包开局：双方题板渲染钟面 SVG ...');
    await cdp.eval(`(() => {
      const s = {
        subject: 'math', choicePackIds: { math: 'builtin-math-clock' }, choiceDifficulties: { math: 'basic' },
        chars: { p1: 'blaze', p2: 'frost' }, names: { p1: '爸爸', p2: '乐乐' }, theme: 'night',
        config: { maxHp: 10000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900], shields: 0 }
      };
      localStorage.setItem('wordarena.settings.v1', JSON.stringify(s));
      localStorage.setItem('wordarena.last-game.v1', JSON.stringify(s));
    })()`);
    await cdp.send('Page.navigate', { url: pathToFileURL(fullHtml).href });
    await waitFor(cdp, "Boolean(document.querySelector('.sc-home-duo'))", 8000, '回到首页（钟表）');
    await tapSelector(cdp, '.sc-home-duo');
    await waitFor(cdp, "document.querySelectorAll('.bt-panel-p2 .bt-option:enabled').length === 4", 9000, '钟表对战出题');
    let clockShown = false;
    for (let i = 0; i < 24; i++) {
      const state = await cdp.eval(`(() => {
        const s = (side) => {
          const p = document.querySelector('.bt-panel-' + side);
          return Boolean(p && p.querySelector('.bt-panel-clock .clock-face'));
        };
        const r = (side) => { const p = document.querySelector('.bt-panel-' + side); return p && p.querySelectorAll('.bt-option:enabled').length === 4; };
        return { p1: s('p1'), p2: s('p2'), r1: r('p1'), r2: r('p2') };
      })()`);
      if (state.p1 && state.p2) { clockShown = true; break; }
      if (!state.p1 && state.r1) await tapSelector(cdp, '.bt-panel-p1 .bt-option:enabled');
      if (!state.p2 && state.r2) await tapSelector(cdp, '.bt-panel-p2 .bt-option:enabled');
      await sleep(1350);
    }
    assert.equal(clockShown, true, '钟表专题包开局未渲染钟面');
    checks.push('clock-pack-battle-renders-clock');

    assert.deepEqual(errors, [], '完整版页面出现未捕获异常: ' + errors.join('; '));
    return {
      build: 'full',
      status: 'passed',
      artifact: fullHtml,
      bytes,
      bootMs,
      firstQuestionMs,
      fps,
      durationMs: Date.now() - tStart,
      checks,
      errors,
    };
  });
}

async function runLiteBuild(chromePath, liteHtml) {
  const tStart = Date.now();
  const checks = [];
  const bytes = statSync(liteHtml).size;

  return await withBrowser(chromePath, async (cdp, errors) => {
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    });
    console.log('[lite 1/2] 断网打开 dist/星火学院-精简版.html，选择游客进入首页 ...');
    const tBoot = Date.now();
    await cdp.send('Page.navigate', { url: pathToFileURL(liteHtml).href });
    await waitFor(cdp, "Boolean(document.querySelector('.sc-user-guest'))", 10000, '精简版启动选人页');
    const bootMs = Date.now() - tBoot;
    console.log(`           打开到可选玩家 ${bootMs}ms`);
    await tapSelector(cdp, '.sc-user-guest');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-home-solo'))", 10000, '精简版首页');
    checks.push('offline-boot-and-home');

    console.log('[lite 2/2] 精简版快速开局 → 首题出现 → 答题与帧率采样 ...');
    const t0 = Date.now();
    await tapSelector(cdp, '.sc-home-solo');
    await waitFor(
      cdp,
      "document.querySelectorAll('.bt-panel-p1 .bt-option').length === 4 && !document.querySelector('.bt-panel-p1 .bt-option').disabled && document.querySelector('.bt-panel-p1 .bt-prompt')?.textContent?.trim() !== '准备迎战'",
      9000,
      '精简版首题出现',
    );
    const firstQuestionMs = Date.now() - t0;
    const fps = await sampleFps(cdp, 800);
    console.log(`           精简版首题耗时 ${firstQuestionMs}ms，采样帧率 ${fps} FPS`);
    assertOpenSpeed('精简版', bootMs, firstQuestionMs);
    checks.push('open-speed');
    await tapSelector(cdp, '.bt-panel-p1 .bt-option');
    await sleep(250);
    checks.push('quick-start-and-answer');

    assert.deepEqual(errors, [], '精简版页面出现未捕获异常: ' + errors.join('; '));
    return {
      build: 'lite',
      status: 'passed',
      artifact: liteHtml,
      bytes,
      bootMs,
      firstQuestionMs,
      fps,
      durationMs: Date.now() - tStart,
      checks,
      errors,
    };
  });
}

async function runHostedBuild(chromePath, hostedDir) {
  const tStart = Date.now();
  const checks = [];
  const totalBytes = dirBytes(hostedDir);
  const htmlBytes = statSync(join(hostedDir, 'index.html')).size;
  const { server, url } = await startStaticServer(hostedDir);

  try {
    return await withBrowser(chromePath, async (cdp, errors) => {
      console.log(`[hosted 1/3] 访问托管版 ${url}，验证 manifest、Service Worker 与首页 ...`);
      await cdp.send('Page.navigate', { url });
      await waitFor(cdp, "Boolean(document.querySelector('.sc-user-guest'))", 10000, '托管版启动选人页');
      const pwaInfo = await cdp.eval(`(async () => {
        const hasManifest = Boolean(document.querySelector('link[rel="manifest"]'));
        const hasModels = Boolean(document.querySelector('#wa-model-urls'));
        let swReady = false;
        if ('serviceWorker' in navigator) {
          try {
            const reg = await Promise.race([
              navigator.serviceWorker.ready,
              new Promise((r) => setTimeout(() => r(null), 5000)),
            ]);
            swReady = Boolean(reg && reg.active);
          } catch {}
        }
        return { hasManifest, hasModels, swReady };
      })()`);
      assert.equal(pwaInfo.hasManifest, true, '托管版缺少 manifest 链接');
      assert.equal(pwaInfo.hasModels, true, '托管版缺少 #wa-model-urls 清单');
      assert.equal(pwaInfo.swReady, true, '托管版 Service Worker 未激活');
      checks.push('manifest-models-and-sw-active');

      await tapSelector(cdp, '.sc-user-guest');
      await waitFor(cdp, "Boolean(document.querySelector('.sc-home-solo'))", 10000, '托管版首页');
      await waitFor(cdp, "Boolean(navigator.serviceWorker.controller)", 10000, '首次加载后 SW 接管');
      checks.push('sw-controlled-page');

      console.log('[hosted 2/3] 首次进入后清空普通缓存，断网验证 PWA 离线恢复 ...');
      await cdp.send('Network.clearBrowserCache');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
      });
      const tBoot = Date.now();
      await cdp.send('Page.navigate', { url: url + '?offline-check=1' });
      await waitFor(cdp, "location.search === '?offline-check=1' && Boolean(document.querySelector('.sc-home-solo'))", 10000, '断网重开托管版首页');
      const bootMs = Date.now() - tBoot;
      console.log(`             托管版断网打开到首页 ${bootMs}ms`);
      checks.push('offline-reload-ok');

      console.log('[hosted 3/3] 托管版断网快速开局 → 首题出现 → 答题与帧率采样 ...');
      const t0 = Date.now();
      await tapSelector(cdp, '.sc-home-solo');
      await waitFor(
        cdp,
        "document.querySelectorAll('.bt-panel-p1 .bt-option').length === 4 && !document.querySelector('.bt-panel-p1 .bt-option').disabled && document.querySelector('.bt-panel-p1 .bt-prompt')?.textContent?.trim() !== '准备迎战'",
        9000,
        '托管版首题出现',
      );
      const firstQuestionMs = Date.now() - t0;
      const fps = await sampleFps(cdp, 800);
      console.log(`             托管版首题耗时 ${firstQuestionMs}ms，采样帧率 ${fps} FPS`);
      assertOpenSpeed('托管版', bootMs, firstQuestionMs);
      checks.push('open-speed');
      await tapSelector(cdp, '.bt-panel-p1 .bt-option');
      await sleep(250);
      checks.push('offline-quick-start-and-answer');

      assert.deepEqual(errors, [], '托管版页面出现未捕获异常: ' + errors.join('; '));
      return {
        build: 'hosted',
        status: 'passed',
        artifact: hostedDir,
        bytes: totalBytes,
        htmlBytes,
        swRegistered: pwaInfo.swReady,
        offlineReloadOk: true,
        bootMs,
        firstQuestionMs,
        fps,
        durationMs: Date.now() - tStart,
        checks,
        errors,
      };
    });
  } finally {
    await new Promise((r) => server.close(r));
  }
}

async function main() {
  const args = process.argv.slice(2);
  let reportDir = resolve('_reports');
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--report-dir' && args[i + 1]) reportDir = resolve(args[++i]);
    else if (args[i].startsWith('--report-dir=')) reportDir = resolve(args[i].slice('--report-dir='.length));
  }

  const chromePath = findChromium();
  console.log(`使用浏览器：${chromePath}`);
  const artifacts = checkBuildArtifacts(resolve('.'));

  const reports = {};
  const runners = [
    ['full', () => runFullBuild(chromePath, artifacts.full.path)],
    ['lite', () => runLiteBuild(chromePath, artifacts.lite.path)],
    ['hosted', () => runHostedBuild(chromePath, artifacts.hosted.path)],
  ];

  for (const [name, run] of runners) {
    if (!artifacts[name].ok) {
      const msg = '缺少构建产物（不允许跳过）：' + artifacts[name].missing.join('，');
      console.error(`[${name}] FAILED — ${msg}`);
      reports[name] = {
        build: name,
        status: 'failed',
        artifact: artifacts[name].path,
        error: msg,
        checks: [],
        errors: [msg],
      };
      continue;
    }
    try {
      reports[name] = await run();
      console.log(`[${name}] PASSED (${reports[name].checks.length} 项检查，打开 ${reports[name].bootMs}ms，首题 ${reports[name].firstQuestionMs}ms，${reports[name].fps} FPS)`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[${name}] FAILED — ${msg}`);
      reports[name] = {
        build: name,
        status: 'failed',
        artifact: artifacts[name].path,
        error: msg,
        checks: [],
        errors: [msg],
      };
    }
  }

  const gate = evaluateGateReport(reports);
  const summary = {
    ranAt: new Date().toISOString(),
    platform: process.platform,
    chromePath,
    passed: gate.passed,
    failedBuilds: gate.failedBuilds,
    builds: reports,
  };

  mkdirSync(reportDir, { recursive: true });
  writeFileSync(join(reportDir, 'e2e-report.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  for (const name of ['full', 'lite', 'hosted']) {
    writeFileSync(join(reportDir, `e2e-${name}.json`), JSON.stringify(reports[name], null, 2) + '\n', 'utf8');
  }
  console.log(`独立报告已写入：${join(reportDir, 'e2e-{full,lite,hosted,report}.json')}`);

  if (!gate.passed) {
    throw new Error('发布门禁未通过（存在失败或缺失构建）：' + gate.failedBuilds.join('; '));
  }
  console.log('三构建 E2E 发布门禁全部通过（full / lite / hosted，0 跳过，0 未捕获异常）！');
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('E2E 失败:', err);
    process.exit(1);
  });
}

export { withBrowser, waitFor, tapSelector, tapButtonByText, solveArithmetic, startStaticServer };
