// 录宣传视频：无头 Edge 打开游戏，用标签页自录（getDisplayMedia + MediaRecorder）把画面和游戏声音一起录成 MP4。
// 用法：先 `npx vite --port 5198` 起开发服务器，再
//   node scripts/media/record-promo.mjs --test            # 只录主页 3 秒，验证环境
//   node scripts/media/record-promo.mjs --out 宣传.mp4     # 录完整流程：主页 → 开局设置 → 对战（演示 AI）→ 结算
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const args = process.argv.slice(2);
const TEST = args.includes('--test');
const outArg = args.indexOf('--out');
const OUT = resolve(outArg >= 0 ? args[outArg + 1] : TEST ? '_reports/promo/test.mp4' : '_reports/promo/promo.mp4');
const BASE = 'http://localhost:5198/';
const PORT = 9400 + Math.floor(Math.random() * 500);
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
// 默认按 1280×720 录：无头 Edge 用 CPU 渲染，1080p 只有 25～33 帧且常卡 100～300ms，画面会比声音晚 0.3～1 秒；
// 720p 稳定 60 帧。转码时再放大到 1080p（transcode-x.ps1）。要原生 1080p 用 --size 1920x1080
const sizeArg = args.indexOf('--size');
const [W, H] = (sizeArg >= 0 ? args[sizeArg + 1] : '1280x720').split('x').map(Number);
const REC_TITLE = 'WORDARENA-REC-7c1f';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = join(tmpdir(), 'word-arena-rec-' + Date.now());
mkdirSync(profile, { recursive: true });
mkdirSync(resolve(OUT, '..'), { recursive: true });

const edge = spawn(EDGE, [
  '--headless=new', `--remote-debugging-port=${PORT}`, `--window-size=${W},${H}`, `--user-data-dir=${profile}`,
  // 只录游戏这个标签页：按标题自动选中（标题在下面录制前改成 REC_TITLE）。不要加 --use-fake-ui-for-media-stream，那个会自动选整块屏幕
  '--autoplay-policy=no-user-gesture-required', `--auto-select-tab-capture-source-by-title=${REC_TITLE}`,
  '--hide-scrollbars', '--force-device-scale-factor=1', '--no-first-run', '--disable-features=Translate',
  'about:blank',
], { stdio: 'ignore' });

let ws, seq = 0;
const pending = new Map();
function send(method, params = {}) {
  const id = ++seq;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}
async function evaluate(expr, opts = {}) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, userGesture: true, ...opts });
  if (r.exceptionDetails) throw new Error('页面报错：' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result.value;
}
async function click(x, y) {
  for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
  }
}
/** 按按钮文字找到它在页面上的中心点再点（舞台有缩放，用 getBoundingClientRect 拿真实坐标） */
async function clickText(text) {
  const p = await evaluate(`(() => { const b = [...document.querySelectorAll('button, .chip, .sc-list-card, .sc-char-card')].find(e => e.innerText.replace(/\\s+/g,'').includes(${JSON.stringify(text)})); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  if (!p) throw new Error('找不到按钮：' + text);
  await click(p.x, p.y);
}

async function main() {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      target = list.find((t) => t.type === 'page');
    } catch {}
    if (!target) await sleep(200);
  }
  if (!target) throw new Error('连不上 Edge 调试端口');
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pending.has(d.id)) {
      const p = pending.get(d.id);
      pending.delete(d.id);
      d.error ? p.rej(new Error(d.error.message)) : p.res(d.result);
    }
  };
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  // 声音不抓标签页（无头 Edge 抓出来只有一层低频嗡声），改为在游戏自己的音频图上接一路出来：
  // 游戏第一次把节点连到 destination 时，同时连到一个 MediaStreamDestination，录像时用它的音轨
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const orig = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (dest, ...rest) {
      const r = orig.call(this, dest, ...rest);
      try {
        if (dest && dest === this.context.destination && !window.__recDest) {
          // 录制这一路单独做响度：放大 2.2 倍再过限幅（游戏原始输出偏小，RMS 约 0.05），不影响游戏本身的声音
          const c = this.context, g = c.createGain(), lim = c.createDynamicsCompressor();
          g.gain.value = 2.2;
          lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
          window.__recDest = c.createMediaStreamDestination();
          orig.call(this, g); orig.call(g, lim); orig.call(lim, window.__recDest);
          window.__recIn = g; window.__recCtx = c;
          window.__recAn = this.context.createAnalyser(); window.__recAn.fftSize = 2048; orig.call(this, window.__recAn);
        }
      } catch (e) {}
      return r;
    };
  })();` });
  // 宣传片固定角色和词表：每次录都从干净的设置开始
  const seedArg = args.indexOf('--seed');
  const seed = seedArg >= 0 ? args[seedArg + 1] : '20261202';
  await send('Page.navigate', { url: BASE + '#home?demo=show&seed=' + seed });
  await sleep(1500);
  await evaluate(`localStorage.clear(); localStorage.setItem('wordarena.settings.v1', JSON.stringify({ chars: { p1: 'blaze', p2: 'frost' }, names: { p1: '', p2: '' }, lastListId: 'builtin-animals', muted: false, bgm: true, config: { maxHp: 2000, timePerQuestion: 10, mode: 'en2zh' } })); true`);
  await send('Page.reload');
  await sleep(2500);
  // 触发一次点击，解锁音频
  await click(5, 5);

  const mime = await evaluate(`(async () => {
    document.title = ${JSON.stringify(REC_TITLE)};
    if (!window.__recDest) throw new Error('游戏音频还没起来（没接到 destination），没录');
    const shot = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30, width: ${W}, height: ${H}, displaySurface: 'browser' }, audio: false, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'exclude' });
    const surf = shot.getVideoTracks()[0].getSettings().displaySurface;
    if (surf !== 'browser') { shot.getTracks().forEach((t) => t.stop()); throw new Error('选中的不是标签页（' + surf + '），已停止，没录'); }
    const stream = new MediaStream([...shot.getVideoTracks(), ...window.__recDest.stream.getAudioTracks()]);
    const types = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1,opus', 'video/mp4', 'video/webm;codecs=vp9,opus'];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: ${W >= 1920 ? 14000000 : 10000000}, audioBitsPerSecond: 192000 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    window.__stopRec = () => new Promise((res) => {
      rec.onstop = async () => {
        const blob = new Blob(chunks, { type: mime });
        window.__recBuf = new Uint8Array(await blob.arrayBuffer());
        stream.getTracks().forEach((t) => t.stop());
        res(window.__recBuf.length);
      };
      rec.stop();
    });
    window.__recInfo = { audioTracks: stream.getAudioTracks().length, videoTracks: stream.getVideoTracks().length, settings: stream.getVideoTracks()[0].getSettings() };
    rec.start(1000);
    return mime;
  })()`);
  const info = await evaluate('window.__recInfo');
  console.log('录制格式', mime, JSON.stringify(info));

  // 拍板：画面闪白 100ms，同时往录音那一路送 100ms 的 1kHz 提示音，用来量音画差
  const clap = () => evaluate(`(() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;background:#fff;z-index:99999'; document.body.appendChild(d); const c = window.__recCtx, o = c.createOscillator(), gg = c.createGain(); o.frequency.value = 1000; gg.gain.value = 0.4; o.connect(gg); gg.connect(window.__recIn); o.start(); o.stop(c.currentTime + 0.1); setTimeout(() => d.remove(), 100); return performance.now(); })()`);
  if (args.includes('--clap-test')) {
    const t0 = Date.now();
    for (const wait of [500, 5000, 5000]) { await sleep(wait); console.log('拍板 @', ((Date.now() - t0) / 1000).toFixed(2)); await clap(); }
    await sleep(1500);
  }
  const level = () => evaluate(`(() => { const a = window.__recAn; const t = new Float32Array(a.fftSize); a.getFloatTimeDomainData(t); let s = 0; for (const x of t) s += x * x; return Math.sqrt(s / t.length).toFixed(3); })()`);
  if (args.includes('--clap-test')) {
    // 只量音画差，上面已经拍完
  } else if (TEST) {
    // 测试：主页 2 秒 → 进设置 → 开战，录到对战开头 12 秒，顺便打印游戏输出电平
    await sleep(2000);
    console.log('主页电平', await level());
    await clickText('开始对战'); await sleep(1500); await clickText('开战');
    for (let i = 0; i < 6; i++) { await sleep(2000); console.log('对战电平', await level()); }
  } else {
    // 片头预留：主页停 1.5 秒拍一次板（转码时裁掉），再停 3 秒正片开始
    await sleep(1500); await clap(); console.log('片头拍板');
    await sleep(1500);
    await sleep(3000); // 主页
    await clickText('开始对战');
    await sleep(1400); // 开局设置：给两个学生填上名字再开战
    for (const [ph, name] of [['P1', '小明'], ['P2', '小红']]) {
      const p = await evaluate(`(() => { const el = [...document.querySelectorAll('input')].find(e => (e.placeholder || '').indexOf(${JSON.stringify(ph)}) === 0); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + 40, y: r.y + r.height / 2 }; })()`);
      if (!p) throw new Error('找不到名字输入框 ' + ph);
      await click(p.x, p.y);
      await sleep(350);
      for (const ch of name) { await send('Input.insertText', { text: ch }); await sleep(260); }
      await sleep(400);
    }
    await sleep(700);
    await clickText('开战');
    // 对战：等结算页出现，最多 150 秒
    const t0 = Date.now();
    while (Date.now() - t0 < 150000) {
      await sleep(1000);
      const onResult = await evaluate(`!!document.querySelector('.screen-result')`);
      if (onResult) break;
    }
    console.log('对战用时', ((Date.now() - t0) / 1000).toFixed(1), '秒');
    await sleep(5500); // 结算页停留
    console.log('结算', await evaluate(`(document.querySelector('.sc-result-sub') || {}).innerText + ' | ' + [...document.querySelectorAll('.sc-acc-num')].map(e => e.innerText).join(' vs ')`));
    await clap(); console.log('片尾拍板'); // 转码时裁掉
    await sleep(1200);
  }

  const size = await evaluate('window.__stopRec()');
  const parts = [];
  const CH = 2 * 1024 * 1024;
  for (let off = 0; off < size; off += CH) {
    const b64 = await evaluate(`(() => { const a = window.__recBuf.subarray(${off}, ${off + CH}); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768)); return btoa(s); })()`);
    parts.push(Buffer.from(b64, 'base64'));
  }
  const file = mime.startsWith('video/webm') ? OUT.replace(/\.mp4$/i, '.webm') : OUT;
  writeFileSync(file, Buffer.concat(parts));
  console.log(`已保存 ${file}（${(size / 1024 / 1024).toFixed(1)} MB）`);
}

main()
  .catch((e) => { console.error(e); process.exitCode = 1; })
  .finally(async () => { try { ws && ws.close(); } catch {} await closeEdge(); });

async function closeEdge() {
  // msedge.exe 会再拉起真正的浏览器进程后自己退出，所以不能只结束 spawn 出来的那个 pid：先用调试协议正常关，再按本次的临时配置目录兜底清理
  try {
    const ver = await (await fetch(`http://127.0.0.1:${PORT}/json/version`)).json();
    const b = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r, j) => { b.onopen = r; b.onerror = j; });
    b.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
    await new Promise((r) => setTimeout(r, 800));
    try { b.close(); } catch {}
  } catch {}
  spawnSync('pwsh', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${profile}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`], { stdio: 'ignore' });
}
