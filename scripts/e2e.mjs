// 单词擂台端到端离线回归（F08）：零第三方依赖，使用 Node 原生 CDP 驱动无头 Chromium。
// 覆盖：断网打开单文件 → 孩子首页快速开局 → 答题 → 家长验证 → 本周战报 → 试玩数据导出 → 存档与清空后导入恢复 → 精简版验证。
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

function findChromium() {
  if (process.env.CHROMIUM_PATH && existsSync(process.env.CHROMIUM_PATH)) {
    return process.env.CHROMIUM_PATH;
  }
  const cacheDir = join(homedir(), '.cache', 'ms-playwright');
  if (existsSync(cacheDir)) {
    const dirs = readdirSync(cacheDir)
      .filter((d) => d.startsWith('chromium-') || d.startsWith('chromium_headless_shell-'))
      .sort()
      .reverse();
    for (const d of dirs) {
      const candidates = [
        join(cacheDir, d, 'chrome-linux64', 'chrome'),
        join(cacheDir, d, 'chrome-linux', 'chrome'),
        join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
      ];
      for (const c of candidates) {
        if (existsSync(c)) return c;
      }
    }
  }
  for (const bin of ['/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']) {
    if (existsSync(bin)) return bin;
  }
  throw new Error('未找到 Chromium 可执行文件，请设置 CHROMIUM_PATH 环境变量');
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
      throw new Error('页面脚本异常: ' + (res.exceptionDetails.text || JSON.stringify(res.exceptionDetails)));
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
  const ok = await cdp.eval(`(() => {
    const btns = Array.from(document.querySelectorAll('button'));
    const el = btns.find((b) => !b.hidden && !b.disabled && b.textContent && b.textContent.includes(${JSON.stringify(text)}));
    if (!el) return false;
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, pointerType: 'touch' }));
    return true;
  })()`);
  assert.equal(ok, true, `未找到按钮: ${text}`);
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

async function main() {
  const fullHtml = resolve('dist', '单词擂台.html');
  const liteHtml = resolve('dist', '单词擂台-精简版.html');
  assert.ok(existsSync(fullHtml), '缺少 dist/单词擂台.html，请先运行 npm run build');

  const chromePath = findChromium();
  const profileDir = mkdtempSync(join(tmpdir(), 'word-arena-e2e-'));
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
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    });
    cdp.on('Runtime.exceptionThrown', (ev) => {
      errors.push(ev.exceptionDetails?.text || 'Runtime exception');
    });

    // 1. 断网打开完整版单文件，首次启动必须先选择玩家（可选游客）
    console.log('[1/6] 断网打开 dist/单词擂台.html，选择游客进入首页 ...');
    await cdp.send('Page.navigate', { url: pathToFileURL(fullHtml).href });
    await waitFor(cdp, "Boolean(document.querySelector('.sc-user-guest'))", 10000, '启动选人页');
    assert.equal(await cdp.eval("Boolean(document.querySelector('.sc-home-solo'))"), false, '未选择玩家不应直接进入大厅');
    assert.equal(await cdp.eval("localStorage.getItem('wordarena.user.v1')"), null, '启动前不应已有玩家记录');
    await tapSelector(cdp, '.sc-user-guest');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-home-solo'))", 10000, '首页主按钮');
    assert.equal(await cdp.eval("JSON.parse(localStorage.getItem('wordarena.user.v1')).guest"), true, '游客选择未保存');

    const homeStats = await cdp.eval(`(() => {
      const solo = document.querySelector('.sc-home-solo');
      const duo = document.querySelector('.sc-home-duo');
      const parent = document.querySelector('.sc-parent-entry');
      const visibleBtns = Array.from(document.querySelectorAll('.sc-home-actions button')).filter((b) => !b.hidden).length;
      return {
        hasSolo: Boolean(solo),
        hasDuo: Boolean(duo),
        hasParent: Boolean(parent),
        soloW: solo ? solo.offsetWidth : 0,
        soloH: solo ? solo.offsetHeight : 0,
        actionBtns: visibleBtns,
      };
    })()`);
    assert.equal(homeStats.hasSolo, true);
    assert.equal(homeStats.hasDuo, true);
    assert.equal(homeStats.hasParent, true);
    assert.ok(homeStats.soloW >= 360 && homeStats.soloH >= 180, '主按钮尺寸不足');
    assert.ok(homeStats.actionBtns <= 10, `首页主区按钮过多: ${homeStats.actionBtns}`);

    // 新档能预览锁定英雄并练习，退出后个人进度不变。
    await tapButtonByText(cdp, '收藏室');
    await tapSelector(cdp, '.gg-open');
    await waitFor(cdp, "document.querySelector('.gg-stage img')?.naturalWidth > 0");
    assert.equal(await cdp.eval("document.querySelectorAll('.gg-card').length"), 4);
    const unlocks = await cdp.eval("localStorage.getItem('wordarena.unlocks.v1')");
    await tapButtonByText(cdp, '看觉醒');
    await tapButtonByText(cdp, '免费练习');
    await tapSelector(cdp, '.gg-panel .gg-row:last-child button');
    await tapButtonByText(cdp, '结束练习');
    await tapSelector(cdp, '.gg-panel .gg-row:first-child button');
    await tapSelector(cdp, '.cl-head > button:last-child');
    assert.equal(await cdp.eval("localStorage.getItem('wordarena.unlocks.v1')"), unlocks);

    // 2. 点击「一个人打」直达战斗，等待首题出现并作答，同时采样 1 秒帧率
    console.log('[2/6] 首页一键快速开局 → 首题出现 → 答题与帧率采样 ...');
    const t0 = Date.now();
    await tapSelector(cdp, '.sc-home-solo');
    await waitFor(
      cdp,
      "document.querySelectorAll('.bt-panel-p1 .bt-option').length === 4 && !document.querySelector('.bt-panel-p1 .bt-option').disabled && document.querySelector('.bt-panel-p1 .bt-prompt')?.textContent?.trim() !== '准备迎战'",
      9000,
      '首题出现',
    );
    const startMs = Date.now() - t0;
    const fps = await cdp.eval(`new Promise(res => {
      let frames = 0; const s = performance.now();
      const step = (now) => { frames++; if (now - s >= 800) res(Math.round(frames * 1000 / (now - s))); else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    })`);
    console.log(`      首题出现耗时 ${startMs}ms（含开场倒计时），对局采样帧率 ${fps} FPS`);
    await tapSelector(cdp, '.bt-panel-p1 .bt-option');
    await sleep(300);

    // 验证本机匿名度量已写入 open/home/start/first-q
    const metricKinds = await cdp.eval("JSON.parse(localStorage.getItem('wordarena.metrics.v1') || '[]').map(x => x.e)");
    assert.ok(metricKinds.includes('home') && metricKinds.includes('start') && metricKinds.includes('first-q'), '度量事件缺失: ' + JSON.stringify(metricKinds));

    // 3. 回到首页 → 每日任务与打卡弹窗 → 点击「家长」→ 通过算术验证进入家长中心
    console.log('[3/6] 每日任务打卡 + 家长算术验证 → 进入家长中心 ...');
    await cdp.send('Page.navigate', { url: pathToFileURL(fullHtml).href });
    await waitFor(cdp, "Boolean(document.querySelector('.ul-quest-entry'))", 8000, '回到首页（记住已选玩家）');
    await tapSelector(cdp, '.ul-quest-entry');
    await waitFor(cdp, "Boolean(document.querySelector('.ul-quest-modal'))", 5000, '每日任务弹窗');
    await tapButtonByText(cdp, '返回大厅');
    await sleep(150);

    // 自动存档需要有学习进度；先写入一份与步骤 5 相同的进度。
    await cdp.eval("localStorage.setItem('wordarena.forest.v1', JSON.stringify({ stars: [3, 2, 1] }))");
    await tapSelector(cdp, '.sc-parent-entry');
    const qText = await waitFor(cdp, "document.querySelector('.sc-pt-gate-q')?.textContent?.trim()", 5000, '家长算术题');
    const ans = solveArithmetic(qText);
    await tapButtonByText(cdp, String(ans));
    await waitFor(cdp, "Boolean(document.querySelector('.sc-parent'))", 5000, '家长中心');

    // 自动存档：进入家长中心后应已有快照，手动再存一份仍可读出
    await tapButtonByText(cdp, '自动存档与恢复');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-snap-modal'))", 5000, '自动存档弹窗');
    const snapRows = await waitFor(cdp, "document.querySelectorAll('.sc-snap-row').length", 5000, '自动存档列表');
    assert.ok(snapRows >= 1, '进入家长中心后应生成自动快照');
    await tapButtonByText(cdp, '立即存一份');
    await waitFor(cdp, "document.querySelectorAll('.sc-snap-row').length >= 1", 5000, '手动存档后仍有列表');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);

    // 4. 打开本周战报、匿名试玩数据导出、低特效模式切换
    console.log('[4/6] 本周战报、匿名试玩数据导出与低特效模式 ...');
    await tapButtonByText(cdp, '开启低特效模式');
    assert.equal(await cdp.eval("document.documentElement.classList.contains('low-fx')"), true, '低特效模式未生效');
    await sleep(300);
    await tapButtonByText(cdp, '关闭低特效模式');
    assert.equal(await cdp.eval("document.documentElement.classList.contains('low-fx')"), false, '关闭低特效模式未生效');

    await tapButtonByText(cdp, '本周战报');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-wk-modal'))", 5000, '本周战报弹窗');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);

    await tapButtonByText(cdp, '匿名分析包');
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
    await tapButtonByText(cdp, '关闭');
    await sleep(150);

    // 5. 档案导出 → 清空 localStorage → 导入并恢复
    console.log('[5/6] 档案导出与清空后导入恢复 ...');
    await cdp.eval("localStorage.setItem('wordarena.forest.v1', JSON.stringify({ stars: [3, 2, 1] }))");
    await tapButtonByText(cdp, '全量存档');
    const backupJson = await waitFor(cdp, "document.querySelector('.sc-parent-textarea')?.value", 5000, '存档 JSON');
    const parsedBackup = JSON.parse(backupJson);
    assert.equal(parsedBackup.kind, 'backup');
    assert.ok(parsedBackup.keys['wordarena.forest.v1']);
    assert.ok(parsedBackup.keys['wordarena.user.v1'], '当前玩家应随存档备份');
    await tapButtonByText(cdp, '关闭');
    await sleep(150);

    await cdp.eval('localStorage.clear()');
    assert.equal(await cdp.eval("localStorage.getItem('wordarena.forest.v1')"), null);

    await tapButtonByText(cdp, '从文件导入');
    await waitFor(cdp, "Boolean(document.querySelector('.sc-parent-textarea'))", 5000, '导入文本框');
    await cdp.eval(`(() => {
      const ta = document.querySelector('.sc-parent-textarea');
      ta.value = ${JSON.stringify(backupJson)};
    })()`);
    await tapButtonByText(cdp, '检查并导入');
    await waitFor(cdp, "!document.querySelector('.sc-parent-confirm').hidden", 5000, '确认覆盖按钮');
    await tapButtonByText(cdp, '确认覆盖并刷新');
    await sleep(200);
    const restored = await cdp.eval("localStorage.getItem('wordarena.forest.v1')");
    assert.equal(restored, JSON.stringify({ stars: [3, 2, 1] }));

    // 6. 精简版单文件离线打开验证
    if (existsSync(liteHtml)) {
      console.log('[6/6] 断网打开 dist/单词擂台-精简版.html ...');
      await cdp.send('Page.navigate', { url: pathToFileURL(liteHtml).href });
      await waitFor(cdp, "Boolean(document.querySelector('.sc-home-solo, .sc-user-guest'))", 8000, '精简版启动页');
      if (await cdp.eval("Boolean(document.querySelector('.sc-user-guest'))")) await tapSelector(cdp, '.sc-user-guest');
      await waitFor(cdp, "Boolean(document.querySelector('.sc-home-solo'))", 8000, '精简版首页');
    } else {
      console.log('[6/6] 跳过精简版（未生成 dist/单词擂台-精简版.html）');
    }

    assert.deepEqual(errors, [], '页面出现未捕获异常: ' + errors.join('; '));
    console.log('E2E 回归全部通过（0 未捕获异常）！');
  } finally {
    if (cdp) cdp.close();
    if (proc) proc.kill('SIGKILL');
    rmSync(profileDir, { recursive: true, force: true, maxRetries: 5 });
  }
}

main().catch((err) => {
  console.error('E2E 失败:', err);
  process.exit(1);
});
