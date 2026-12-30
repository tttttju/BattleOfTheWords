import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { CHARACTERS } from '../src/characters';
import { CHAR_VOICE_FAMILY } from '../src/audio/char-voice-types';
import {
  normalizeVoiceText,
  hashVoiceText,
  hashFileSha256,
  readCodeVoiceData,
  readSourcesMap,
  evaluateManifestGate,
  verifyVoiceReleaseGate,
} from '../scripts/voice/voice-gate.mjs';

const root = '.';

function makeSnapshot() {
  const { codeRoster, codeTextBySlot, familyIds } = readCodeVoiceData(root);
  const sources = readSourcesMap(root);
  const manifest = JSON.parse(readFileSync(join(root, 'production/voice/manifest.json'), 'utf8'));
  const outDir = join(root, 'src/assets/char-voice');
  const mp3Files = readdirSync(outDir).filter((f: string) => f.endsWith('.mp3')).sort();
  const fileHashes: Record<string, string> = {};
  for (const f of mp3Files) fileHashes[f] = hashFileSha256(join(outDir, f));
  return {
    expectedIds: Object.keys(codeRoster).sort(),
    familyIds: [...familyIds],
    codeTextBySlot: { ...codeTextBySlot },
    sources: { ...sources },
    manifest: JSON.parse(JSON.stringify(manifest)),
    mp3Files: [...mp3Files],
    fileHashes: { ...fileHashes },
    beastVoiceDirExists: false,
  };
}

import {poetFor} from '../src/poets/catalog';

describe('O05 角色语音文本哈希与清单门禁', () => {
  it('56 位内嵌配音角色与音色族名单一致，源码解析文本与 CHARACTERS 真值完全对齐', () => {
    const ids = Object.keys(CHARACTERS).filter(id=>!poetFor(id)).sort();
    expect(Object.keys(CHARACTERS)).toHaveLength(64);
    const { codeTextBySlot, familyIds } = readCodeVoiceData(root);
    expect(ids).toHaveLength(56);
    expect([...familyIds].sort()).toEqual(ids);
    expect(Object.keys(CHAR_VOICE_FAMILY).sort()).toEqual(ids);
    const table: Record<string, { nameZh: string; voiceLine: string; superZh: string }> = CHARACTERS;
    for (const id of ids) {
      const c = table[id];
      expect(codeTextBySlot[`${id}-name`]).toBe(c.nameZh);
      expect(codeTextBySlot[`${id}-call`]).toBe(c.voiceLine);
      expect(codeTextBySlot[`${id}-super`]).toBe(c.superZh);
    }
  });

  it('当前仓库 224 条四槽通过完整门禁（含真实 mp3 哈希与 beast-voice 清理）', () => {
    expect(existsSync(join(root, 'src/assets/beast-voice'))).toBe(false);
    const result = verifyVoiceReleaseGate(root);
    expect(result.problems).toEqual([]);
    expect(result.slotCount).toBe(224);
    const snap = makeSnapshot();
    expect(evaluateManifestGate(snap)).toEqual([]);
  });

  it('文本哈希忽略句末标点与空白，但字词改动必须改变哈希', () => {
    expect(normalizeVoiceText('焰！出拳就要快。')).toBe('焰出拳就要快');
    expect(hashVoiceText('焰！出拳就要快！')).toBe(hashVoiceText('焰，出拳就要快。'));
    expect(hashVoiceText('青龙！苍海起！')).not.toBe(hashVoiceText('青龙！苍海起云！'));
  });

  it('负向：改了代码文案未重录即被拦截', () => {
    const snap = makeSnapshot();
    snap.codeTextBySlot['blaze-call'] = '焰！出拳就要快狠！';
    const problems = evaluateManifestGate(snap);
    expect(problems.some((p: string) => p.includes('blaze-call') && p.includes('文案已改未重录'))).toBe(true);
  });

  it('负向：缺 mp3、有孤儿 mp3、manifest 漏登槽位均被拦截', () => {
    const missing = makeSnapshot();
    missing.mp3Files = missing.mp3Files.filter(f => f !== 'blaze-end.mp3');
    expect(evaluateManifestGate(missing).some((p: string) => p.includes('缺 blaze-end.mp3'))).toBe(true);

    const orphan = makeSnapshot();
    orphan.mp3Files.push('orphan-super.mp3');
    expect(evaluateManifestGate(orphan).some((p: string) => p.includes('orphan-super.mp3'))).toBe(true);

    const noEntry = makeSnapshot();
    noEntry.manifest.samples = noEntry.manifest.samples.filter(
      (s: Record<string, unknown>) => !(s.id === 'blaze' && s.kind === 'end'),
    );
    expect(evaluateManifestGate(noEntry).some((p: string) => p.includes('manifest 四槽条目不完整'))).toBe(true);
  });

  it('负向：mp3 被替换但 mp3Sha256 未更新、或 beast-voice 残档存在即失败', () => {
    const tampered = makeSnapshot();
    tampered.fileHashes['otter-super.mp3'] = '0'.repeat(64);
    expect(evaluateManifestGate(tampered).some((p: string) => p.includes('otter-super.mp3: 成品文件字节与 manifest.mp3Sha256 不符'))).toBe(true);

    const legacy = makeSnapshot();
    legacy.beastVoiceDirExists = true;
    expect(evaluateManifestGate(legacy).some((p: string) => p.includes('beast-voice'))).toBe(true);
  });
});
