#!/usr/bin/env node
// 通过 Google Lyria API（Gemini API v1beta 或 Vertex AI）按 production/audio/manifest.json 批量生成配乐原始母带。
// 零第三方依赖，仅使用 Node 20+ 内置 fetch。
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const WORK_DIR = path.join(REPO_ROOT, 'production/audio');
const RAW_DIR = path.join(WORK_DIR, 'raw');

const DEFAULT_NEGATIVE = 'vocals, singing, lyrics, speech, harsh distortion, scary horror, abrupt ending';

function parseArgs(argv) {
  const opts = {
    manifest: path.join(WORK_DIR, 'manifest.json'),
    provider: 'auto', // auto | gemini | vertex
    model: '', // 默认：gemini 用 lyria-3-clip-preview（可传 lyria-4），vertex 用 lyria-002
    location: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1',
    only: null,
    force: false,
    dryRun: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--manifest' && argv[i + 1]) opts.manifest = path.resolve(argv[++i]);
    else if (a === '--provider' && argv[i + 1]) opts.provider = argv[++i];
    else if (a === '--model' && argv[i + 1]) opts.model = argv[++i];
    else if (a === '--location' && argv[i + 1]) opts.location = argv[++i];
    else if (a === '--only' && argv[i + 1]) opts.only = argv[++i];
  }
  return opts;
}

function buildPrompt(manifest, track) {
  const common = manifest.commonPrompt ? manifest.commonPrompt.trim() : '';
  const specific = track.prompt ? track.prompt.trim() : '';
  const dur = Math.round((track.end - track.start) * 10) / 10;
  const loopHint = track.kind === 'stinger'
    ? `Short ${dur}-second musical stinger, clean ending, instrumental only, no vocals.`
    : `Seamless loopable game background music around ${dur} seconds, consistent ${track.bpm || 120} BPM, instrumental only, no vocals.`;
  return [common, specific, loopHint].filter(Boolean).join(', ');
}

function extFromMime(mime) {
  if (!mime) return '.wav';
  const m = String(mime).toLowerCase();
  if (m.includes('mpeg') || m.includes('mp3')) return '.mp3';
  if (m.includes('mp4') || m.includes('aac') || m.includes('m4a')) return '.m4a';
  if (m.includes('ogg')) return '.ogg';
  return '.wav';
}

function findExistingRaw(slot) {
  for (const ext of ['.wav', '.mp3', '.m4a', '.flac', '.ogg']) {
    const p = path.join(RAW_DIR, slot + ext);
    if (fs.existsSync(p)) return p;
  }
  return null;
}

async function generateViaGemini(prompt, model, apiKey) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Gemini API HTTP ${res.status}: ${text.slice(0, 400)}`);
    }
    const json = JSON.parse(text);
    const parts = json?.candidates?.[0]?.content?.parts || [];
    const audioPart = parts.find((p) => p && p.inlineData && p.inlineData.data);
    if (!audioPart) {
      throw new Error(`响应中未找到音频 inlineData：${text.slice(0, 300)}`);
    }
    return {
      buf: Buffer.from(audioPart.inlineData.data, 'base64'),
      mimeType: audioPart.inlineData.mimeType || 'audio/wav',
    };
  } finally {
    clearTimeout(timer);
  }
}

function getVertexToken() {
  if (process.env.VERTEX_ACCESS_TOKEN) return process.env.VERTEX_ACCESS_TOKEN.trim();
  const r = spawnSync('gcloud', ['auth', 'print-access-token'], { encoding: 'utf8' });
  if (r.error || r.status !== 0 || !r.stdout.trim()) {
    throw new Error('无法获取 Vertex AI 访问令牌：请先运行 `gcloud auth login` 或设置 VERTEX_ACCESS_TOKEN。');
  }
  return r.stdout.trim();
}

async function generateViaVertex(prompt, model, project, location) {
  const token = getVertexToken();
  const url = `https://${location}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:predict`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300_000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        instances: [{ prompt, negative_prompt: DEFAULT_NEGATIVE }],
        parameters: { sample_count: 1 },
      }),
    });
    const text = await res.text();
    if (!res.ok) {
      throw new Error(`Vertex AI HTTP ${res.status}: ${text.slice(0, 400)}`);
    }
    const json = JSON.parse(text);
    const pred = json?.predictions?.[0];
    const b64 = pred?.bytesBase64Encoded || pred?.audioContent;
    if (!b64) {
      throw new Error(`Vertex AI 响应中未找到音频数据：${text.slice(0, 300)}`);
    }
    return {
      buf: Buffer.from(b64, 'base64'),
      mimeType: pred?.mimeType || 'audio/wav',
    };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log([
      '用法：node scripts/audio/generate-lyria.mjs [选项]',
      '  --dry-run             只打印将要发送的 Prompt 与目标路径，不调用网络',
      '  --only <slot>         只生成指定槽位（如 bgm-lobby）',
      '  --model <id>          指定模型（Gemini 默认 lyria-3-clip-preview，可换 lyria-4；Vertex 默认 lyria-002）',
      '  --provider <p>        gemini | vertex | auto（默认按环境变量自动选择）',
      '  --force               覆盖已存在的原始母带',
      '',
      '环境变量：',
      '  Gemini API：GEMINI_API_KEY（或 GOOGLE_API_KEY）',
      '  Vertex AI： GOOGLE_CLOUD_PROJECT（及可选 GOOGLE_CLOUD_LOCATION、VERTEX_ACCESS_TOKEN）',
    ].join('\n'));
    return;
  }

  const manifest = JSON.parse(fs.readFileSync(opts.manifest, 'utf8'));
  const tracks = (manifest.tracks || []).filter((t) => !opts.only || t.slot === opts.only);
  if (opts.only && !tracks.length) {
    console.error('找不到指定槽位：' + opts.only);
    process.exit(1);
  }

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  const project = process.env.GOOGLE_CLOUD_PROJECT || '';
  let provider = opts.provider;
  if (provider === 'auto') {
    if (apiKey) provider = 'gemini';
    else if (project) provider = 'vertex';
    else provider = 'gemini';
  }
  const model = opts.model || (provider === 'vertex' ? 'lyria-002' : 'lyria-3-clip-preview');

  if (opts.dryRun) {
    console.log(`Dry-run（provider=${provider}, model=${model}，共 ${tracks.length} 轨）：`);
    for (const track of tracks) {
      const prompt = buildPrompt(manifest, track);
      const existing = findExistingRaw(track.slot);
      console.log(`\n[${track.slot}] ${existing ? '(已存在: ' + path.relative(REPO_ROOT, existing) + ')' : '(待生成)'}`);
      console.log(`  Prompt: ${prompt}`);
    }
    return;
  }

  if (provider === 'gemini' && !apiKey) {
    console.error('缺少 GEMINI_API_KEY 环境变量。请先执行：\n  export GEMINI_API_KEY="你的密钥"\n  npm run audio:gen');
    process.exit(1);
  }
  if (provider === 'vertex' && !project) {
    console.error('缺少 GOOGLE_CLOUD_PROJECT 环境变量。请先执行：\n  export GOOGLE_CLOUD_PROJECT="你的项目ID"\n  npm run audio:gen -- --provider vertex');
    process.exit(1);
  }

  fs.mkdirSync(RAW_DIR, { recursive: true });
  let generated = 0;
  let skipped = 0;
  let failed = 0;

  for (const track of tracks) {
    const existing = findExistingRaw(track.slot);
    if (existing && !opts.force) {
      console.log(`跳过 ${track.slot}（已存在 ${path.relative(REPO_ROOT, existing)}，加 --force 可覆盖）`);
      skipped += 1;
      continue;
    }
    const prompt = buildPrompt(manifest, track);
    console.log(`生成 ${track.slot}（${provider} / ${model}）...`);
    try {
      const { buf, mimeType } = provider === 'vertex'
        ? await generateViaVertex(prompt, model, project, opts.location)
        : await generateViaGemini(prompt, model, apiKey);
      const ext = extFromMime(mimeType);
      const outPath = path.join(RAW_DIR, track.slot + ext);
      fs.writeFileSync(outPath, buf);
      console.log(`  已保存 ${path.relative(REPO_ROOT, outPath)}（${(buf.length / 1024).toFixed(1)} KB, ${mimeType}）`);
      generated += 1;
    } catch (err) {
      console.error(`  失败 ${track.slot}：${err instanceof Error ? err.message : String(err)}`);
      failed += 1;
    }
  }

  console.log(`\n完成：新生成 ${generated} 轨，跳过 ${skipped} 轨${failed ? `，失败 ${failed} 轨` : ''}。`);
  if (generated > 0) {
    console.log('下一步：执行 `npm run audio:build` 进行无缝循环裁切与 128k 立体声转码。');
  }
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
