// 本机验收：把 dist-hosted/ 用 http 服起来并打开浏览器（?debug=1 会显示帧率面板）。
// 用法：npm run preview:hosted  （--port 5188 / --no-open）
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)), 'dist-hosted');
const args = process.argv.slice(2);
const portArg = args.indexOf('--port');
const port = portArg >= 0 ? Number(args[portArg + 1]) : 5188;
const open = !args.includes('--no-open');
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

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error('dist-hosted/ 不存在，先运行 npm run build:hosted');
  process.exit(1);
}

// ?accept=1 只在本机验收服务里生效：预置解锁与 3D 设置，省掉手动刷荣耀。
// 这段注入只存在于本机预览服务，不会进入任何构建产物。
const ACCEPT_BOOT = `<script>(function(){try{
var chars={p1:'tuantuan',p2:'tuantuan'};
localStorage.setItem('wordarena.unlocks.v1',JSON.stringify({v:1,profiles:{p1:{glory:{v:1,total:99999}},p2:{glory:{v:1,total:99999}}}}));
var st={};try{st=JSON.parse(localStorage.getItem('wordarena.settings.v1')||'{}')||{};}catch(e){}
st.chars=chars;
localStorage.setItem('wordarena.settings.v1',JSON.stringify(st));
var lg={config:{mode:'en2zh',maxHp:3000,timePerQuestion:0},subject:'english',lastListId:'builtin-english-grade-1',chars:chars,fairPlay:false,renderMode:'3d'};
localStorage.setItem('wordarena.last-game.v1',JSON.stringify(lg));
}catch(e){}})()<\/script>`;

const server = createServer((req, res) => {
  let pathname = '/';
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400); res.end('bad url'); return;
  }
  let file = join(ROOT, pathname);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) {
    // 单页应用：未知路径回 index.html
    file = join(ROOT, 'index.html');
  }
  const type = MIME[extname(file)] || 'application/octet-stream';
  let body = readFileSync(file);
  const accept = /[?&]accept=1\b/.test(req.url || '');
  if (accept && extname(file) === '.html') {
    const html = body.toString('utf8');
    body = Buffer.from(html.includes('</head>') ? html.replace('</head>', ACCEPT_BOOT + '</head>') : ACCEPT_BOOT + html, 'utf8');
  }
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-cache' });
  res.end(body);
});

server.listen(port, '127.0.0.1', () => {
  const url = `http://127.0.0.1:${port}/?debug=1&accept=1`;
  console.log(`托管版已启动：${url}`);
  const lan = Object.values(networkInterfaces())
    .flat()
    .filter((n) => n && n.family === 'IPv4' && !n.internal)
    .map((n) => `http://${n.address}:${port}/`);
  if (lan.length) console.log('局域网访问（iPad 需要 HTTPS，这里仅供 Mac 自查）：' + lan.join('  '));
  console.log('按 Ctrl+C 停止。');
  if (open) execFile('open', [url], () => {});
});
