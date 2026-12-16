import * as T from 'three';

// Lightweight world-space effects, shared geometry, one instance batch per actor.
const spark = new T.OctahedronGeometry(.085);
const arc = new T.TorusGeometry(1,.016,6,64,Math.PI*1.56);
const sparkMaterial = new T.MeshBasicMaterial({color:0xffed91});
export function makeEffects(scene){
  const group=new T.Group();
  const stars=new T.InstancedMesh(spark,sparkMaterial,18);
  stars.frustumCulled=false;
  const hoops=[0xffad23,0xfff6b5].map(color=>new T.Mesh(arc,
    new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,blending:T.AdditiveBlending})));
  const marker=new T.Object3D();
  group.add(stars,...hoops);
  scene.add(group);
  group.visible=false;
  function update(point,action,time,direction){
    const roll=action==='Ultimate';
    const start=roll?.32:.51, end=roll?1.54:1.67;
    const phase=(time-start)/(end-start);
    group.visible=(roll||action==='Awaken') && phase>0 && phase<1;
    if(!group.visible)return;
    group.position.copy(point);
    group.position.y+=.125;
    const power=Math.min(1,phase*5,(1-phase)*5);
    hoops.forEach((ring,i)=>{
      ring.scale.setScalar(1.23+i*.13+phase*.08);
      ring.rotation.set(roll?.22:1.29,.14,(i*Math.PI-phase*10)*direction);
      ring.position.y=roll?0:phase*2.4-1;
      ring.material.opacity=power;
    });
    for(let i=0;i<stars.count;i++){
      const f=(phase+i*7/18)%1;
      const a=i*2.4+phase*2;
      if(roll){
        marker.position.set(-direction*f*1.65,Math.sin(a)*1.08,Math.cos(a)*1.11);
      }else{
        marker.position.set(Math.cos(a)*1.33,f*3.15-1.25,Math.sin(a)*1.33);
      }
      marker.scale.set(.65,2,.65).multiplyScalar(power*Math.sin(Math.PI*f));
      marker.rotation.z=roll?1.26*direction:.1;
      marker.updateMatrix();
      stars.setMatrixAt(i,marker.matrix);
    }
    stars.instanceMatrix.needsUpdate=true;
  }
  return {group,update};
}
