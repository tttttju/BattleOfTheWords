// 3D 模型质量门禁：构建前检查 src/assets/models/*.glb 是否满足第四节的品质预算。
// 任一不过即退出码 1（接入 npm run build / build:hosted / build:lite）。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const DIR = join(ROOT, 'src/assets/models');
export const LIMITS = {
  maxBytes: 1.5 * 1024 * 1024,
  maxTris: 60000,
  maxJoints: 40,
  maxMaterials: 4,
  maxTexture: 2048,
  maxImages: 6,
};
export const REQUIRED_CLIPS = ['Idle', 'Run', 'Attack', 'Hit', 'Victory', 'Awaken', 'Ultimate', 'Ko'];
const ALLOWED_EXT = new Set(['EXT_meshopt_compression', 'KHR_mesh_quantization']);

function imageSize(bytes) {
  // PNG：IHDR 从第 16 字节起宽高
  if (bytes.length > 24 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return { w: v.getUint32(16), h: v.getUint32(20) };
  }
  // WebP（VP8X / VP8 / VP8L）
  if (bytes.length > 30 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    const tag = bytes.toString('ascii', 12, 16);
    if (tag === 'VP8X') {
      const w = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const h = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return { w, h };
    }
    if (tag === 'VP8 ') {
      return { w: (bytes[26] | (bytes[27] << 8)) & 0x3fff, h: (bytes[28] | (bytes[29] << 8)) & 0x3fff };
    }
  }
  return null;
}

export function checkGlb(file) {
  const errors = [];
  const buf = readFileSync(file);
  if (buf.length > LIMITS.maxBytes) errors.push(`体积 ${(buf.length / 1048576).toFixed(2)}MB 超过 ${LIMITS.maxBytes / 1048576}MB`);
  if (buf.toString('ascii', 0, 4) !== 'glTF') return { errors: ['不是 GLB 文件'], stats: null };
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  const binStart = 20 + jsonLen + 8;
  const prims = (json.meshes || []).flatMap((m) => m.primitives || []);
  const tris = prims.reduce((s, p) => s + ((json.accessors[p.indices]?.count || 0) / 3), 0);
  const joints = json.skins?.[0]?.joints?.length || 0;
  const materials = (json.materials || []).length;
  const clips = (json.animations || []).map((a) => a.name);
  const images = json.images || [];
  const extUsed = json.extensionsUsed || [];
  const extReq = json.extensionsRequired || [];

  if (tris > LIMITS.maxTris) errors.push(`三角面 ${tris} 超过 ${LIMITS.maxTris}`);
  if (joints > LIMITS.maxJoints) errors.push(`关节 ${joints} 超过 ${LIMITS.maxJoints}`);
  if (joints === 0) errors.push('缺少蒙皮骨架');
  if (materials > LIMITS.maxMaterials) errors.push(`材质 ${materials} 超过 ${LIMITS.maxMaterials}`);
  for (const clip of REQUIRED_CLIPS) if (!clips.includes(clip)) errors.push(`缺少动作 ${clip}`);
  for (const ext of extReq) if (!ALLOWED_EXT.has(ext)) errors.push(`未登记的必需扩展 ${ext}`);
  if (!extReq.includes('EXT_meshopt_compression')) errors.push('未使用 EXT_meshopt_compression 压缩');
  if ((json.buffers || []).some((b) => b.uri)) errors.push('模型引用了外部 bin 文件');
  let maxTex = 0;
  for (const im of images) {
    if (im.uri || im.bufferView === undefined) { errors.push('贴图未内嵌'); continue; }
    const bv = json.bufferViews[im.bufferView];
    const bytes = buf.subarray(binStart + bv.byteOffset, binStart + bv.byteOffset + bv.byteLength);
    const dim = imageSize(bytes);
    if (!dim) { errors.push(`无法识别贴图尺寸（${im.mimeType || '未知格式'}）`); continue; }
    maxTex = Math.max(maxTex, dim.w, dim.h);
    if (dim.w > LIMITS.maxTexture || dim.h > LIMITS.maxTexture) errors.push(`贴图 ${dim.w}x${dim.h} 超过 ${LIMITS.maxTexture}`);
  }
  if (images.length > LIMITS.maxImages) errors.push(`贴图数量 ${images.length} 超过 ${LIMITS.maxImages}`);
  // 顶点属性与包围盒
  let hasSkinAttrs = true;
  let hasColor = true;
  for (const p of prims) {
    if (p.attributes.JOINTS_0 === undefined || p.attributes.WEIGHTS_0 === undefined) hasSkinAttrs = false;
    if (p.attributes.COLOR_0 === undefined) hasColor = false;
    const acc = json.accessors[p.attributes.POSITION];
    const nums = [...(acc.min || []), ...(acc.max || [])];
    if (nums.length < 6 || nums.some((n) => !Number.isFinite(n))) errors.push('包围盒含 NaN 或缺失');
  }
  if (!hasSkinAttrs) errors.push('存在未绑定的网格');
  if (!hasColor) errors.push('缺少顶点色 COLOR_0（材质颜色需烘焙在顶点色里）');
  const stats = { bytes: buf.length, tris: Math.round(tris), joints, materials, clips, maxTex, extUsed };
  return { errors, stats };
}

function main() {
  if (!existsSync(DIR)) { console.log('[check-models] 无模型目录，跳过'); return; }
  const files = readdirSync(DIR).filter((f) => f.endsWith('.glb')).sort();
  let bad = 0;
  for (const f of files) {
    const { errors, stats } = checkGlb(join(DIR, f));
    if (errors.length) {
      bad++;
      console.error(`[check-models] ✗ ${f}: ${errors.join('；')}`);
    } else {
      console.log(`[check-models] ✓ ${f}: ${(stats.bytes / 1048576).toFixed(2)}MB · ${stats.tris} 面 · ${stats.joints} 关节 · ${stats.materials} 材质 · ${stats.clips.length} 动作 · 贴图≤${stats.maxTex}px`);
    }
  }
  if (bad) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
