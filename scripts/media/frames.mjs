// 从录好的视频里按时间点抽帧存 PNG（用无头 Edge 解码，不用 ffmpeg）。
// 用法：node scripts/media/frames.mjs <视频相对项目根的路径> <输出目录> <秒,秒,...> [宽度=960]
// 视频要能通过开发服务器访问（http://localhost:5198/<路径>）。
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [video, outDir, times, widthArg] = process.argv.slice(2);
const TW = Number(widthArg || 960);
const PORT = 9400 + Math.floor(Math.random() * 500);
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = join(tmpdir(), 'word-arena-frames-' + Date.now());
mkdirSync(profile, { recursive: true });
mkdirSync(resolve(outDir), { recursive: true });
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--mute-audio', 'about:blank'], { stdio: 'ignore' });

let ws, seq = 0;
const pending = new Map();
const send = (method, params = {}) => { const id = ++seq; ws.send(JSON.stringify({ id, method, params })); return new Promise((res, rej) => pending.set(id, { res, rej })); };
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r.result.value;
}

async function main() {
  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === 'page'); } catch {}
    if (!target) await sleep(200);
  }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onclose = () => { for (const p of pending.values()) p.rej(new Error('调试连接断开')); pending.clear(); };
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
  await send('Page.navigate', { url: 'http://localhost:5198/scripts/' });
  await sleep(800);
  await evaluate(`(async () => {
    window.v = document.createElement('video'); v.muted = true; v.preload = 'auto'; v.src = '/${video.replace(/\\/g, '/')}';
    document.body.appendChild(v);
    await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error('视频加载失败')); });
    window.c = document.createElement('canvas'); c.width = ${TW}; c.height = Math.round(${TW} * 9 / 16);
    return v.duration;
  })()`);
  if (times.startsWith('grid:')) {
    // grid:起,止,步长 —— 拼成一张 5 列的缩略图，每格左上角标时间
    const [a, b, step] = times.slice(5).split(',').map(Number);
    const ts = []; for (let t = a; t <= b + 1e-6; t += step) ts.push(Math.round(t * 10) / 10);
    const b64 = await evaluate(`(async () => {
      const ts = ${JSON.stringify(ts)}, cols = 5, W = 384, H = 216, g = document.createElement('canvas');
      g.width = cols * W; g.height = Math.ceil(ts.length / cols) * H; const x2 = g.getContext('2d'); x2.font = 'bold 26px sans-serif';
      for (let k = 0; k < ts.length; k++) {
        v.currentTime = Math.min(ts[k], v.duration - 0.05); await new Promise((r) => (v.onseeked = r));
        const x = (k % cols) * W, y = Math.floor(k / cols) * H; x2.drawImage(v, x, y, W, H);
        x2.fillStyle = '#000'; x2.fillRect(x, y, 78, 32); x2.fillStyle = '#ff0'; x2.fillText(ts[k].toFixed(1), x + 5, y + 25);
      }
      return g.toDataURL('image/jpeg', 0.85).split(',')[1];
    })()`);
    const f = join(resolve(outDir), 'grid.jpg');
    writeFileSync(f, Buffer.from(b64, 'base64'));
    console.log(f);
    return;
  }
  for (const t of times.split(',').map(Number)) {
    const b64 = await evaluate(`(async () => { v.currentTime = ${t}; await new Promise((r) => (v.onseeked = r)); await new Promise((r) => requestAnimationFrame(() => r())); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); return c.toDataURL('image/png').split(',')[1]; })()`);
    const f = join(resolve(outDir), `t${t.toFixed(1).padStart(5, '0')}.png`);
    writeFileSync(f, Buffer.from(b64, 'base64'));
    console.log(f);
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} await closeEdge(); });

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
