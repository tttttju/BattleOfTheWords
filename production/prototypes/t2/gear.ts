import * as T from 'three';
import { COSTUMES } from '../../../src/core/progression/festival';
import { isHeadCostume } from '../../../src/ui/common/festival';

export { COSTUMES };
// Cape 属于觉醒战甲子树，日常背饰必须独立于 Armor 的 0.001 缩放。
type Shape = [color:number, x:number, y:number, z:number, w:number, h:number, d:number, angle?:number];
export function mount(root:T.Object3D, index:number) {
  if (!COSTUMES[index]) return null;
  const head = isHeadCostume(index);
  const bone = root.getObjectByName(head ? 'Head' : 'Pelvis');
  if (!bone) return null;
  const slot = new T.Group();
  slot.name = 'T2-costume-' + index;
  slot.position.set(0,head ? .99 : .21,head ? .08 : -.54);
  bone.add(slot);
  const gold = 0xffba32, ink = 0x242345, white = 0xfff8e0;
  const parts: T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[] = [];
  function part(geometry:T.BufferGeometry, ...[color,x,y,z,w,h,d,angle=0]:Shape) {
    const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({
      color, roughness:color===gold?.28:.66, metalness:color===gold?.38:0,
    }));
    mesh.position.set(x,y,z);
    mesh.scale.set(w,h,d);
    mesh.rotation.z=angle;
    parts.push(mesh);
    slot.add(mesh);
    return mesh;
  }
  const oval = (...args:Shape) => part(new T.SphereGeometry(1,24,16),...args);
  const cone = (...args:Shape) => part(new T.ConeGeometry(1,1,12),...args);
  if (index===0 || index===6) {
    const panda = index===6;
    oval(panda?white:0x45bf76,0,-.12,0,1.02,.54,.88);
    for (const s of [-1,1]) {
      if (panda) oval(ink,s*.65,.29,-.08,.24,.23,.21);
      oval(panda?ink:white,s*.31,.09,.77,.16,.135,.07,s*.35);
      oval(panda?white:ink,s*.29,.11,.84,.054,.068,.04);
    }
    if (!panda) for (let i=-1;i<=1;i++) cone(gold,0,.46,i*.36,.14,.28,.18);
    oval(ink,0,-.04,.9,.09,.06,.04);
  } else if (index===1) {
    const dome=oval(0x99e7ff,0,-.7,0,1.32,1.34,1.25);
    Object.assign(dome.material,{transparent:true,opacity:.16,depthWrite:false});
    for (const s of [-1,1]) {
      oval(white,s*1.17,-.67,0,.21,.4,.42);
      oval(0x27b9fe,s*1.31,-.67,0,.12,.27,.3);
    }
    part(new T.TorusGeometry(1,.048,8,48),white,0,-.62,.63,1.13,1.1,1);
  } else if (index===2) {
    oval(ink,0,.07,0,.8,.44,.67);
    oval(gold,0,-.11,0,1.15,.11,.89);
    oval(ink,0,-.055,0,1.14,.1,.89);
    for (const s of [-1,1]) oval(ink,s*.72,.09,.42,.59,.14,.16,s*.45);
    oval(white,0,.18,.69,.21,.19,.06);
    for (const s of [-1,1]) oval(ink,s*.08,.18,.75,.042,.057,.02);
  } else if (index===3) {
    for (const s of [-1,1]) {
      oval(0x7141cd,s*.55,-.58,-.14,.55,1.02,.16,s*.44);
      oval(gold,s*.99,-1.1,-.08,.06,.5,.08,s*.44);
    }
  } else if (index===4) {
    part(new T.CylinderGeometry(.68,.59,.26,32),gold,0,.04,0,1,1,1);
    for (let i=0;i<8;i++) {
      const x=Math.sin(i*Math.PI/4),z=Math.cos(i*Math.PI/4);
      cone(gold,x*.59,.31,z*.59,.22,.46,.22);
      oval(0xe83155,x*.6,.54,z*.6,.077,.077,.077);
    }
    oval(0x04c8ff,0,.1,.68,.12,.18,.075);
  } else if (index===5) {
    for (const s of [-1,1]) [0xff6585,gold,0x41d492,0x56cfff,0x9367ea].forEach((color,i)=>{
      oval(color,s*(1.18-i*.055),.37-i*.26,i*.04,.2,.99-i*.064,.105,s*(i*.24-1.03));
    });
  }
  return {
    slot, parts,
    dispose() {
      bone.remove(slot);
      parts.forEach(m=>{ m.geometry.dispose(); m.material.dispose(); });
    },
  };
}
