// 量音画差：在录像里找「拍板」——声音里 1kHz 提示音的起点、画面里整屏闪白的第一帧，两者相减就是音画差。
// 用法：node scripts/media/av-sync.mjs <视频相对项目根的路径>（要能通过 http://localhost:5198/ 访问）
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const video = process.argv[2].replace(/\\/g, '/');
const PORT = 9400 + Math.floor(Math.random() * 500), EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = join(tmpdir(), 'wa-sync-' + Date.now()); mkdirSync(profile, { recursive: true });
const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let ws, seq = 0; const pending = new Map();
const send = (m, p = {}) => { const id = ++seq; ws.send(JSON.stringify({ id, method: m, params: p })); return new Promise((res, rej) => pending.set(id, { res, rej })); };
const ev = async (e) => { const r = await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r.result.value; };
(async () => {
  let t; for (let i = 0; i < 50 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((x) => x.type === 'page'); } catch {} if (!t) await sleep(200); }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(d.error.message)) : p.res(d.result); } };
  await send('Page.navigate', { url: 'http://localhost:5198/scripts/' }); await sleep(800);
  const r = await ev(`(async () => {
    const src = '/${video}?t=' + Date.now();
    const ab = await new OfflineAudioContext(2, 48000, 48000).decodeAudioData(await (await fetch(src)).arrayBuffer());
    const L = ab.getChannelData(0), sr = ab.sampleRate, aOn = []; let prev = 0;
    for (let i = 0; i < L.length; i += 48) { let ss = 0; for (let k = i; k < i + 48 && k < L.length; k++) ss += L[k] * L[k]; const x = Math.sqrt(ss / 48); if (x > 0.05 && prev <= 0.05) aOn.push(+(i / sr).toFixed(3)); prev = x; }
    const v = document.createElement('video'); v.muted = true; v.src = src; await new Promise((res) => (v.onloadeddata = res));
    const c = document.createElement('canvas'); c.width = 32; c.height = 18; const g = c.getContext('2d'); const vOn = []; let was = false;
    // 只扫开头 6 秒和结尾 6 秒（拍板在片头片尾）
    const ts = []; for (let tt = 0; tt < v.duration; tt += 1 / 30) if (tt < 6 || tt > v.duration - 6) ts.push(tt);
    for (const tt of ts) {
      v.currentTime = tt; await new Promise((res) => (v.onseeked = res)); g.drawImage(v, 0, 0, 32, 18);
      const d = g.getImageData(0, 0, 32, 18).data; let white = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 225 && d[i + 1] > 225 && d[i + 2] > 225) white++;
      const w = white > 32 * 18 * 0.9; if (w && !was) vOn.push(+tt.toFixed(3)); was = w;
    }
    return { audioDur: +ab.duration.toFixed(3), videoDur: +v.duration.toFixed(3), aOn, vOn };
  })()`);
  console.log(JSON.stringify(r));
  const n = Math.min(r.aOn.length, r.vOn.length);
  for (let i = 0; i < n; i++) console.log(`拍板 ${i + 1}: 画面 ${r.vOn[i]}s，声音 ${r.aOn[i]}s，声音比画面晚 ${((r.aOn[i] - r.vOn[i]) * 1000).toFixed(0)}ms`);
})().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { try { ws && ws.close(); } catch {} await closeEdge(); });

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
