import { silhouette, earCup, taper } from './sculpt.mjs';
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
const gold=0xffbe4b, fur=0xe68940, cream=0xffedcf, red=0xbc1020, dark=0x301622;
const navy=0x253c87, ruby=0xff2146, cocoa=0x602d20;
const hide=0xfefefe;
const plush=new Set([hide,navy,red,0x991734,fur,cream,0xffa18b,0xc86932]);
const hidden=[];
const expressions=[];
function costume(parent,name,...offset){
  const bone=joint(parent,name,...offset);
  hidden.push(bone);
  return bone;
}
// Model in local joint space. Bake shading and weights before merging by material.
function part(bone,color,x,y,z,w,h,d,angle=0,geo) {
  const size=Math.max(w,h,d);
  const steps=size>.65?30:size>.23?22:size>.13?16:10;
  geo ??= new T.SphereGeometry(1,steps,steps*.66|0);
  root.updateMatrixWorld(true);
  const pos=geo.attributes.position;
  if(plush.has(color)){
    const uv=geo.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(size>.65?5:2),uv.getY(i)*(size>.65?2:1));
  }
  const tint=[];
  for(let j=0;j<pos.count;j++){
    const shade=.71+.29*geo.attributes.normal.getY(j);
    tint.push(shade,shade,shade);
  }
  if(!geo.attributes.color)geo.setAttribute('color',new T.Float32BufferAttribute(tint,3));
  geo.scale(w,h,d).rotateZ(angle).translate(x,y,z).applyMatrix4(bone.matrixWorld);
  const indices=new Uint8Array(pos.count*4), weights=new Uint8Array(pos.count*4);
  for(let j=0;j<pos.count;j++){indices[4*j]=bones.indexOf(bone);weights[4*j]=255;}
  geo.normalizeNormals();
  const normal=geo.attributes.normal;
  for(let j=0;j<normal.count;j++){
    if(new T.Vector3().fromBufferAttribute(normal,j).lengthSq()<1e-8)normal.setXYZ(j,0,1,0);
  }
  if(color===hide && bone===face){
    for(let j=0;j<pos.count;j++){
      const influence=Math.round(255*T.MathUtils.smoothstep(pos.getY(j),.991,1.39));
      indices[4*j]=influence?bones.indexOf(face):0;
      weights[4*j]=influence;
      weights[4*j+1]=255-influence;
    }
  }
  // Smooth the arm around the elbow while keeping the gloves rigid.
  if(bone.name.startsWith('Elbow')){
    for(let j=0;j<pos.count;j++){
      const bend=Math.round(107*T.MathUtils.smoothstep(.61-pos.getZ(j),0,.36));
      if(!bend)continue;
      indices[4*j+1]=bones.indexOf(bone.parent);
      weights[j*4]=255-bend;
      weights[j*4+1]=bend;
    }
  }
  geo.setAttribute('skinIndex',new T.BufferAttribute(indices,4));
  geo.setAttribute('skinWeight',new T.BufferAttribute(weights,4,true));
  if(!parts.has(color))parts.set(color,[]);
  parts.get(color).push(geo.index?geo:mergeVertices(geo));
}
function tube(bone,color,r,points){
  const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
  part(bone,color,0,0,0,1,1,1,0,new T.TubeGeometry(curve,Math.max(8,points.length*2),r,6,false));
}
function hoop(bone,color,x,y,z,w,h,r,horizontal=false) {
  const geo=new T.TorusGeometry(1,r,8,40);
  geo.scale(w,h,w);
  if(horizontal)geo.rotateX(Math.PI/2);
  part(bone,color,x,y,z,1,1,1,0,geo);
}
function badge(bone,x,y,z,size){
  const star=new T.Shape();
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5, r=i%2?.49:1;
    star[i?'lineTo':'moveTo'](r*Math.sin(a),r*Math.cos(a));
  }
  part(bone,gold,x,y,z,size,size,size,0,new T.ExtrudeGeometry(star,{
    depth:.075,bevelSize:.065,bevelThickness:.08,bevelSegments:2
  }));
}
function jewel(bone,x,y,z,size){
  const edge=[[0,1.32],[.66,.55],[.92,0],[.61,-.69],[0,-1.32],[-.61,-.69],[-.92,0],[-.66,.55],[0,1.32]];
  tube(bone,gold,size*.16,edge.map(([u,v])=>[x+u*size,y+v*size,z+.111]));
  for(const [c,k,d] of [[gold,1,0],[0x9c381e,.78,.04],[ruby,.68,.07]]){
    part(bone,c,x,y,z+d,size*k,size*k*1.26,.11,0,new T.OctahedronGeometry(1,c===ruby?1:0));
  }
  part(bone,0xffffff,x-.18*size,y+.37*size,z+.154,.025,.044,.01,-.6);
}
function sweep(bone,color,points,radii){
  part(bone,color,0,0,0,1,1,1,0,taper(points,radii));
}
part(face,hide,0,0,0,1,1,1,0,silhouette());
part(root,cream,0,-.39,-.87,.213,.227,.212);
for(const [x,y,length] of [[-.19,1.013,.147],[-.09,1.045,.173],[.038,1.036,.117]]){
  sweep(face,fur,[[x,y,.19],[x+.046,y+.061,.18],[x+.117,y+length*.88,.121],[x+.228,y+length,.075]],[.064,.095,.045,.001]);
}
const sash=new T.SphereGeometry(1,48,12,0,Math.PI*2,.07,Math.PI-.14);
const belt=sash.attributes.position;
for(let i=0;i<belt.count;i++){
  const y=belt.getY(i);
  const a=2*Math.PI*sash.attributes.uv.getX(i);
  const r=1-.036*y-.12*Math.abs(y)**6;
  belt.setXYZ(i,-Math.cos(a)*r,y,Math.sin(a)*r);
}
sash.computeVertexNormals();
part(root,navy,0,-.48,0,1.028,.217,.943,0,sash);
for(const y of [-.646,-.314])hoop(root,0x172459,0,y,0,.988-(y+.48)*.16,.926-(y+.48)*.16,.016,true);
part(root,navy,0,-.48,.915,.365,.338,.098);
hoop(root,gold,0,-.48,.994,.304,.296,.066);
badge(root,0,-.48,1.025,.226);
// Jewel and cloak are local to their own joints so the head can turn independently.
const crown=costume(face,'Diadem',0,.67,.55);
const cuirass=costume(root,'Armor',0,-.3,.28);
const cape=joint(cuirass,'Cape',0,.57,-.84);
hoop(crown,gold,0,-.018,-.55,.904,.8,.041,true);
hoop(crown,gold,0,.027,-.55,.884,.79,.022,true);
jewel(crown,0,.149,.265,.212);
part(cuirass,red,0,-.036,0,1.013,.634,.788);
const armorBand=new T.CylinderGeometry(1.032,1.024,.494,48,1,true);
part(cuirass,0x991734,0,-.16,-.24,1,1,.939,0,armorBand);
hoop(cuirass,gold,0,-.392,-.24,1.028,.947,.027,true);
hoop(cuirass,gold,0,-.32,-.208,1.026,.943,.031,true);
part(cuirass,red,0,-.21,.616,.49,.291,.209);
hoop(cuirass,gold,0,.29,-.13,.992,.888,.05,true);
jewel(cuirass,0,.006,.848,.314);
// Fluted cape with a gold hem and a shorter front opening.
function drape(u,v){
  const a=(u-.5)*3.6;
  const r=.84+.45*v+.082*Math.cos(10*a)*v;
  return [r*Math.sin(a),-1.29*v+.069*Math.cos(a*6)*v+.19*v*(a/1.8)**4,.56-r*Math.cos(a)-.24*v];
}
// Raise the front of the cape to clear the feet and give the hem weight.
const cloth=new T.PlaneGeometry(1,1,48,12);
for(let i=0;i<cloth.attributes.position.count;i++)cloth.attributes.position.setXYZ(i,...drape(i%49/48,Math.floor(i/49)/12));
cloth.computeVertexNormals();
part(cape,0x991734,0,0,0,1,1,1,0,cloth);
for(const [v,r] of [[1,.048],[.884,.013]])tube(cape,gold,r,Array.from({length:49},(_,j)=>drape(j/48,v)));
for(let i=0;i<13;i++){
  const u=(i+.5)/13;
  const [x,y,z]=drape(u,.78);
  part(cape,gold,x,y,z,.052,.089,.052,0,new T.OctahedronGeometry(1));
}
for(const s of [-1,1]){
  const side=s===1?'L':'R';
  tube(cape,gold,.036,[0,.5,1].map(v=>drape(s>0?1:0,v)));
  for(let i=0;i<4;i++){
    const a=.42+i*.23;
    for(const k of [-1,1]){
      const t=a*1.67;
      const r=.29+k*.024;
      part(root,gold,s*r*Math.sin(t),-.48-r*Math.cos(t),1.019,.03,.067,.028,s*(t-1.57+k*.54));
    }
    for(const k of [-1,1]){
      const x=.39+i*.094;
      part(root,gold,s*x,-.48+.018*i+k*.035,.956*Math.sqrt(1-x*x),.076,.03,.028,s*(.19+.47*k));
    }
    part(crown,gold,s*(.21+i*.125),.078+.024*i,.239-.063*i,.114,.051,.042,s*.71);
    part(crown,gold,s*(.236+i*.125),.047+.013*i,.238-.063*i,.095,.035,.032,-s*.25);
  }
  const ear=joint(face,'Ear'+side,.728*s,.833,-.072);
  part(ear,hide,0,0,0,1,1,1,0,earCup(s));
  const eye=joint(face,'Eye'+side,s*.44,.283,.788);
  part(eye,0xffefd3,0,0,0,.221,.227,.125);
  part(eye,0x502315,-.018*s,.003,.087,.185,.21,.123);
  part(eye,0x9e5120,-.02*s,-.061,.137,.159,.137,.08);
  part(eye,0x1d0c12,-.03*s,.026,.133,.152,.167,.109);
  part(eye,0xffffff,-.087,.091,.228,.047,.051,.021);
  part(eye,0xffefd2,.042,-.036,.223,.021,.021,.017);
  const happy=joint(face,'Happy'+side,.44*s,.283,.911);
  expressions.push(happy);
  sweep(happy,0x431919,[[-s*.184,-.012,.034],[-s*.107,.054,.032],[0,.088,.009],[s*.09,.067,-.043],[s*.182,-.031,-.098]],[.007,.027,.029,.027,.004]);
  const brow=joint(face,'Brow'+side,.446*s,.509,.783);
  sweep(brow,0x542311,[[-.186*s,-.039,.093],[-.124*s,-.021,.088],[.034*s,.032,.014],[.136*s,.039,-.067],[.223*s,.015,-.132]],[.004,.045,.051,.036,.002]);
  for(const k of [-1,0,1]){
    sweep(face,0x81422a,[[s*.673,-.09+k*.043,.866],[s*.94,-.078+k*.083,.846],[s*(1.194-.052*k*k),-.146+k*.156,.732]],[.012,.009,.001]);
    part(face,0x995034,s*(.615+.06*k),-.112+k*.043,.963-.042*k,.015,.015,.014);
  }
  part(face,cream,s*.133,-.038,1.078,.176,.129,.095);
  sweep(face,cocoa,[[0,-.096,1.167],[.102*s,-.154,1.135],[.207*s,-.126,1.144],[.264*s,-.081,1.124]],[.012,.017,.014,.002]);
  part(face,0xfff7ed,s*.062,-.196,1.114,.062,.085,.052);
  const shoulder=joint(root,'Shoulder'+side,.796*s,-.109,.092);
  const elbow=joint(shoulder,'Elbow'+side,.177*s,-.145,.333);
  const wrist=joint(elbow,'Wrist'+side,-.007*s,.033,.312);
  part(shoulder,fur,.093*s,-.08,.16,.28,.271,.334);
  part(elbow,cream,0,.06,.157,.245,.245,.27);
  const pauldron=costume(shoulder,'Mantle'+side,s*.192,.107,.182);
  tube(crown,gold,.024,[[s*.17,.013,.251],[s*.44,.039,.147],[s*.68,.132,.012]]);
  tube(cuirass,gold,.03,[[s*.13,-.295,.921],[s*.427,-.178,.752],[s*.736,-.035,.475]]);
  badge(cuirass,s*.464,.018,.723,.078);
  for(let k=0;k<3;k++){
    const x=.348+k*.096;
    part(cuirass,gold,x*s,-.23+.056*k,.737-.06*k,.082,.031,.032,s*.81);
  }
  tube(cuirass,gold,.021,[[s*.15,.264,.785],[s*.35,.189,.734],[s*.535,.175,.641],[s*.593,.244,.623]]);
  jewel(pauldron,s*.259,.092,.231,.075);
  tube(pauldron,gold,.027,[[s*.077,.278,.138],[s*.246,.194,.25],[s*.391,-.028,.123]]);
  part(pauldron,gold,s*.38,.064,.13,.058,.063,.064);
  part(pauldron,red,0,0,0,.402,.304,.41);
  hoop(pauldron,gold,0,-.038,0,.398,.425,.088,true);
  part(pauldron,gold,0,.07,.406,.097,.093,.035);
  const mitt=new T.SphereGeometry(1,32,24);
  const mp=mitt.attributes.position;
  for(let i=0;i<mp.count;i++){
    const y=mp.getY(i), z=mp.getZ(i);
    mp.setY(i,y*(1+.1*z)+.05*z);
    mp.setX(i,mp.getX(i)*(1+.105*z)-s*.052*y);
  }
  mitt.computeVertexNormals();
  part(wrist,red,0,0,.046,.374,.377,.38,0,mitt);
  part(wrist,0xb51936,-.234*s,-.121,.123,.166,.182,.208);
  hoop(wrist,cream,0,0,-.146,.308,.308,.115);
  hoop(wrist,gold,0,0,-.195,.287,.287,.06);
  tube(wrist,0xb51936,.009,[[s*.21,.275,.177],[s*.313,.01,.226],[s*.207,-.265,.187]]);
  hoop(wrist,0xa30c23,0,0,-.003,.382,.397,.013);
  badge(wrist,0,.012,.429,.102);
  const leg=joint(root,'Foot'+side,.526*s,-.867,.078);
  part(leg,fur,0,-.031,0,.335,.306,.348);
  part(leg,0xffa18b,0,-.194,.16,.337,.151,.42);
  for(let j=-1;j<=1;j++)part(leg,0xffa18b,j*.156,-.218,.427-.043*j*j,.14,.112,.151);
}
const smile=joint(face,'Smile',0,-.132,1.054);
part(smile,0x49161e,0,-.043,0,.167,.104,.062);
part(smile,0xe8666a,0,-.085,.044,.104,.048,.024);
const nose=new T.SphereGeometry(1,28,16);
for(let i=0;i<nose.attributes.position.count;i++){
  const pos=nose.attributes.position;
  pos.setX(i,pos.getX(i)*(.95+.4*pos.getY(i)));
}
nose.computeVertexNormals();
part(face,0xd45951,0,.014,1.182,.131,.097,.079,0,nose);
part(face,0xffc7aa,-.042,.055,1.249,.034,.015,.009);
const objects=[], materials=[];
for(const [color,geos] of parts) {
  objects.push(mergeGeometries(geos));
  materials.push(new T.MeshStandardMaterial({
    name:plush.has(color)?'Plush-'+color.toString(16):color.toString(16),
    color,vertexColors:true,metalness:color===gold?.63:color===ruby?.26:0,
    side:color===0x991734?T.DoubleSide:T.FrontSide,
    roughness:color===red?.43:[gold,dark,ruby,0x1d0c12].includes(color)?.22:.82
  }));
}
const geometry=mergeGeometries(objects,true);
geometry.computeTangents();
const {normal,tangent,color}=geometry.attributes;
const rgba=new Uint8Array(color.count*4);
for(let i=0;i<color.count;i++){
  const t=new T.Vector3().fromBufferAttribute(tangent,i);
  if(t.lengthSq()<.99){
    const n=new T.Vector3().fromBufferAttribute(normal,i);
    t.set(0,Math.abs(n.y)<.9?1:0,Math.abs(n.y)<.9?0:1).cross(n).normalize();
    tangent.setXYZW(i,t.x,t.y,t.z,1);
  }
  rgba.set([color.getX(i),color.getY(i),color.getZ(i),1].map(v=>Math.round(255*v)),i*4);
}
geometry.setAttribute('color',new T.BufferAttribute(rgba,4,true));
const mesh = new T.SkinnedMesh(geometry,materials);
mesh.name='Tuantuan';
mesh.add(root);
mesh.bind(new T.Skeleton(bones));
for(const b of [...hidden,...expressions])b.scale.setScalar(.001);
const clips=[];
function clip(name,times,keys) {
  const tracks=Object.entries(keys).map(([key,values])=>{
    const [id,axis]=key.split('.');
    const bone=bones.find(b=>b.name===id);
    if(axis==='s')return new T.VectorKeyframeTrack(id+'.scale',times,values.flat());
    if(axis==='p')return new T.VectorKeyframeTrack(id+'.position',times,values.flatMap(v=>bone.position.clone().add(new T.Vector3(...v)).toArray()));
    return new T.QuaternionKeyframeTrack(id+'.quaternion',times,values.flatMap(v=>
      new T.Quaternion().setFromEuler(new T.Euler(...v)).toArray()));
  });
  clips.push(new T.AnimationClip(name,-1,tracks));
}
const up=ys=>ys.map(y=>[0,y,0]), tilt=zs=>zs.map(z=>[0,0,z]), pitch=xs=>xs.map(x=>[x,0,0]);
const uniform=ns=>ns.map(n=>[n,n,n]);
const eyelids=ns=>ns.map(n=>[1,n,1]);
const bounce=[0,.029,.028,.026,0,-.021,0];
const blink=eyelids([1,1,.06,1,1,1,1]);
clip('Idle',[0,.7,.79,.89,1.25,1.86,2.4],{
  'Head.p':up(bounce),Head:tilt([0,.045,.048,.045,.02,-.035,0]),
  'EyeL.s':blink,'EyeR.s':blink,
  EarL:tilt([0,.04,-.18,.09,.03,0,0]),EarR:tilt([0,-.04,.06,-.17,.07,0,0]),
  ElbowL:pitch([0,-.18,-.19,-.18,0,.12,0]),ElbowR:pitch([0,.14,.15,.14,0,-.21,0])
});
const leftStride=[.08,.44,.1,-.26,.08],rightStride=[.1,-.26,.08,.44,.1];
clip('Run',[0,.14,.28,.42,.56],{
  Cape:pitch([.19,.38,.19,.38,.19]),
  'Pelvis.p':up([0,.086,0,.086,0]),Pelvis:pitch([.11,.14,.11,.14,.11]),
  'FootL.p':[[0,.1,.22],[0,.012,-.19],[0,.21,-.3],[0,.25,.08],[0,.1,.22]],
  'FootR.p':[[0,.21,-.3],[0,.25,.08],[0,.1,.22],[0,.012,-.19],[0,.21,-.3]],
  FootL:pitch(leftStride),FootR:pitch(rightStride),
  ShoulderL:pitch(rightStride),ShoulderR:pitch(leftStride),Head:tilt([.045,0,-.045,0,.045])
});
// Lead with the shoulder and keep the other glove tucked near the cheek.
clip('Attack',[0,.18,.29,.39,.47,.63,.87],{
  Cape:pitch([0,.15,.28,.43,.45,.19,0]),
  Pelvis:[0,.32,.17,-.21,-.18,-.07,0].map(y=>[0,y,0]),
  'Pelvis.p':[[0,0,0],[0,-.057,-.1],[0,-.04,0],[0,.094,.93],[0,.075,.82],[0,.035,.37],[0,0,0]],
  'ShoulderL.p':[[0,0,0],[0,0,-.14],[0,.09,0],[.12,.17,.32],[.09,.12,.29],[0,.03,.08],[0,0,0]],
  ShoulderL:[[0,0,0],[.48,.02,0],[.15,.11,0],[-.94,.56,0],[-.82,.53,0],[-.18,.15,0],[0,0,0]],
  FootR:pitch([0,.24,.12,-.4,-.3,.18,0]),
  FootL:pitch([0,.04,-.22,.26,.32,-.18,0]),
  ElbowL:pitch([0,-1,-.36,.74,.72,-.1,0]),WristL:pitch([0,.4,.1,-.24,-.21,0,0]),
  ShoulderR:pitch([0,-.11,0,-.27,-.23,.04,0]),
  Head:[0,-.21,-.09,.34,.3,.11,0].map(y=>[0,y,0]),
  BrowL:tilt([0,.08,.12,.16,.12,.06,0]),BrowR:tilt([0,-.08,-.12,-.16,-.12,-.06,0])
});
clip('Hit',[0,.115,.255,.41,.66],{
  Pelvis:pitch([0,-.33,-.22,.035,0]),Head:tilt([0,.28,.18,-.06,0]),
  ShoulderR:tilt([0,-1,-.72,.16,0]),
  'EyeL.s':eyelids([1,.09,.07,.69,1]),'EyeR.s':eyelids([1,.09,.07,.87,1])
});
clip('Victory',[0,.2,.36,.5,.66,.82,1,1.44],{
  'Pelvis.p':up([0,-.07,.24,.375,.24,-.04,.03,0]),
  ShoulderL:[[0,0,0],[.1,0,-.17],[-.36,.51,.55],[-.55,1.15,.78],[-.5,.95,.8],[-.36,.8,.8],[-.22,.71,.72],[0,0,0]],
  ShoulderR:[[0,0,0],[.1,0,.17],[-.36,-.51,-.55],[-.55,-1.15,-.78],[-.5,-.95,-.8],[-.36,-.8,-.8],[-.22,-.71,-.72],[0,0,0]],
  'EyeL.s':uniform([1,1,.001,.001,.001,.001,1,1]),
  'EyeR.s':uniform([1,1,.001,.001,.001,.001,1,1]),
  'HappyL.s':uniform([.001,.001,1,1,1,1,.001,.001]),
  'HappyR.s':uniform([.001,.001,1,1,1,1,.001,.001]),
  'Smile.s':[0,0,.81,1,1,.77,.36,0].map(t=>[1+t*.26,1+t*1.05,1]),
  EarR:tilt([0,.19,0,-.27,-.14,.19,.13,0]),
  EarL:tilt([0,-.19,0,.27,.14,-.19,-.13,0]),
  BrowL:tilt([0,0,-.55,-.68,-.55,-.45,-.31,0]),
  BrowR:tilt([0,0,.55,.68,.55,.45,.31,0]),
  Head:tilt([0,.07,0,-.19,-.07,.13,.07,0])
});
const armorMotion={};
for(const b of hidden)armorMotion[b.name+'.s']=uniform([.001,.001,.001,.35,1.04,1,1]);
clip('Awaken',[0,.25,.55,.78,1.05,1.33,1.68],{
  ...armorMotion,
  Pelvis:[0,.15,1.8,3.32,5.2,6.4,Math.PI*2].map(y=>[0,y,0]),
  'Pelvis.p':up([0,-.044,.14,.23,.174,.048,0]),
  Head:pitch([0,.19,.15,.05,-.12,-.06,0]),Cape:pitch([0,0,.44,.65,.43,.16,0])
});
const times=[0,.45,.62,.79,.96,1.13,1.3,1.45,1.66];
const tuck=[0,.15,.64,.79,.83,.66,.09,0,0];
clip('Ultimate',times,{
  Pelvis:pitch([0,-.28,1.25,2.51,3.77,5.03,6.283,6.41,6.283]),
  'Pelvis.p':[[0,0,0],[0,-.05,-.27],[0,.31,0],[0,.49,.43],[0,.47,.9],[0,.36,1.42],[0,.06,1.98],[0,.18,1.14],[0,0,0]],
  'Head.p':up(tuck.map(v=>-.25*v)),Head:pitch(tuck.map(v=>.46*v)),
  'FootL.p':tuck.map(v=>[0,.31*v,.29*v]),'FootR.p':tuck.map(v=>[0,.31*v,.29*v]),
  ShoulderL:tuck.map(v=>[0,-v,0]),ShoulderR:tuck.map(v=>[0,v,0])
});
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend();}
  async readAsDataURL(blob){this.result='data:application/octet-stream;base64,'+Buffer.from(await blob.arrayBuffer()).toString('base64');this.onloadend();}
};
const gltf = await new GLTFExporter().parseAsync(mesh,{animations:clips});
for(const prim of gltf.meshes[0].primitives){
  if(!gltf.materials[prim.material].name.startsWith('Plush-')){
    prim.attributes={...prim.attributes};
    delete prim.attributes.TANGENT;
    delete prim.attributes.TEXCOORD_0;
  }
}
const data = Buffer.from(gltf.buffers[0].uri.split(',')[1],'base64');
// Seamless brushed-felt height field. Use a fixed seed to make offline rebuilds reproducible.
const n=256;
let seed=721;
const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
const heights=Float32Array.from({length:n*n},()=>random()-.5);
const index=(x,y)=>((y+n)%n)*n+(x+n)%n;
for(let j=0;j<n*n/3;j++){
  const x=random()*n,y=random()*n,angle=random()*Math.PI;
  const value=random()-.5;
  for(let t=0;t<6;t++)heights[index(Math.floor(x+t*Math.cos(angle)),Math.floor(y+t*Math.sin(angle)))] += value;
}
const albedo=Buffer.alloc(n*n),normals=Buffer.alloc(n*n*3);
for(let i=0;i<n*n;i++){
  const x=i%n,y=Math.floor(i/n);
  albedo[i]=T.MathUtils.clamp(243+heights[i]*29,144,255);
  const normal=new T.Vector3(heights[index(x-1,y)]-heights[index(x+1,y)],
    heights[index(x,y-1)]-heights[index(x,y+1)],1.75).normalize();
  normal.toArray().forEach((v,k)=>normals[i*3+k]=Math.round(127.5*(v+1)));
}
let binary=data;
gltf.images=[];
gltf.textures=[];
for(const [raw,channels] of [[albedo,1],[normals,3]]){
  const png=await sharp(raw,{raw:{width:n,height:n,channels}}).png().toBuffer();
  gltf.textures.push({source:gltf.images.length});
  gltf.images.push({mimeType:'image/png',bufferView:gltf.bufferViews.length});
  gltf.bufferViews.push({buffer:0,byteOffset:binary.length,byteLength:png.length});
  binary=Buffer.concat([binary,png,Buffer.alloc((4-png.length%4)%4)]);
}
for(const material of gltf.materials){
  if(material.name.startsWith('Plush-')){
    material.pbrMetallicRoughness.baseColorTexture={index:0};
    material.normalTexture={index:1,scale:material.name==='Plush-fefefe'?.46:.25};
  }
}
gltf.buffers=[{byteLength:binary.length}];
function ints(...values){return Buffer.from(new Uint32Array(values).buffer);}
function chunk(type,b,pad){
  const block=Buffer.concat([b,Buffer.alloc((4-b.length%4)%4,pad)]);
  return Buffer.concat([ints(block.length,type),block]);
}
const json=chunk(0x4e4f534a,Buffer.from(JSON.stringify(gltf)),32);
const bin=chunk(0x004e4942,binary,0);
writeFileSync('production/prototypes/tuantuan/output/tuantuan.glb',Buffer.concat([ints(0x46546c67,2,12+json.length+bin.length),json,bin]));
console.log(gltf.skins.length, gltf.animations.map(a=>a.name));
