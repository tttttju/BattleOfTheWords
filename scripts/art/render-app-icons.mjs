// 离线渲染「星火学院」品牌 PWA 应用图标（public/icons/icon-{512,192,180}.png）。
// 仅使用 Node 内置模块 + 本地 Chrome Headless（可通过 CHROMIUM_PATH 覆盖）+ macOS sips。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const OUT_DIR = path.join(REPO_ROOT, 'public', 'icons');

const MASTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="50%" cy="34%" r="76%">
      <stop offset="0%" stop-color="#223878"/>
      <stop offset="48%" stop-color="#111d45"/>
      <stop offset="100%" stop-color="#070c1f"/>
    </radialGradient>
    <radialGradient id="aura" cx="50%" cy="38%" r="42%">
      <stop offset="0%" stop-color="#ffd97d" stop-opacity="0.34"/>
      <stop offset="45%" stop-color="#f2b857" stop-opacity="0.12"/>
      <stop offset="100%" stop-color="#f2b857" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="ring" x1="12%" y1="10%" x2="88%" y2="90%">
      <stop offset="0%" stop-color="#fff0c2"/>
      <stop offset="50%" stop-color="#e9ba65"/>
      <stop offset="100%" stop-color="#b97b32"/>
    </linearGradient>
    <linearGradient id="starLight" x1="50%" y1="0%" x2="50%" y2="100%">
      <stop offset="0%" stop-color="#fffef5"/>
      <stop offset="55%" stop-color="#ffe08f"/>
      <stop offset="100%" stop-color="#e39c3e"/>
    </linearGradient>
    <linearGradient id="starShade" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#f2ba59"/>
      <stop offset="100%" stop-color="#b76c21"/>
    </linearGradient>
    <linearGradient id="bookLeft" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#fff6dd"/>
      <stop offset="100%" stop-color="#dfc083"/>
    </linearGradient>
    <linearGradient id="bookRight" x1="100%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#f6e2b0"/>
      <stop offset="100%" stop-color="#c39752"/>
    </linearGradient>
    <linearGradient id="bookEdge" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#ffeab8"/>
      <stop offset="100%" stop-color="#a86d2a"/>
    </linearGradient>
  </defs>

  <!-- 全出血深邃星夜底板（适配 iOS/Android 各类圆角或圆形裁切） -->
  <rect width="512" height="512" fill="url(#bg)"/>
  <circle cx="256" cy="212" r="240" fill="url(#aura)"/>

  <!-- 微妙斜星轨与星尘 -->
  <g opacity="0.24" stroke="#ffe4a8" stroke-width="1.5" fill="none">
    <ellipse cx="256" cy="256" rx="184" ry="72" transform="rotate(-24 256 256)"/>
    <ellipse cx="256" cy="256" rx="184" ry="72" transform="rotate(24 256 256)"/>
  </g>
  <g fill="#fff0c8">
    <circle cx="96" cy="126" r="3.2" opacity="0.72"/>
    <circle cx="424" cy="142" r="3.6" opacity="0.82"/>
    <circle cx="116" cy="396" r="2.6" opacity="0.54"/>
    <circle cx="404" cy="382" r="3.2" opacity="0.68"/>
    <circle cx="164" cy="88" r="2.2" opacity="0.48"/>
    <circle cx="352" cy="96" r="2.4" opacity="0.58"/>
    <circle cx="72" cy="254" r="2.2" opacity="0.42"/>
    <circle cx="442" cy="264" r="2.2" opacity="0.42"/>
  </g>

  <!-- 鎏金双环星盘 -->
  <circle cx="256" cy="256" r="196" fill="none" stroke="url(#ring)" stroke-width="5" opacity="0.84"/>
  <circle cx="256" cy="256" r="176" fill="none" stroke="#fce2a3" stroke-width="2" stroke-dasharray="10 10" opacity="0.46"/>
  <circle cx="256" cy="256" r="158" fill="none" stroke="#fce2a3" stroke-width="1.5" opacity="0.24"/>

  <!-- 四向星盘刻度 -->
  <g stroke="#ffe8b0" stroke-width="4" stroke-linecap="round" opacity="0.9">
    <line x1="256" y1="46" x2="256" y2="66"/>
    <line x1="256" y1="446" x2="256" y2="466"/>
    <line x1="46" y1="256" x2="66" y2="256"/>
    <line x1="446" y1="256" x2="466" y2="256"/>
  </g>

  <!-- 展卷书页底座（学院印记同源轮廓） -->
  <g transform="translate(0, 12)">
    <!-- 柔影衬底 -->
    <path d="M256 296 C206 260, 158 256, 126 272 L126 396 C158 380, 206 384, 256 420 C306 384, 354 380, 386 396 L386 272 C354 256, 306 260, 256 296 Z" fill="#050818" opacity="0.45" transform="translate(0, 10)"/>
    <!-- 暗金外封衬边 -->
    <path d="M256 294 C202 256, 150 252, 118 268 L118 398 C150 382, 202 386, 256 424 C310 386, 362 382, 394 398 L394 268 C362 252, 310 256, 256 294 Z" fill="url(#bookEdge)" opacity="0.94"/>
    <!-- 左书页 -->
    <path d="M254 294 C206 260, 162 256, 130 271 L130 387 C162 372, 206 376, 254 410 Z" fill="url(#bookLeft)"/>
    <!-- 右书页 -->
    <path d="M258 294 C306 260, 350 256, 382 271 L382 387 C350 372, 306 376, 258 410 Z" fill="url(#bookRight)"/>
    <!-- 书页内刻线 -->
    <g fill="none" stroke="#9e6d32" stroke-width="3.4" stroke-linecap="round" opacity="0.42">
      <path d="M158 302 C182 292, 208 294, 232 308"/>
      <path d="M158 330 C182 320, 208 322, 232 336"/>
      <path d="M158 358 C182 348, 208 350, 232 364"/>
      <path d="M280 308 C304 294, 330 292, 354 302"/>
      <path d="M280 336 C304 322, 330 320, 354 330"/>
      <path d="M280 364 C304 350, 330 348, 354 358"/>
    </g>
    <!-- 中央鎏金书脊 -->
    <line x1="256" y1="292" x2="256" y2="414" stroke="#8a5620" stroke-width="4" stroke-linecap="round" opacity="0.62"/>
  </g>

  <!-- 中央璀璨立体切面四角星火 -->
  <g transform="translate(256, 188)">
    <!-- 柔和径向星芒光晕（避免硬边放大重影） -->
    <circle cx="0" cy="0" r="102" fill="url(#aura)" opacity="0.92"/>
    <!-- 立体四角星主体 -->
    <path d="M0 -94 L18 -23 L90 0 L18 23 L0 94 L-18 23 L-90 0 L-18 -23 Z" fill="url(#starLight)"/>
    <!-- 右下立体切面（雕塑感） -->
    <path d="M0 0 L18 -23 L90 0 L18 23 L0 94 Z" fill="url(#starShade)" opacity="0.46"/>
    <path d="M0 0 L0 -94 L18 -23 Z" fill="#fffef6" opacity="0.55"/>
    <path d="M0 0 L-90 0 L-18 -23 Z" fill="#fff8e0" opacity="0.42"/>
    <path d="M0 -94 L18 -23 L90 0 L18 23 L0 94 L-18 23 L-90 0 L-18 -23 Z" fill="none" stroke="#fff7dc" stroke-width="2" opacity="0.48" stroke-linejoin="round"/>
    <!-- 中心宝石棱核 -->
    <path d="M0 -30 L8 -8 L30 0 L8 8 L0 30 L-8 8 L-30 0 L-8 -8 Z" fill="#fffef8" opacity="0.94"/>
  </g>

  <!-- 两颗伴星 -->
  <path d="M366 132 L371 146 L385 151 L371 156 L366 170 L361 156 L347 151 L361 146 Z" fill="#fff2c8" opacity="0.92"/>
  <path d="M148 164 L152 174 L162 178 L152 182 L148 192 L144 182 L134 178 L144 174 Z" fill="#ffe6a6" opacity="0.82"/>
</svg>
`;

function findChrome() {
  if (process.env.CHROMIUM_PATH && fs.existsSync(process.env.CHROMIUM_PATH)) {
    return process.env.CHROMIUM_PATH;
  }
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('未找到 Chrome/Chromium，请设置 CHROMIUM_PATH');
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'spark-app-icons-'));
  try {
    const htmlPath = path.join(tmpDir, 'icon.html');
    const html = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:512px;height:512px;overflow:hidden;background:#070c1f;}
      svg{display:block;width:512px;height:512px;}
    </style></head><body>${MASTER_SVG}</body></html>`;
    fs.writeFileSync(htmlPath, html, 'utf8');

    const chrome = findChrome();
    const out512 = path.join(OUT_DIR, 'icon-512.png');
    const out192 = path.join(OUT_DIR, 'icon-192.png');
    const out180 = path.join(OUT_DIR, 'icon-180.png');

    execFileSync(
      chrome,
      [
        '--headless=new',
        '--disable-gpu',
        '--hide-scrollbars',
        '--force-device-scale-factor=1',
        '--window-size=512,512',
        '--screenshot=' + out512,
        pathToFileURL(htmlPath).href,
      ],
      { stdio: 'inherit' },
    );

    if (!fs.existsSync(out512)) throw new Error('Chrome 未输出 icon-512.png');

    // 使用 macOS sips 精确缩放至 192×192 与 180×180；并校验最终 PNG 尺寸。
    execFileSync('sips', ['-z', '192', '192', out512, '--out', out192], { stdio: 'ignore' });
    execFileSync('sips', ['-z', '180', '180', out512, '--out', out180], { stdio: 'ignore' });

    for (const [file, expectSize] of [
      [out512, 512],
      [out192, 192],
      [out180, 180],
    ]) {
      const buf = fs.readFileSync(file);
      const w = buf.readUInt32BE(16);
      const h = buf.readUInt32BE(20);
      if (w !== expectSize || h !== expectSize) {
        throw new Error(`${path.basename(file)} 尺寸异常：期望 ${expectSize}×${expectSize}，实际 ${w}×${h}`);
      }
      console.log(`OK ${path.relative(REPO_ROOT, file)} (${w}×${h}, ${buf.length} bytes)`);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main();
