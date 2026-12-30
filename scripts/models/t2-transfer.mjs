// 同轴 T2 FK 骨架之间转移动作。输入为 Blender 导出的未压缩 GLB，输出只写到 dist-t2。
import { NodeIO } from '@gltf-transform/core';
import { prune } from '@gltf-transform/functions';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const io=new NodeIO();
const test=process.argv[2]==='--test';
const folder=test?'dist-t2-test':'dist-t2';
const input=!test && process.argv[2] || folder+'/source.glb';
const output=folder+'/retarget.glb';
assert.notEqual(resolve(input),resolve(output));
const target=await io.read(input);
const library=await io.read(folder+'/motions.glb');
const source=library.getRoot();
const root=target.getRoot();
const skin=root.listSkins()[0];
assert.ok(skin,'需要带蒙皮的 T2 模型');
const joints=new Map(skin.listJoints().map(n=>[n.getName(),n]));
assert.equal(joints.size,skin.listJoints().length,'关节不能重名');
const matches=new Map();
for (const n of source.listNodes()) {
  if (n.getName()==='T2') continue;
  const joint=joints.get(n.getName());
  assert.ok(joint,'缺少关节 '+n.getName());
  if (n.getName()!=='Pelvis') assert.equal(joint.getParentNode()?.getName(),n.getParentNode()?.getName(),n.getName());
  const dot=n.getRotation().reduce((s,v,k)=>s+v*joint.getRotation()[k],0);
  assert.ok(Math.abs(dot)>0.999999,'局部轴不一致，请先在 Blender 对齐 '+n.getName());
  matches.set(n,joint);
}
const pelvis=n=>Math.abs(n.getTranslation()[1]);
const scale=pelvis(joints.get('Pelvis'))/pelvis(source.listNodes().find(n=>n.getName()==='Pelvis'));
assert.ok(scale>0 && Number.isFinite(scale),'根骨高度无效');
const names=source.listAnimations().map(a=>a.getName());
assert.deepEqual(names.slice().sort(),['Attack','Hit','Idle','Ko','Run','Victory']);
for (const old of root.listAnimations()) {
  if (!names.includes(old.getName())) continue;
  for (const c of old.listChannels()) c.dispose();
  for (const s of old.listSamplers()) s.dispose();
  old.dispose();
}
const buffer=root.listBuffers()[0];
const copy=acc=>target.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buffer);
for (const clip of source.listAnimations()) {
  const animation=target.createAnimation(clip.getName());
  for (const channel of clip.listChannels()) {
    const src=channel.getTargetNode(), dst=matches.get(src);
    const path=channel.getTargetPath(), sampler=channel.getSampler();
    assert.ok(dst && ['translation','rotation','scale'].includes(path));
    assert.notEqual(sampler.getInterpolation(),'CUBICSPLINE');
    const out=copy(sampler.getOutput());
    // 保留目标肢体的静止偏移，仅按根骨高度缩放位移，避免复用动作时四肢跳回原长度。
    if (path==='translation') {
      const arr=out.getArray();
      for(let i=0;i<arr.length;i++) arr[i]=dst.getTranslation()[i%3]+scale*(arr[i]-src.getTranslation()[i%3]);
    } else if (path==='scale') {
      const arr=out.getArray();
      for(let i=0;i<arr.length;i++) arr[i]*=dst.getScale()[i%3]/src.getScale()[i%3];
    }
    assert.ok(out.getArray().every(Number.isFinite));
    const track=target.createAnimationSampler().setInput(copy(sampler.getInput())).setOutput(out)
      .setInterpolation(sampler.getInterpolation());
    animation.addSampler(track).addChannel(target.createAnimationChannel().setSampler(track).setTargetPath(path).setTargetNode(dst));
  }
}
await target.transform(prune({keepLeaves:true}));
await io.write(output,target);
console.log(output,root.listAnimations().map(a=>a.getName()),'比例',scale);
