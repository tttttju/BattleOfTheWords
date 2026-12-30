// 从正式文件读取，不回写。生成无角色网格的 T2 骨架、动作库及纹理对照模型。
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, prune } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import { crc32, deflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { checkGlb } from '../check/check-models.mjs';

const src = 'src/assets/models/tuantuan.glb';
const out = process.argv[2]==='--test' ? 'dist-t2-test' : 'dist-t2';
mkdirSync(out, { recursive:true });
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder':MeshoptDecoder });
const doc = await io.read(src);
const root = doc.getRoot();
const joints = root.listSkins()[0].listJoints();
assert.equal(new Set(joints.map(n => n.getName())).size, 24);
const shared = ['Idle','Run','Attack','Hit','Victory','Ko'];
for (const ext of root.listExtensionsUsed()) ext.dispose();
await doc.transform(dequantize());
await io.write(out+'/source.glb',doc);
for (const a of root.listAnimations()) {
  if (!shared.includes(a.getName())) { removeClip(a); continue; }
  for (const c of a.listChannels()) {
    assert.ok(joints.includes(c.getTargetNode()));
    const sampler = c.getSampler();
    assert.ok(sampler.getOutput().getArray().every(Number.isFinite));
    assert.ok(sampler.getInput().getArray().every((v,i,t) => !i || v > t[i-1]));
  }
}
assert.deepEqual(root.listAnimations().map(a=>a.getName()).sort(),shared.slice().sort());
for (const n of root.listNodes()) {
  if (n.getMesh()) n.dispose();
  else if (!joints.includes(n)) n.setName('T2');
}
await doc.transform(prune({ keepLeaves:true }));
assert.equal(root.listMeshes().length + root.listTextures().length + root.listSkins().length,0);
assert.ok(joints.every(n => root.listNodes().includes(n)));
await io.write(out+'/motions.glb',doc);
function removeClip(a) {
  for (const channel of a.listChannels()) channel.dispose();
  for (const sampler of a.listSamplers()) sampler.dispose();
  a.dispose();
}
for (const a of root.listAnimations()) removeClip(a);
await doc.transform(prune({ keepLeaves:true }));
await io.write(out+'/rig.glb',doc);

// 无缝短纤维。每根纤维沿切线隆起，色深与法线共用高度场，跨边界环绕。
const size = 2048;
const field = new Int16Array(size*size);
const at = (x,y) => (y & 2047)*size + (x & 2047);
let seed = 721;
const rand = () => (seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296;
for (let i=0;i<11100;i++) {
  const x=rand()*size, y=rand()*size, len=5+Math.floor(rand()*13);
  const angle=Math.PI*(rand()*.6+.2)+.35*Math.sin(x*Math.PI/128);
  const sign=rand()<.5?1:-1;
  for (let t=0;t<len;t++) {
    field[at(Math.floor(x+t*Math.cos(angle)),Math.floor(y+t*Math.sin(angle)))] +=
      sign*(t<2 || t>=len-2 ? 1 : 2);
  }
}
// 大尺度明暗在远景 mip 中仍可见，小尺度短绒在近景产生起伏。
const wool=Int8Array.from({length:256*256},()=>Math.round((rand()+rand()-1)*28));
function uint(n) {
  const b=Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type,data) {
  const bytes=Buffer.concat([Buffer.from(type),data]);
  return Buffer.concat([uint(data.length),bytes,uint(crc32(bytes))]);
}
function png(normal) {
  const stride=size*(normal?3:1)+1;
  const pixels=Buffer.alloc(size*stride);
  for (let y=0;y<size;y++) {
    let p=y*stride+1;
    for (let x=0;x<size;x++) {
      if (!normal) {
        pixels[p++]=Math.max(160, Math.min(255,240+wool[(y>>3)*256+(x>>3)]+field[at(x,y)]*6));
        continue;
      }
      const u=field[at(x-1,y)]-field[at(x+1,y)], v=field[at(x,y-1)]-field[at(x,y+1)];
      const s=127.5/Math.sqrt(u*u+v*v+64);
      for (const d of [u,v,8]) pixels[p++]=Math.round(127.5+d*s);
    }
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',Buffer.concat([uint(size),uint(size),Buffer.from([8,normal?2:0,0,0,0])])),
    chunk('IDAT',deflateSync(pixels,{level:9})),chunk('IEND',Buffer.alloc(0))]);
}
// 保持 meshopt 数据逐字节不变，仅重排 BIN 前部两张内嵌 PNG 及后续偏移。
const original=readFileSync(src);
const header=20+original.readUInt32LE(12);
const json=JSON.parse(original.toString('utf8',20,header));
const bin=original.subarray(header+8);
const plush=json.materials.find(m=>m.name==='Plush');
const payload=[];
let offset=0;
function append(bytes) {
  const pad=Buffer.alloc((4-bytes.length%4)%4);
  payload.push(bytes,pad);
  offset+=bytes.length+pad.length;
}
const views=[plush.pbrMetallicRoughness.baseColorTexture,plush.normalTexture]
  .map(t=>json.bufferViews[json.images[json.textures[t.index].source].bufferView]);
assert.equal(Math.min(...views.map(v=>v.byteOffset)),0);
const end=Math.ceil(Math.max(...views.map(v=>v.byteOffset+v.byteLength))/4)*4;
for (const [i,view] of views.entries()) {
  const bytes=png(i===1);
  writeFileSync(out+(i?'/normal.png':'/plush.png'),bytes);
  view.byteOffset=offset;
  view.byteLength=bytes.length;
  append(bytes);
}
const delta=offset-end;
for (const view of json.bufferViews) {
  if (views.includes(view)) continue;
  const stream=view.extensions?.EXT_meshopt_compression || view;
  if (stream.buffer===0) {
    assert.ok(stream.byteOffset>=end);
    stream.byteOffset+=delta;
  }
}
append(bin.subarray(end));
json.buffers[0].byteLength=offset;
const text=Buffer.from(JSON.stringify(json));
const padded=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
const file=out+'/tuantuan-2k.glb';
writeFileSync(file,Buffer.concat([Buffer.from(new Uint32Array([0x46546c67,2,28+padded.length+offset,padded.length,0x4e4f534a]).buffer),
  padded,Buffer.from(new Uint32Array([offset,0x004e4942]).buffer),...payload]));
const {errors,stats}=checkGlb(file);
console.log(stats);
assert.deepEqual(errors,[]);
await io.read(file);
