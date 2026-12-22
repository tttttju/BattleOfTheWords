import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/characters';
import { MODEL_BY_CHAR, WEBGL_STAGE_READY, modelForCharacter } from '../src/ui/battle/stage';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const MODELS_DIR = resolve(ROOT, 'src/assets/models');

interface GlbInfo {
  animations: string[];
  materials: string[];
  joints: number;
  byteLength: number;
  tris: number;
  extRequired: string[];
  images: number;
}

function readGlb(id: string): GlbInfo {
  const file = readFileSync(resolve(MODELS_DIR, id + '.glb'));
  expect(file.toString('ascii', 0, 4)).toBe('glTF');
  expect(file.readUInt32LE(4)).toBe(2);
  expect(file.readUInt32LE(8)).toBe(file.length);
  const jsonEnd = 20 + file.readUInt32LE(12);
  const json = JSON.parse(file.toString('utf8', 20, jsonEnd));
  expect(json.buffers[0].uri).toBeUndefined();
  expect(json.images.every((image: { uri?: string; bufferView?: number }) => image.uri === undefined && image.bufferView !== undefined)).toBe(true);
  const prims = (json.meshes || []).flatMap((m: { primitives: { indices: number }[] }) => m.primitives);
  return {
    animations: (json.animations || []).map((a: { name: string }) => a.name),
    materials: (json.materials || []).map((m: { name: string }) => m.name),
    joints: json.skins?.[0]?.joints?.length || 0,
    byteLength: file.length,
    tris: Math.round(prims.reduce((s: number, p: { indices: number }) => s + json.accessors[p.indices].count / 3, 0)),
    extRequired: json.extensionsRequired || [],
    images: (json.images || []).length,
  };
}

describe('3D 模型清单与 GLB 资产（P1）', () => {
  it('3D 舞台已启用', () => {
    expect(WEBGL_STAGE_READY).toBe(true);
  });

  it('清单里每个模型都对应真实角色，且 GLB 文件存在并符合动作/战甲/短绒约定', () => {
    const ids = Object.keys(MODEL_BY_CHAR);
    expect(ids.length).toBeGreaterThan(0);
    for (const charId of ids) {
      expect(CHARACTERS[charId as keyof typeof CHARACTERS], charId + ' 应在角色表里').toBeTruthy();
      const modelId = MODEL_BY_CHAR[charId];
      const path = resolve(MODELS_DIR, modelId + '.glb');
      expect(existsSync(path), charId + ' 的模型文件缺失').toBe(true);
      const glb = readGlb(modelId);
      for (const clip of ['Idle', 'Run', 'Attack', 'Hit', 'Victory', 'Awaken', 'Ultimate', 'Ko']) {
        expect(glb.animations, modelId + ' 缺少动作 ' + clip).toContain(clip);
      }
      expect(glb.joints).toBeGreaterThanOrEqual(20);
      expect(glb.joints).toBeLessThanOrEqual(40);
      // v4 起：29 个材质合并为 ≤4 个（颜色烘焙进顶点色），体素材质以 Plush 命名
      expect(glb.materials.length).toBeLessThanOrEqual(4);
      expect(glb.materials.some((n) => n.startsWith('Plush')), modelId + ' 缺少 Plush 体材质').toBe(true);
      expect(glb.tris).toBeLessThanOrEqual(60000);
      expect(glb.extRequired).toContain('EXT_meshopt_compression');
      expect(glb.images).toBeGreaterThan(0);
      expect(glb.byteLength).toBeLessThanOrEqual(1.5 * 1024 * 1024);
    }
  });

  it('模型门禁：check-models 对现有模型全部通过', async () => {
    const { checkGlb } = (await import('../scripts/check/check-models.mjs')) as {
      checkGlb: (file: string) => { errors: string[] };
    };
    for (const charId of Object.keys(MODEL_BY_CHAR)) {
      const res = checkGlb(resolve(MODELS_DIR, MODEL_BY_CHAR[charId] + '.glb'));
      expect(res.errors, charId).toEqual([]);
    }
  });

  it('团团有 3D 模型，未登记的角色回落到精灵', () => {
    expect(modelForCharacter('tuantuan')).toBe('tuantuan');
    expect(modelForCharacter('blaze')).toBeUndefined();
    expect(modelForCharacter('pet-p1')).toBeUndefined();
  });

  it('vite 构建会把模型以 base64 块写进单文件 HTML', () => {
    const cfg = readFileSync(resolve(ROOT, 'vite.config.ts'), 'utf8');
    expect(cfg).toContain('data-model=');
    expect(cfg).toContain('src/assets/models');
  });

  it('托管版：vite 输出分文件模型与 manifest，PWA 资产齐全', () => {
    const cfg = readFileSync(resolve(ROOT, 'vite.config.ts'), 'utf8');
    expect(cfg).toContain('wa-model-urls');
    expect(cfg).toContain("mode === 'hosted'");
    expect(cfg).toContain('dist-hosted');
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));
    expect(pkg.scripts['build:hosted']).toBeTruthy();
    const manifest = JSON.parse(readFileSync(resolve(ROOT, 'public/manifest.webmanifest'), 'utf8'));
    expect(manifest.display).toBe('standalone');
    expect(manifest.orientation).toBe('landscape');
    for (const icon of manifest.icons) {
      expect(existsSync(resolve(ROOT, 'public', String(icon.src).replace('./', ''))), icon.src + ' 缺失').toBe(true);
    }
    const sw = readFileSync(resolve(ROOT, 'public/sw.js'), 'utf8');
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain("addEventListener('install'");
    expect(sw).toContain("headers.has('range')");
    const main = readFileSync(resolve(ROOT, 'src/main.ts'), 'utf8');
    expect(main).toContain('registerHosted()');
    const pwa = readFileSync(resolve(ROOT, 'src/core/platform/pwa.ts'), 'utf8');
    expect(pwa).toContain('link[rel="manifest"]');
    expect(pwa).toContain('isSecureContext');
    const model = readFileSync(resolve(ROOT, 'src/ui/battle/stage/model-source.ts'), 'utf8');
    expect(model).toContain('wa-model-urls');
  });
});