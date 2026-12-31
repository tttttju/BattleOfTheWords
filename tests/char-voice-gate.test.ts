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
  readPoetCodeData,
  readPoetSourcesMap,
  evaluatePoetVoiceGate,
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

import {poetFor, POETS, speechText} from '../src/poets/catalog';

function makePoetSnapshot() {
  const { poetIds, poetNameById, poetTextBySlot } = readPoetCodeData(root);
  const poetSources = readPoetSourcesMap(root);
  const manifest = JSON.parse(readFileSync(join(root, 'production/voice/manifest.json'), 'utf8'));
  const outDir = join(root, 'src/assets/poet-voice');
  const poetMp3Files = readdirSync(outDir).filter((f: string) => f.endsWith('.mp3')).sort();
  const poetFileHashes: Record<string, string> = {};
  for (const f of poetMp3Files) poetFileHashes[f] = hashFileSha256(join(outDir, f));
  return {
    poetIds, poetNameById, poetTextBySlot, poetSources,
    poetLines: JSON.parse(JSON.stringify(manifest.poetLines || [])),
    poetMp3Files, poetFileHashes,
  };
}

describe('S05 诗人系列四槽语音门禁', () => {
  it('8 位诗人源码解析文本与 catalog name/voice/move/quote 完全一致，32 句全量通过门禁', () => {
    const { poetIds, poetTextBySlot } = readPoetCodeData(root);
    expect(poetIds).toEqual(POETS.map(p => p.id).sort());
    expect(poetIds).toHaveLength(8);
    const expectedTexts: Record<string, string> = {};
    for (const p of POETS) {
      expectedTexts[`${p.id}-name`] = speechText(p, 'name');
      expectedTexts[`${p.id}-call`] = p.voice;
      expectedTexts[`${p.id}-super`] = p.move;
      expectedTexts[`${p.id}-end`] = speechText(p, 'end');
    }
    expect(poetTextBySlot).toEqual(expectedTexts);
    const result = verifyVoiceReleaseGate(root);
    expect(result.problems).toEqual([]);
    expect(result.poetSlotCount).toBe(32);
    expect(evaluatePoetVoiceGate(makePoetSnapshot())).toEqual([]);
  });

  it('负向：诗人名字/名句文案改了未重录、漏 mp3、孤儿 mp3、漏登或哈希不符均被拦截', () => {
    const s1 = makePoetSnapshot();
    s1.poetTextBySlot['libai-end'] = '静夜思！';
    expect(evaluatePoetVoiceGate(s1).some(p => p.includes('libai-end') && p.includes('文案已改未重录'))).toBe(true);

    const s2 = makePoetSnapshot();
    s2.poetTextBySlot['sushi-name'] = '我是苏东坡！';
    expect(evaluatePoetVoiceGate(s2).some(p => p.includes('sushi-name') && p.includes('文案已改未重录'))).toBe(true);

    const sSuper = makePoetSnapshot();
    sSuper.poetTextBySlot['libai-super'] = '静夜思';
    expect(evaluatePoetVoiceGate(sSuper).some(p => p.includes('libai-super') && p.includes('文案已改未重录'))).toBe(true);

    const s3 = makePoetSnapshot();
    s3.poetMp3Files = s3.poetMp3Files.filter(f => f !== 'liqingzhao-name.mp3');
    s3.poetMp3Files.push('orphan-poet-end.mp3');
    const p3 = evaluatePoetVoiceGate(s3);
    expect(p3.some(p => p.includes('缺 liqingzhao-name.mp3'))).toBe(true);
    expect(p3.some(p => p.includes('孤儿/多余 orphan-poet-end.mp3'))).toBe(true);

    const s4 = makePoetSnapshot();
    s4.poetLines = s4.poetLines.filter((s: { id: string; kind: string }) => !(s.id === 'xinqiji' && s.kind === 'name'));
    expect(evaluatePoetVoiceGate(s4).some(p => p.includes('poetLines 四槽条目不完整'))).toBe(true);

    const s5 = makePoetSnapshot();
    s5.poetFileHashes['yangwanli-end.mp3'] = '0'.repeat(64);
    expect(evaluatePoetVoiceGate(s5).some(p => p.includes('yangwanli-end.mp3') && p.includes('mp3Sha256 不符'))).toBe(true);
  });
});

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
