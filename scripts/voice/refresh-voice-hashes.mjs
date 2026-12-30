// 重录并跑完 `npm run voice:build` 后，用本脚本同步 manifest 的 release / buildSource / codeHash / mp3Sha256。
// 防误绕保护：name/call/super 只有当 manifest 条目 text 与代码文本源（去标点后）一致时才允许写哈希，
// 避免「改了代码文案但没重录、只刷哈希蒙混过关」。同步后仍须跑 `npm run voice:check` 与用户试听验收。
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SLOT_KINDS, hashVoiceText, hashFileSha256, readCodeVoiceData, readSourcesMap, readPoetCodeData, readPoetSourcesMap } from './voice-gate.mjs';

const root = process.cwd();
const mpPath = join(root, 'production/voice/manifest.json');
const manifest = JSON.parse(readFileSync(mpPath, 'utf8'));
const { codeTextBySlot } = readCodeVoiceData(root);
const sources = readSourcesMap(root);

const bySlot = new Map();
for (const s of manifest.samples) {
  if (SLOT_KINDS.indexOf(s.kind) < 0) continue;
  const key = `${s.id}-${s.kind}`;
  if (bySlot.has(key)) throw new Error(`manifest 槽位重复：${key}`);
  bySlot.set(key, s);
}

const errors = [];
let updated = 0;
for (const key of Object.keys(sources)) {
  const s = bySlot.get(key);
  if (!s) { errors.push(`manifest 缺少 ${key} 条目`); continue; }
  const kind = s.kind;
  if (kind !== 'end') {
    const codeText = codeTextBySlot[key];
    if (!codeText || hashVoiceText(codeText) !== hashVoiceText(s.text || '')) {
      errors.push(`${key}: manifest.text「${s.text}」与代码文本「${codeText}」字词不一致，请先确认录音文本并更新 manifest.text 后再同步哈希`);
      continue;
    }
  }
  s.release = `src/assets/char-voice/${key}.mp3`;
  s.buildSource = sources[key];
  s.codeHash = hashVoiceText(kind === 'end' ? s.text : codeTextBySlot[key]);
  s.mp3Sha256 = hashFileSha256(join(root, 'src/assets/char-voice', `${key}.mp3`));
  updated++;
}

const { poetTextBySlot } = readPoetCodeData(root);
const poetSources = readPoetSourcesMap(root);
manifest.poetLines = manifest.poetLines || [];
const poetBySlot = new Map();
for (const s of manifest.poetLines) poetBySlot.set(`${s.id}-${s.kind}`, s);
for (const key of Object.keys(poetSources)) {
  const s = poetBySlot.get(key);
  if (!s) { errors.push(`manifest.poetLines 缺少 ${key} 条目`); continue; }
  if (!poetTextBySlot[key] || hashVoiceText(poetTextBySlot[key]) !== hashVoiceText(s.text || '')) {
    errors.push(`${key}: manifest.poetLines.text「${s.text}」与代码 speechText「${poetTextBySlot[key]}」字词不一致，请先重录并更新 text`);
    continue;
  }
  s.release = `src/assets/poet-voice/${key}.mp3`;
  s.buildSource = poetSources[key];
  s.codeHash = hashVoiceText(poetTextBySlot[key]);
  s.mp3Sha256 = hashFileSha256(join(root, 'src/assets/poet-voice', `${key}.mp3`));
  updated++;
}

if (errors.length) {
  for (const e of errors) console.error('❌ ' + e);
  process.exit(1);
}

writeFileSync(mpPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(`✅ 已同步 ${updated} 条发布槽位（含诗人两槽）的 release / buildSource / codeHash / mp3Sha256`);
