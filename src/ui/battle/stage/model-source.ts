import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { growFleece, type FleeceAttach } from './fleece';

/**
 * 角色 → 3D 模型清单。当前只有团团的第四版 GLB（v4）；P3 批量生成的角色逐个登记在这里，
 * 没有登记的角色继续用精灵图，同一场对局里两种显示可以并存。
 */
export const MODEL_BY_CHAR: Record<string, string> = { tuantuan: 'tuantuan' };

export function modelForCharacter(charId: string): string | undefined {
  return MODEL_BY_CHAR[charId];
}

export interface ModelTemplate {
  id: string;
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  /** 模型站高、左右中心与脚底高度（世界单位），用来换算成竞技场像素。 */
  height: number;
  centerX: number;
  minY: number;
  /** 毛绒表面节点名；没有毛绒表面时为 null。 */
  surfaceName: string | null;
  /** 短绒几何比较重，首次需要时才生成，之后同模型的所有克隆共用。 */
  fleece(): FleeceAttach | null;
}

const cache = new Map<string, Promise<ModelTemplate>>();

function decodeBase64(text: string): ArrayBuffer {
  const bin = atob(text.replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

/** 离线单文件版：模型由 vite 插件以 <script type="text/plain" data-model="..."> 的 base64 块写入 HTML。 */
function modelText(id: string): string | null {
  if (typeof document === 'undefined') return null;
  const el = document.querySelector('script[type="text/plain"][data-model="' + id + '"]');
  return el ? el.textContent || '' : null;
}

/** 托管版：HTML 里的 #wa-model-urls 记录每个模型带哈希的文件地址。 */
function modelUrls(): Record<string, string> {
  if (typeof document === 'undefined') return {};
  const el = document.querySelector('#wa-model-urls');
  if (!el) return {};
  try {
    return JSON.parse(el.textContent || '{}') as Record<string, string>;
  } catch {
    return {};
  }
}

async function loadModelData(id: string): Promise<ArrayBuffer> {
  const text = modelText(id);
  if (text) return decodeBase64(text);
  const rel = modelUrls()[id];
  if (!rel) throw new Error('缺少模型数据：' + id);
  const res = await fetch(new URL(rel, document.baseURI).href);
  if (!res.ok) throw new Error('模型下载失败：' + id + ' ' + res.status);
  return res.arrayBuffer();
}

async function parseModel(id: string): Promise<ModelTemplate> {
  const data = await loadModelData(id);
  const loader = new GLTFLoader();
  // v4 起模型用 EXT_meshopt_compression 压缩；解码器是内嵌 wasm 的 JS 模块，离线单文件也能用。
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(data, '');
  const scene = gltf.scene;
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene);
  let found: THREE.SkinnedMesh | null = null;
  scene.traverse((node) => {
    if (found) return;
    const mesh = node as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const material = mesh.material as THREE.Material | THREE.Material[];
    const name = Array.isArray(material) ? '' : material.name;
    // v3 身体材质叫 Plush-fefefe；v4 合并成 Plush（其余毛绒部件同材质）。
    if (name === 'Plush-fefefe' || name === 'Plush') found = mesh;
  });
  const surface = found as THREE.SkinnedMesh | null;
  let fleece: FleeceAttach | null = null;
  return {
    id,
    scene,
    animations: gltf.animations,
    height: Math.max(0.001, box.max.y - box.min.y),
    centerX: (box.min.x + box.max.x) / 2,
    minY: box.min.y,
    surfaceName: surface ? surface.name : null,
    fleece() {
      if (!fleece && surface) fleece = growFleece(surface);
      return fleece;
    },
  };
}

export function loadModel(id: string): Promise<ModelTemplate> {
  const hit = cache.get(id);
  if (hit) return hit;
  const task = parseModel(id).catch((err) => {
    cache.delete(id);
    throw err;
  });
  cache.set(id, task);
  return task;
}

/** 每个角色实例克隆一份骨架（几何与贴图共享），可独立摆姿势。 */
export function clonePuppet(template: ModelTemplate): THREE.Group {
  return cloneSkeleton(template.scene) as THREE.Group;
}