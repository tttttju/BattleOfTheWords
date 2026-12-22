// Run with Node from the project root. No browser or dependencies required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const model=readFileSync('production/prototypes/tuantuan/output/tuantuan.glb');
assert.equal(model.toString('ascii',0,4),'glTF');
assert.equal(model.readUInt32LE(4),2);
assert.equal(model.readUInt32LE(8),model.length);
const end=20+model.readUInt32LE(12);
const file=JSON.parse(model.toString('utf8',20,end));
assert.equal(file.buffers.length,1);
assert.equal(file.buffers[0].uri,undefined);
assert.equal(file.buffers[0].byteLength,model.readUInt32LE(end));
assert.ok(file.images.every(image=>image.uri===undefined && file.bufferViews[image.bufferView]));
assert.ok(file.materials.some(m=>m.normalTexture && m.pbrMetallicRoughness.baseColorTexture));
assert.deepEqual(file.animations.map(a=>a.name),['Idle','Run','Attack','Hit','Victory','Awaken','Ultimate']);
function motion(clip,joint,path){
  const anim=file.animations.find(a=>a.name===clip);
  const channel=anim.channels.find(c=>file.nodes[c.target.node].name===joint && c.target.path===path);
  assert.ok(channel,clip+' / '+joint+' / '+path);
  assert.ok(file.skins[0].joints.includes(channel.target.node));
  return anim.samplers[channel.sampler];
}
for(const joint of ['Armor','Diadem','MantleL','MantleR']){
  const scale=file.accessors[motion('Awaken',joint,'scale').output];
  assert.ok(scale.min[0]<.01 && scale.max[0]>=1);
}
motion('Awaken','Cape','rotation');
motion('Idle','EyeR','scale');
motion('Attack','ElbowL','rotation');
motion('Attack','ShoulderL','translation');
for(const joint of ['Smile','HappyL','HappyR']){
  const scale=file.accessors[motion('Victory',joint,'scale').output];
  assert.ok(scale.max[1]-scale.min[1]>.9);
}
for(const clip of ['Run','Attack'])motion(clip,'Cape','rotation');
const roll=motion('Ultimate','Pelvis','translation');
const times=file.accessors[roll.input];
const offset=end+8+file.bufferViews[times.bufferView].byteOffset+(times.byteOffset??0);
const keys=Array.from({length:times.count},(_,i)=>model.readFloatLE(offset+4*i));
assert.ok(keys.some(t=>Math.abs(t-1.3)<1e-5));
assert.ok(Math.abs(keys.at(-1)-1.66)<1e-5);
const html=readFileSync('production/prototypes/tuantuan/output/tuantuan.html','utf8');
assert.ok(html.includes(model.toString('base64')));
console.log('团团样板验证通过',file.skins[0].joints.length,'个关节',file.animations.length,'段动作');
