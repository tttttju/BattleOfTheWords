// 模型压缩：量化 + EXT_meshopt_compression（解码器内嵌在 three 的 meshopt_decoder.module.js，离线单文件也能用）。
// 用法：node scripts/models/compress-models.mjs <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, resample } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { readFileSync, statSync, writeFileSync } from 'node:fs';

const [, , inPath, outPath] = process.argv;
if (!inPath || !outPath) {
  console.error('用法：node scripts/models/compress-models.mjs <in.glb> <out.glb>');
  process.exit(1);
}

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const doc = await io.read(inPath);
await doc.transform(
  resample(),
  prune(),
  dedup(),
  quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12, quantizeColor: 8, quantizeWeight: 8 }),
  meshopt({ encoder: MeshoptEncoder, level: 'high' }),
  prune(),
);
await io.write(outPath, doc);
const before = statSync(inPath).size;
const after = statSync(outPath).size;
console.log(`[compress] ${inPath} ${(before / 1048576).toFixed(2)}MB -> ${outPath} ${(after / 1048576).toFixed(2)}MB`);
