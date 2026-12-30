import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { NodeIO, type Animation } from '@gltf-transform/core';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { COSTUMES } from '../src/core/progression/festival';
import { isHeadCostume } from '../src/ui/common/festival';
import { mount } from '../production/prototypes/t2/gear';
import { checkGlb } from '../scripts/check/check-models.mjs';

const io = new NodeIO();
const base = 'dist-t2-test/';
function tracks(clip: Animation) {
  return clip.listChannels().map(channel => {
    const sampler = channel.getSampler()!;
    return [channel.getTargetNode()!.getName(),channel.getTargetPath(),sampler.getInterpolation(),
      sampler.getInput()!.getArray(),sampler.getOutput()!.getArray()];
  });
}

describe('团团技术样板', () => {
  it('七套装扮跟随独立骨骼，不受战甲缩放影响，换装释放实例', () => {
    const root = new THREE.Group();
    expect(mount(root,0)).toBeNull();
    for (const name of ['Head','Pelvis']) {
      const bone = new THREE.Bone();
      bone.name = name;
      root.add(bone);
    }
    COSTUMES.forEach((_,i) => {
      const gear = mount(root,i)!;
      const bone = root.getObjectByName(isHeadCostume(i)?'Head':'Pelvis')!;
      expect(gear.slot.parent).toBe(bone);
      const before=gear.slot.getWorldPosition(new THREE.Vector3());
      bone.position.x+=1;
      expect(gear.slot.getWorldPosition(new THREE.Vector3()).x-before.x).toBeCloseTo(1);
      let disposed=0;
      for (const mesh of gear.parts) mesh.geometry.addEventListener('dispose',()=>disposed++);
      gear.dispose();
      expect(gear.slot.children.length).toBeGreaterThan(0);
      expect(disposed).toBe(gear.slot.children.length);
      expect(bone.children).toHaveLength(0);
    });
  });
  it('导出无网格模板、六动作和 2K 候选，同骨架回填后八段关键帧逐一相等', async () => {
    const src = 'src/assets/models/tuantuan.glb';
    const original = readFileSync(src);
    execFileSync('node',['scripts/models/t2-kit.mjs','--test']);
    execFileSync('node',['scripts/models/t2-transfer.mjs','--test']);
    expect(readFileSync(src).toString('base64') === original.toString('base64')).toBe(true);
    const result=checkGlb(base+'tuantuan-2k.glb');
    expect(result.errors).toEqual([]);
    expect(result.stats).toMatchObject({ maxTex:2048 });
    const [rig,lib,target,model]=await Promise.all(['rig','motions','retarget','source'].map(async name=>
      (await io.read(base+name+'.glb')).getRoot()));
    expect(rig.listNodes()).toHaveLength(25);
    expect(rig.listAccessors()).toHaveLength(0);
    expect(lib.listMeshes()).toHaveLength(0);
    expect(lib.listAnimations()).toHaveLength(6);
    expect(target.listAnimations()).toHaveLength(8);
    for (const clip of model.listAnimations()) {
      expect(tracks(target.listAnimations().find(a=>a.getName()===clip.getName())!)).toEqual(tracks(clip));
    }
    const resized=await io.read(base+'source.glb');
    const root=resized.getRoot();
    const foot=root.listNodes().find(n=>n.getName()==='FootL')!;
    const pelvis=root.listNodes().find(n=>n.getName()==='Pelvis')!;
    const originalFoot=foot.getTranslation()[1];
    foot.setTranslation([foot.getTranslation()[0],originalFoot-.1,foot.getTranslation()[2]]);
    pelvis.setTranslation([0,pelvis.getTranslation()[1]*1.2,0]);
    await io.write(base+'source.glb',resized);
    execFileSync('node',['scripts/models/t2-transfer.mjs','--test']);
    const changed=(await io.read(base+'retarget.glb')).getRoot();
    const footTrack=(a:Animation)=>a.listChannels().find(c=>c.getTargetNode()?.getName()==='FootL'
      && c.getTargetPath()==='translation')!.getSampler()!.getOutput()!.getArray()!;
    const before=footTrack(lib.listAnimations().find(a=>a.getName()==='Run')!);
    const after=footTrack(changed.listAnimations().find(a=>a.getName()==='Run')!);
    for (let i=1;i<before.length;i+=3) expect(after[i]).toBeCloseTo(originalFoot-.1+1.2*(before[i]-originalFoot),5);
  },20000);
});
