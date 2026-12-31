// 角色语音文本哈希与清单完整性门禁核心（供 check-voice.mjs、refresh-voice-hashes.mjs 与单测共用）。
// 规则（docs/design/heroes/character-voice.md「验收与门禁」）：
// 1. 56 位可选角色（characters.ts 合并 guardians.ts 的 CHARACTERS）四槽 name/call/super/end 齐备；
//    首领与恶魔 10 位不参与选人，按用户拍板仅 name+super 两槽且等 B04 后录制，不在本四槽清单内。
// 2. 文本哈希：name 对 nameZh、call 对 voiceLine、super 对 superZh（guardians 对应 name/voice/move），
//    去标点与空白后做 sha256——句末「！」「。」差异不影响，字词增删改一律判定「改了文案未重录」。
//    end 无代码字段，codeHash 绑定 manifest 记录的实际朗读文本，防止文本与哈希脱钩。
// 3. 成品哈希：mp3Sha256 绑定 src/assets/char-voice/<id>-<kind>.mp3 实际字节，换 mp3 未更新清单即报错。
// 4. 清单完整性：build-voice.mjs SOURCES 与 src/assets/char-voice/*.mp3 均恰好是这 224 槽，无孤儿、无缺失；
//    beast-voice 旧迁移目录已清理不得残留。
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const SLOT_KINDS = ['name', 'call', 'super', 'end'];
export const EXPECTED_OPTIONAL_COUNT = 56;
export const POET_SLOT_KINDS = ['name', 'call', 'super', 'end'];
export const EXPECTED_POET_COUNT = 8;

export function normalizeVoiceText(text) {
  return String(text || '').replace(/[^一-龥A-Za-z0-9]/g, '');
}

export function hashVoiceText(text) {
  return createHash('sha256').update(normalizeVoiceText(text), 'utf8').digest('hex');
}

export function hashFileSha256(filePath) {
  return createHash('sha256').update(readFileSync(filePath)).digest('hex');
}

function matchField(block, key) {
  const m = block.match(new RegExp(key + ":\\s*'([^']*)'"));
  return m ? m[1] : null;
}

/** 从源码读取 56 位可选角色文本源（唯一文本源）与音色族名单。 */
export function readCodeVoiceData(root) {
  const guardSrc = readFileSync(join(root, 'src/core/progression/guardians.ts'), 'utf8');
  const roster = {};
  for (const line of guardSrc.split('\n')) {
    if (!line.includes('id:') || !line.includes('voice:')) continue;
    const id = matchField(line, 'id');
    const name = matchField(line, 'name');
    const move = matchField(line, 'move');
    const voice = matchField(line, 'voice');
    if (id && name !== null && move !== null && voice !== null) {
      roster[id] = { name, call: voice, super: move };
    }
  }

  const charSrc = readFileSync(join(root, 'src/characters.ts'), 'utf8');
  const start = charSrc.indexOf('export const CHARACTERS');
  const end = charSrc.indexOf('ALL_CHARACTER_GROUPS', start);
  const blockSrc = charSrc.slice(start, end > start ? end : undefined);
  const re = /^ {2}(\w+):\s*\{\r?\n([\s\S]*?)^ {2}\},$/gm;
  let m;
  while ((m = re.exec(blockSrc)) !== null) {
    const body = m[2];
    const id = matchField(body, 'id');
    const name = matchField(body, 'nameZh');
    const move = matchField(body, 'superZh');
    const voice = matchField(body, 'voiceLine');
    if (id && name !== null && move !== null && voice !== null) {
      roster[id] = { name, call: voice, super: move };
    }
  }

  const famSrc = readFileSync(join(root, 'src/audio/char-voice-types.ts'), 'utf8');
  const famBlock = famSrc.split('export const CHAR_VOICE_FAMILY')[1].split('};')[0];
  const familyIds = [];
  const fre = /(\w+):\s*'V\d'/g;
  let fm;
  while ((fm = fre.exec(famBlock)) !== null) familyIds.push(fm[1]);

  const codeTextBySlot = {};
  for (const id of Object.keys(roster)) {
    codeTextBySlot[id + '-name'] = roster[id].name;
    codeTextBySlot[id + '-call'] = roster[id].call;
    codeTextBySlot[id + '-super'] = roster[id].super;
  }
  return { codeRoster: roster, codeTextBySlot, familyIds };
}

export function readSourcesMap(root) {
  const src = readFileSync(join(root, 'scripts/voice/build-voice.mjs'), 'utf8');
  const block = src.split('const SOURCES = {')[1].split('\n};')[0];
  const out = {};
  const re = /'([^']+)':\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(block)) !== null) out[m[1]] = m[2];
  return out;
}

/** 读取 8 位诗人源码真值文本：name=「我是＋name！」、call=voice 报名词、super=move 招式名、end=「quote！」（name/end 与 speechText 完全一致）。 */
export function readPoetCodeData(root) {
  const src = readFileSync(join(root, 'src/poets/catalog.ts'), 'utf8');
  const poetNameById = {};
  const poetTextBySlot = {};
  for (const line of src.split('\n')) {
    if (!line.includes('id:') || !line.includes('quote:') || !line.includes('move:')) continue;
    const id = matchField(line, 'id');
    const name = matchField(line, 'name');
    const quote = matchField(line, 'quote');
    const voice = matchField(line, 'voice');
    const move = matchField(line, 'move');
    if (id && name && quote && voice && move) {
      poetNameById[id] = name;
      poetTextBySlot[`${id}-name`] = `我是${name}！`;
      poetTextBySlot[`${id}-call`] = voice;
      poetTextBySlot[`${id}-super`] = move;
      poetTextBySlot[`${id}-end`] = `${quote}！`;
    }
  }
  return { poetIds: Object.keys(poetNameById).sort(), poetNameById, poetTextBySlot };
}

export function readPoetSourcesMap(root) {
  const src = readFileSync(join(root, 'scripts/voice/build-poet-voice.mjs'), 'utf8');
  const block = src.split('export const POET_SOURCES = {')[1].split('\n};')[0];
  const out = {};
  const re = /'([^']+)':\s*'([^']+)'/g;
  let m;
  while ((m = re.exec(block)) !== null) out[m[1]] = m[2];
  return out;
}

/** 诗人四槽纯函数门禁：名单、POET_SOURCES、poet-voice/*.mp3、manifest.poetLines 四方一致，codeHash 绑定 catalog 代码文案真值。 */
export function evaluatePoetVoiceGate(input) {
  const { poetIds, poetNameById, poetTextBySlot, poetSources, poetLines, poetMp3Files, poetFileHashes } = input;
  const problems = [];
  if (poetIds.length !== EXPECTED_POET_COUNT || new Set(poetIds).size !== EXPECTED_POET_COUNT) {
    problems.push(`诗人数量异常：期望 ${EXPECTED_POET_COUNT} 位，读到 ${poetIds.length} 位（去重后 ${new Set(poetIds).size} 位）`);
  }
  const expectedSlots = [];
  for (const id of poetIds) {
    for (const k of POET_SLOT_KINDS) expectedSlots.push(`${id}-${k}`);
  }
  const srcKeys = Object.keys(poetSources || {});
  const srcDiff = diffSets(expectedSlots, srcKeys);
  if (srcDiff.missing.length || srcDiff.extra.length || srcKeys.length !== expectedSlots.length) {
    problems.push(`build-poet-voice.mjs POET_SOURCES 槽位不齐：缺 ${srcDiff.missing.join(',') || '无'}，多/重复 ${srcDiff.extra.join(',') || '无'}`);
  }
  const wantFiles = expectedSlots.map(s => `${s}.mp3`);
  const files = poetMp3Files || [];
  const fileDiff = diffSets(wantFiles, files);
  if (fileDiff.missing.length || fileDiff.extra.length || files.length !== wantFiles.length) {
    problems.push(`poet-voice 目录 mp3 清单不符：缺 ${fileDiff.missing.join(',') || '无'}，孤儿/多余 ${fileDiff.extra.join(',') || '无'}`);
  }
  const hex64 = /^[0-9a-f]{64}$/;
  const lines = Array.isArray(poetLines) ? poetLines : [];
  const bySlot = new Map();
  for (const s of lines) {
    const key = `${s.id}-${s.kind}`;
    if (bySlot.has(key)) problems.push(`manifest.poetLines 槽位重复登记：${key}`);
    bySlot.set(key, s);
  }
  const manDiff = diffSets(expectedSlots, Array.from(bySlot.keys()));
  if (manDiff.missing.length || manDiff.extra.length || lines.length !== expectedSlots.length) {
    problems.push(`manifest.poetLines 四槽条目不完整：缺 ${manDiff.missing.join(',') || '无'}，多/重复 ${manDiff.extra.join(',') || '无'}`);
  }
  for (const key of expectedSlots) {
    const s = bySlot.get(key);
    if (!s) continue;
    const sep = key.lastIndexOf('-');
    const id = key.slice(0, sep);
    if (s.release !== `src/assets/poet-voice/${key}.mp3`) {
      problems.push(`${key}: manifest.poetLines.release 字段应为 src/assets/poet-voice/${key}.mp3，实为 ${s.release}`);
    }
    if (s.buildSource !== poetSources[key]) {
      problems.push(`${key}: manifest.poetLines.buildSource 与 POET_SOURCES 不一致`);
    }
    if (!s.codeHash || !hex64.test(s.codeHash) || hashVoiceText(s.text || '') !== s.codeHash) {
      problems.push(`${key}: manifest.poetLines.text 与 codeHash 不匹配`);
    }
    const codeText = poetTextBySlot[key];
    if (typeof codeText !== 'string' || !codeText) {
      problems.push(`${key}: 诗人代码中找不到对应 speechText 文本源`);
    } else if (hashVoiceText(codeText) !== s.codeHash) {
      problems.push(`${key}: 文案已改未重录——诗人代码文案「${codeText}」与录音文本「${s.text}」不一致，请重录并同步哈希`);
    }
    const actualMp3 = poetFileHashes[`${key}.mp3`];
    if (!s.mp3Sha256 || !hex64.test(s.mp3Sha256)) {
      problems.push(`${key}: manifest.poetLines.mp3Sha256 缺失或格式非法`);
    } else if (actualMp3 !== s.mp3Sha256) {
      problems.push(`${key}.mp3: 诗人成品文件字节与 manifest.poetLines.mp3Sha256 不符`);
    }
  }
  void poetNameById;
  return problems;
}

function diffSets(expected, actual) {
  const es = new Set(expected);
  const as = new Set(actual);
  const missing = expected.filter(x => !as.has(x));
  const extra = actual.filter(x => !es.has(x));
  return { missing, extra };
}

/** 纯函数门禁评估：所有输入以数据传入，便于单测构造负向场景。 */
export function evaluateManifestGate(input) {
  const {
    expectedIds, familyIds, codeTextBySlot, sources, manifest,
    mp3Files, fileHashes, beastVoiceDirExists,
  } = input;
  const problems = [];

  if (expectedIds.length !== EXPECTED_OPTIONAL_COUNT || new Set(expectedIds).size !== EXPECTED_OPTIONAL_COUNT) {
    problems.push(`可选角色数量异常：期望 ${EXPECTED_OPTIONAL_COUNT} 位，读到 ${expectedIds.length} 位（去重后 ${new Set(expectedIds).size} 位）`);
  }
  const famDiff = diffSets(expectedIds, familyIds);
  if (famDiff.missing.length || famDiff.extra.length) {
    problems.push(`CHAR_VOICE_FAMILY 名单与 CHARACTERS 不一致：缺 ${famDiff.missing.join(',') || '无'}，多 ${famDiff.extra.join(',') || '无'}`);
  }

  const expectedSlots = [];
  for (const id of expectedIds) {
    for (const k of SLOT_KINDS) expectedSlots.push(`${id}-${k}`);
  }
  const expectedSet = new Set(expectedSlots);

  const srcKeys = Object.keys(sources);
  const srcDiff = diffSets(expectedSlots, srcKeys);
  if (srcDiff.missing.length || srcDiff.extra.length || srcKeys.length !== expectedSlots.length) {
    problems.push(`build-voice.mjs SOURCES 槽位不齐：缺 ${srcDiff.missing.join(',') || '无'}，多/重复 ${srcDiff.extra.join(',') || '无'}`);
  }

  const wantFiles = expectedSlots.map(s => `${s}.mp3`);
  const fileDiff = diffSets(wantFiles, mp3Files);
  if (fileDiff.missing.length || fileDiff.extra.length || mp3Files.length !== wantFiles.length) {
    problems.push(`char-voice 目录 mp3 清单不符：缺 ${fileDiff.missing.join(',') || '无'}，孤儿/多余 ${fileDiff.extra.join(',') || '无'}`);
  }

  const hex64 = /^[0-9a-f]{64}$/;
  const entries = (manifest.samples || []).filter(s => SLOT_KINDS.indexOf(s.kind) >= 0);
  const bySlot = new Map();
  for (const s of entries) {
    const key = `${s.id}-${s.kind}`;
    if (bySlot.has(key)) problems.push(`manifest 槽位重复登记：${key}`);
    bySlot.set(key, s);
  }
  const manDiff = diffSets(expectedSlots, Array.from(bySlot.keys()));
  if (manDiff.missing.length || manDiff.extra.length || entries.length !== expectedSlots.length) {
    problems.push(`manifest 四槽条目不完整：缺 ${manDiff.missing.join(',') || '无'}，多/重复 ${manDiff.extra.join(',') || '无'}`);
  }

  for (const key of expectedSlots) {
    const s = bySlot.get(key);
    if (!s) continue;
    if (s.release !== `src/assets/char-voice/${key}.mp3`) {
      problems.push(`${key}: manifest.release 字段应为 src/assets/char-voice/${key}.mp3，实为 ${s.release}`);
    }
    if (s.buildSource !== sources[key]) {
      problems.push(`${key}: manifest.buildSource（${s.buildSource}）与 SOURCES（${sources[key]}）不一致`);
    }
    if (!s.codeHash || !hex64.test(s.codeHash) || hashVoiceText(s.text || '') !== s.codeHash) {
      problems.push(`${key}: manifest.text 与 codeHash 不匹配（文案改过但哈希未同步）`);
    }
    const kind = key.split('-').pop();
    if (kind !== 'end') {
      const codeText = codeTextBySlot[key];
      if (typeof codeText !== 'string' || !codeText) {
        problems.push(`${key}: 代码中找不到对应文本源`);
      } else if (hashVoiceText(codeText) !== s.codeHash) {
        problems.push(`${key}: 文案已改未重录——代码文案「${codeText}」与 manifest 录音文本「${s.text}」不一致，请重录并同步哈希`);
      }
    }
    const actualMp3 = fileHashes[`${key}.mp3`];
    if (!s.mp3Sha256 || !hex64.test(s.mp3Sha256)) {
      problems.push(`${key}: manifest.mp3Sha256 缺失或格式非法`);
    } else if (actualMp3 !== s.mp3Sha256) {
      problems.push(`${key}.mp3: 成品文件字节与 manifest.mp3Sha256 不符（重录或重编码后需同步 manifest）`);
    }
  }

  if (beastVoiceDirExists) {
    problems.push('src/assets/beast-voice 旧迁移目录仍存在残档，请清理（代码已统一走 char-voice）');
  }
  return problems;
}

/** 从磁盘收集真实数据并执行门禁，返回 { problems, slotCount }。 */
export function verifyVoiceReleaseGate(root) {
  const { codeRoster, codeTextBySlot, familyIds } = readCodeVoiceData(root);
  const sources = readSourcesMap(root);
  const manifest = JSON.parse(readFileSync(join(root, 'production/voice/manifest.json'), 'utf8'));
  const outDir = join(root, 'src/assets/char-voice');
  const mp3Files = existsSync(outDir) ? readdirSync(outDir).filter(f => f.endsWith('.mp3')).sort() : [];
  const fileHashes = {};
  for (const f of mp3Files) fileHashes[f] = hashFileSha256(join(outDir, f));
  const poetProblems = evaluatePoetVoiceGate({
    ...readPoetCodeData(root),
    poetSources: readPoetSourcesMap(root),
    poetLines: manifest.poetLines || [],
    poetMp3Files: existsSync(join(root, 'src/assets/poet-voice'))
      ? readdirSync(join(root, 'src/assets/poet-voice')).filter(f => f.endsWith('.mp3')).sort()
      : [],
    poetFileHashes: (() => {
      const dir = join(root, 'src/assets/poet-voice');
      const out = {};
      if (existsSync(dir)) {
        for (const f of readdirSync(dir).filter(x => x.endsWith('.mp3'))) out[f] = hashFileSha256(join(dir, f));
      }
      return out;
    })(),
  });
  const problems = [
    ...evaluateManifestGate({
      expectedIds: Object.keys(codeRoster).sort(),
      familyIds,
      codeTextBySlot,
      sources,
      manifest,
      mp3Files,
      fileHashes,
      beastVoiceDirExists: existsSync(join(root, 'src/assets/beast-voice')),
    }),
    ...poetProblems,
  ];
  return {
    problems,
    slotCount: Object.keys(sources).length,
    roleCount: Object.keys(codeRoster).length,
    poetSlotCount: Object.keys(readPoetSourcesMap(root)).length,
  };
}
