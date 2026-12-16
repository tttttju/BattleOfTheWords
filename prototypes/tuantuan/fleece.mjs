import * as T from 'three';

// Grow a short directional nap over the continuous body and ears.
// Sample triangles by area. Share one set of buffers across all poses.
export function growFleece(surface){
  const {index,attributes:a}=surface.geometry;
  const p=new T.Vector3(),q=p.clone(),r=p.clone(),n=p.clone(),v=p.clone();
  const tangent=p.clone(),side=p.clone(),dir=p.clone();
  const verts=[],rgb=[],normal=[],skin=[],weights=[];
  let seed=8881;
  function rand(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
  const point=new T.Vector3(), tint=new T.Vector3();
  for(let t=0;t<index.count;t+=3){
    const ids=[index.getX(t),index.getX(t+1),index.getX(t+2)];
    p.fromBufferAttribute(a.position,ids[0]);
    q.fromBufferAttribute(a.position,ids[1]).sub(p);
    r.fromBufferAttribute(a.position,ids[2]).sub(p);
    const count=Math.floor(v.crossVectors(q,r).length()*924+rand());
    for(let j=0;j<count;j++){
      let u=rand(),w=rand();
      if(u+w>1){u=1-u;w=1-w;}
      const bary=[1-u-w,u,w];
      point.copy(p).addScaledVector(q,u).addScaledVector(r,w);
      const {x,y,z}=point;
      if(y>.49 && y<.93)continue; // under the belt
      n.setScalar(0);
      tint.setScalar(0);
      for(let k=0;k<3;k++){
        n.addScaledVector(v.fromBufferAttribute(a.normal,ids[k]),bary[k]);
        tint.addScaledVector(v.fromBufferAttribute(a.color,ids[k]),bary[k]);
      }
      n.normalize();
      const face=z>.64 && y>1.36 && y<2.28;
      const len=(face?.022:.05)*(.53+.7*rand());
      dir.set(.72*x+rand()-.5,-.54+rand()*.8,-.45+rand()*.6);
      dir.addScaledVector(n,-dir.dot(n)).normalize().multiplyScalar(.74).addScaledVector(n,.76);
      tangent.set(rand()-.5,rand()-.5,rand()-.5);
      side.crossVectors(dir,tangent).normalize().multiplyScalar(.004+rand()*.004);
      const base=rand()*.28+.81;
      const bone=ids[bary.indexOf(Math.max(...bary))];
      for(const sign of [-1,1,0]){
        v.copy(point).addScaledVector(side,sign).addScaledVector(n,-.005);
        if(!sign)v.addScaledVector(dir,len);
        verts.push(v.x,v.y,v.z);
        const gain=base*(sign?.91:1.12);
        rgb.push(tint.x*gain,tint.y*gain,tint.z*gain);
        normal.push(n.x,n.y,n.z);
        skin.push(a.skinIndex.getX(bone),a.skinIndex.getY(bone),0,0);
        weights.push(a.skinWeight.getX(bone),a.skinWeight.getY(bone),0,0);
      }
    }
  }
  // Randomized triangle order allows several densities to share a single vertex buffer.
  const indices=[];
  for(let i=0;i<verts.length/9;i++){
    const k=Math.floor(rand()*(i+1));
    if(k!==i)indices[i]=indices[k];
    indices[k]=i;
  }
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices.flatMap(i=>[3*i,3*i+1,3*i+2]));
  geometry.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  geometry.setAttribute('skinIndex',new T.Uint8BufferAttribute(skin,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const material=new T.MeshStandardMaterial({roughness:.85,vertexColors:true,side:T.DoubleSide});
  // The geometric normal follows the skin regardless of the strand's winding.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  return function attach(part){
    const mesh=new T.SkinnedMesh(geometry,material);
    mesh.bind(part.skeleton,part.bindMatrix);
    part.parent.add(mesh);
    return mesh;
  };
}
