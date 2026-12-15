// Run from the project root with the prototype-only tools installed beside this file.
import * as T from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const bones = [], parts = new Map();
function joint(parent,name,x,y,z) {
  const b = new T.Bone();
  b.name = name;
  b.position.set(x,y,z);
  parent?.add(b);
  bones.push(b);
  return b;
}
const root = joint(null,'Pelvis',0,1.22,0);
const face = joint(root,'Head',0,.46,0);
const gold = 0xffbd39, fur = 0xdd812e, cream = 0xffedcb, red = 0xd32336, dark = 0x361a22;
function part(bone,color,x,y,z,w,h,d,angle=0,geo=new T.SphereGeometry(1,20,14)) {
  root.updateMatrixWorld(true);
  geo.scale(w,h,d).rotateZ(angle).translate(x,y,z).applyMatrix4(bone.matrixWorld);
  const count = geo.attributes.position.count;
  const indices = new Uint16Array(count*4), weights = new Float32Array(count*4);
  for(let j=0;j<count;j++){ indices[4*j]=bones.indexOf(bone); weights[4*j]=1; }
  geo.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
  geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4));
  if(!parts.has(color)) parts.set(color,[]);
  parts.get(color).push(geo.index ? geo : mergeVertices(geo));
}
part(root,fur,0,-.23,0,.94,.89,.77);
part(root,cream,0,-.23,.39,.77,.78,.47);
part(root,cream,0,-.55,-.76,.24,.24,.26);
part(root,0x23519b,0,-.49,0,.96,.26,.89);
part(root,gold,0,-.49,.88,.275,.27,.07);
part(root,0x204381,0,-.49,.94,.21,.21,.03);
const star = new T.Shape();
for(let i=0;i<10;i++){
  const a=i*Math.PI/5, r=i%2?.095:.19;
  star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
}
part(root,gold,0,-.49,.97,1,1,1,0,new T.ExtrudeGeometry(star,{depth:.025,bevelSize:.005,bevelThickness:.005,bevelSegments:1}));
part(face,fur,0,.15,0,1.08,.94,.87);
part(face,cream,0,-.14,.25,1.06,.62,.74);
for(const s of [-1,1]){
  const side=s===1?'L':'R';
  part(face,fur,.75*s,.85,-.09,.4,.42,.22);
  part(face,0xff988b,.75*s,.85,.03,.292,.304,.15);
  part(face,cream,.68*s,-.15,.47,.47,.43,.43);
  part(face,0xffb196,.77*s,-.12,.89,.18,.09,.03);
  for(const k of [-1,1]) part(face,0xa76137,s*.88,-.21+.085*k,.88,.21,.012,.014,k*s*.16);
  part(face,dark,.41*s,.19,.85,.124,.16,.08);
  part(face,0xffffff,.41*s-.035,.245,.925,.042,.05,.015);
  part(face,dark,.405*s,.43,.78,.18,.053,.04,s*.32);
  part(face,0xffffff,.052*s,-.24,1,.052,.106,.04);
  part(face,cream,.14*s,-.105,.98,.195,.139,.096);
  const shoulder=joint(root,'Shoulder'+side,.79*s,-.08,.23);
  const elbow=joint(shoulder,'Elbow'+side,.185*s,-.21,.22);
  const wrist=joint(elbow,'Wrist'+side,-.045*s,.18,.28);
  part(shoulder,fur,.08*s,-.09,.1,.26,.29,.25);
  part(elbow,fur,0,.06,.12,.19,.23,.24);
  part(wrist,gold,0,-.1,-.135,.282,.248,.2);
  part(wrist,red,0,.045,.035,.332,.337,.325);
  part(wrist,0xb51936,-.19*s,-.05,.107,.19,.163,.205);
  const leg=joint(root,'Foot'+side,.53*s,-.88,.08);
  part(leg,fur,0,-.04,0,.33,.3,.36);
  part(leg,0xffad78,0,-.17,.16,.34,.17,.43);
}
part(face,dark,0,-.18,.97,.18,.145,.05);
part(face,0xb9584c,0,.01,1.073,.127,.086,.064);
part(face,0xffc2a1,-.04,.04,1.13,.036,.013,.009);
const objects=[], materials=[];
for(const [color,geos] of parts) {
  objects.push(mergeGeometries(geos));
  materials.push(new T.MeshStandardMaterial({color,metalness:color===gold?.55:0,
    roughness:[gold,dark,red].includes(color)?.26:.84}));
}
const mesh = new T.SkinnedMesh(mergeGeometries(objects,true),materials);
mesh.name='Tuantuan';
mesh.add(root);
mesh.bind(new T.Skeleton(bones));
const clips=[];
function clip(name,times,keys) {
  const tracks=Object.entries(keys).map(([key,values])=>{
    const [id,axis]=key.split('.');
    const bone=bones.find(b=>b.name===id);
    if(axis==='p')return new T.VectorKeyframeTrack(id+'.position',times,values.flatMap(v=>bone.position.clone().add(new T.Vector3(...v)).toArray()));
    return new T.QuaternionKeyframeTrack(id+'.quaternion',times,values.flatMap(v=>
      new T.Quaternion().setFromEuler(new T.Euler(...v)).toArray()));
  });
  clips.push(new T.AnimationClip(name,-1,tracks));
}
const up=ys=>ys.map(y=>[0,y,0]), tilt=zs=>zs.map(z=>[0,0,z]), pitch=xs=>xs.map(x=>[x,0,0]);
clip('Idle',[0,.8,1.6],{'Head.p':up([0,.065,0]),Head:tilt([-.04,.04,-.04]),ElbowL:pitch([0,-.23,0]),ElbowR:pitch([-.23,0,-.23])});
clip('Run',[0,.14,.28,.42,.56],{'Pelvis.p':up([0,.1,0,.1,0]),FootL:pitch([.85,0,-.85,0,.85]),FootR:pitch([-.85,0,.85,0,-.85]),ShoulderL:pitch([.48,0,-.48,0,.48]),ShoulderR:pitch([-.48,0,.48,0,-.48])});
clip('Attack',[0,.24,.38,.49,.8],{Pelvis:[[0,0,0],[0,.4,0],[0,-.48,0],[0,-.42,0],[0,0,0]],'ElbowL.p':[[0,0,0],[0,0,-.21],[0,.24,.66],[0,.22,.5],[0,0,0]],WristL:pitch([0,.3,-.4,-.3,0]),Head:tilt([0,.12,-.1,-.08,0])});
clip('Hit',[0,.11,.3,.62],{Pelvis:pitch([0,-.46,-.22,0]),Head:tilt([0,.3,.2,0]),ShoulderR:tilt([0,-1,-.7,0])});
clip('Victory',[0,.22,.5,.8,1.24],{'Pelvis.p':up([0,-.075,.39,0,0]),ShoulderL:tilt([0,-.18,1.6,1.36,0]),ShoulderR:tilt([0,.18,-1.6,-1.36,0]),Head:tilt([0,.08,-.17,.14,0])});
clip('Awaken',[0,.4,.73,1.08,1.5],{Pelvis:[0,1.5,3.1,4.8,Math.PI*2].map(y=>[0,y,0]),'Pelvis.p':up([0,.07,.31,.2,0]),Head:pitch([0,.2,0,-.2,0])});
const times=[0,.45,.62,.79,.96,1.13,1.3,1.45,1.66];
clip('Ultimate',times,{Pelvis:pitch([0,-.28,1.25,2.51,3.77,5.03,6.283,6.41,6.283]),
  'Pelvis.p':[[0,0,0],[0,-.05,-.27],[0,.31,0],[0,.49,.43],[0,.47,.9],[0,.36,1.42],[0,.06,1.98],[0,.18,1.14],[0,0,0]],
  Head:pitch([0,.12,.45,.45,.45,.45,0,-.18,0])});
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
  async readAsDataURL(blob){this.result='data:application/octet-stream;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onloadend();}
};
const gltf = await new GLTFExporter().parseAsync(mesh,{animations:clips});
const data = Buffer.from(gltf.buffers[0].uri.split(',')[1],'base64');
const grain = Buffer.from(Array.from({length:128*128},(_,i)=>233+Math.floor(22*Math.abs(Math.sin(i*1.834)*Math.cos(i*.05)))));
const png = await sharp(grain,{raw:{width:128,height:128,channels:1}}).png().toBuffer();
gltf.images=[{mimeType:'image/png',bufferView:gltf.bufferViews.length}];
gltf.textures=[{source:0}];
gltf.bufferViews.push({buffer:0,byteOffset:data.length,byteLength:png.length});
gltf.materials.forEach(m=>{ if(m.pbrMetallicRoughness.roughnessFactor>.5)m.pbrMetallicRoughness.baseColorTexture={index:0}; });
gltf.buffers=[{byteLength:data.length+png.length}];
function ints(...values){return Buffer.from(new Uint32Array(values).buffer);}
function chunk(type,b,pad){
  const block=Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,pad)]);
  return Buffer.concat([ints(block.length,type),block]);
}
const json=chunk(0x4e4f534a,Buffer.from(JSON.stringify(gltf)),32);
const bin=chunk(0x004e4942,Buffer.concat([data,png]),0);
writeFileSync('docs/prototypes/tuantuan.glb',Buffer.concat([ints(0x46546c67,2,12+json.length+bin.length),json,bin]));
console.log(gltf.skins.length, gltf.animations.map(a=>a.name));
