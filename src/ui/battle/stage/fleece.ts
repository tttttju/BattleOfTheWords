import * as THREE from 'three';

/** 给毛绒表面挂一层短绒：返回的 attach 在克隆体上生成一个新的蒙皮网格，几何与材质共享。 */
export type FleeceAttach = (part: THREE.SkinnedMesh) => THREE.SkinnedMesh;

interface FleeceAttributes {
  position: THREE.BufferAttribute;
  normal: THREE.BufferAttribute;
  color: THREE.BufferAttribute;
  skinIndex: THREE.BufferAttribute;
  skinWeight: THREE.BufferAttribute;
}

/**
 * 短绒移植自 production/prototypes/tuantuan/fleece.mjs（团团样板）：
 * 按三角面面积采样，生成带顶点色与蒙皮权重的三棱绒毛，随机打乱三角形顺序，
 * 这样同一个顶点缓冲可以用 setDrawRange 调不同密度（双人 0.44、单人更密）。
 */
export function growFleece(surface: THREE.SkinnedMesh): FleeceAttach {
  const geometry = surface.geometry;
  const index = geometry.index;
  if (!index) throw new Error('短绒表面缺少索引');
  const a = geometry.attributes as unknown as FleeceAttributes;
  const p = new THREE.Vector3();
  const q = p.clone();
  const r = p.clone();
  const n = p.clone();
  const v = p.clone();
  const tangent = p.clone();
  const side = p.clone();
  const dir = p.clone();
  const verts: number[] = [];
  const rgb: number[] = [];
  const normal: number[] = [];
  const skin: number[] = [];
  const weights: number[] = [];
  let seed = 8881;
  function rand(): number {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const point = new THREE.Vector3();
  const tint = new THREE.Vector3();
  for (let t = 0; t < index.count; t += 3) {
    const ids = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    p.fromBufferAttribute(a.position, ids[0]);
    q.fromBufferAttribute(a.position, ids[1]).sub(p);
    r.fromBufferAttribute(a.position, ids[2]).sub(p);
    const count = Math.floor(v.crossVectors(q, r).length() * 924 + rand());
    for (let j = 0; j < count; j++) {
      let u = rand();
      let w = rand();
      if (u + w > 1) { u = 1 - u; w = 1 - w; }
      const bary = [1 - u - w, u, w];
      point.copy(p).addScaledVector(q, u).addScaledVector(r, w);
      const { x, y, z } = point;
      if (y > 0.49 && y < 0.93) continue; // 腰带下面不长绒
      n.setScalar(0);
      tint.setScalar(0);
      for (let k = 0; k < 3; k++) {
        n.addScaledVector(v.fromBufferAttribute(a.normal, ids[k]), bary[k]);
        tint.addScaledVector(v.fromBufferAttribute(a.color, ids[k]), bary[k]);
      }
      n.normalize();
      const face = z > 0.64 && y > 1.36 && y < 2.28;
      const len = (face ? 0.022 : 0.05) * (0.53 + 0.7 * rand());
      dir.set(0.72 * x + rand() - 0.5, -0.54 + rand() * 0.8, -0.45 + rand() * 0.6);
      dir.addScaledVector(n, -dir.dot(n)).normalize().multiplyScalar(0.74).addScaledVector(n, 0.76);
      tangent.set(rand() - 0.5, rand() - 0.5, rand() - 0.5);
      side.crossVectors(dir, tangent).normalize().multiplyScalar(0.004 + rand() * 0.004);
      const base = rand() * 0.28 + 0.81;
      const bone = ids[bary.indexOf(Math.max(bary[0], bary[1], bary[2]))];
      for (const sign of [-1, 1, 0]) {
        v.copy(point).addScaledVector(side, sign).addScaledVector(n, -0.005);
        if (!sign) v.addScaledVector(dir, len);
        verts.push(v.x, v.y, v.z);
        const gain = base * (sign ? 0.91 : 1.12);
        rgb.push(tint.x * gain, tint.y * gain, tint.z * gain);
        normal.push(n.x, n.y, n.z);
        skin.push(a.skinIndex.getX(bone), a.skinIndex.getY(bone), 0, 0);
        weights.push(a.skinWeight.getX(bone), a.skinWeight.getY(bone), 0, 0);
      }
    }
  }
  // 打乱三角形顺序，让同一个缓冲能按任意比例截取。
  const indices: number[] = [];
  for (let i = 0; i < verts.length / 9; i++) {
    const k = Math.floor(rand() * (i + 1));
    if (k !== i) indices[i] = indices[k];
    indices[k] = i;
  }
  const tri: number[] = [];
  for (let i = 0; i < indices.length; i++) tri.push(3 * indices[i], 3 * indices[i] + 1, 3 * indices[i] + 2);
  const fibers = new THREE.BufferGeometry();
  fibers.setIndex(tri);
  fibers.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  fibers.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
  fibers.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  fibers.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(skin, 4));
  fibers.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weights, 4));
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, side: THREE.DoubleSide });
  // 法线跟着蒙皮朝向走，不受绒毛三角形绕序影响。
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;',
    );
  };
  return function attach(part: THREE.SkinnedMesh): THREE.SkinnedMesh {
    const mesh = new THREE.SkinnedMesh(fibers, material);
    mesh.bind(part.skeleton, part.bindMatrix);
    if (part.parent) part.parent.add(mesh);
    return mesh;
  };
}