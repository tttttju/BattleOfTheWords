import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
const $ = s=>document.querySelector(s);
const stage=$('main'), status=$('output'), canvas=$('canvas');
function fit(){stage.style.transform='scale('+Math.min(innerWidth/1920,innerHeight/1080)+')';}
onresize=fit;
fit();
const [left,right]=document.images;
const poses=[0,0,1,2,3,4,1];
const models=[], mixers=[];
let mode=0, yaw=.65, clip=0, loaded=false, renderer, animations;
let quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
function button(id,label,fn){
  const b=document.createElement('button');
  b.textContent=label;
  b.onclick=fn;
  $(id).appendChild(b);
  return b;
}
function play(i) {
  clip=i;
  left.src=right.src=ART[poses[i]];
  document.querySelectorAll('nav button').forEach((b,j)=>b.classList.toggle('active',i===j));
  mixers.forEach(m=>{
    m.stopAllAction();
    const action=m.clipAction(animations[i]).reset().play();
    if(i>1) {
      action.setLoop(T.LoopOnce,1);
      action.clampWhenFinished=true;
    }
    if(quiet) m.setTime(animations[i].duration*(i===6?.61:.48));
  });
}
function layout(n){
  mode=loaded?n:0;
  left.hidden=mode>0;
  right.hidden=mode>=2;
  stage.classList.toggle('sheet',mode===3);
  canvas.hidden=!mode;
  models.forEach((obj,i)=>{
    obj.visible=i<mode;
    obj.position.x=mode===3 ? (i-1)*3.32 : (i===0?-2.55:2.55);
    obj.rotation.y=mode===3 ? i*Math.PI/2 : i?-yaw:yaw;
  });
  document.querySelectorAll('aside button').forEach((b,j)=>b.classList.toggle('active',mode===j));
  status.textContent=mode?'正在绘制':'双 2D · 离线精灵';
}
function fallback(){
  loaded=false;
  layout(0);
  status.textContent='已回退到 2D';
}
['待机','奔跑','出拳','受击','胜利','觉醒','无敌滚滚球'].forEach((s,i)=>button('nav',s,()=>play(i)));
['双 2D','3D + 2D','双 3D','三视图'].forEach((s,i)=>button('aside',s,()=>{layout(i);if(i===3)play(0);}));
button('aside','转动视角',()=>{yaw+=Math.PI/4;layout(mode===3?2:mode);});
const fx=button('aside','低特效',()=>{quiet=!quiet;syncFx();play(clip);});
function syncFx(){fx.classList.toggle('active',quiet);}
syncFx();
play(0);
layout(0);
canvas.addEventListener('webglcontextlost',fallback);
async function start(){
  renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  renderer.setSize(1920,700);
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-5.2,5.2,1.9,-1.9,.1,50);
  camera.position.set(0,2.15,12);
  camera.lookAt(0,1.58,0);
  scene.add(new T.HemisphereLight(0xfff5ef,0xffd3d2,1.65));
  const key=new T.DirectionalLight(0xffeed4,2.15), rim=new T.DirectionalLight(0xaacbff,3.5);
  key.position.set(-3,5,4);
  rim.position.set(1,2,-4);
  scene.add(key,rim);
  const data=Uint8Array.from(atob(MODEL),c=>c.charCodeAt(0));
  const gltf=await new GLTFLoader().parseAsync(data.buffer,'');
  animations=gltf.animations;
  for(const x of [-2.55,2.55,0]){
    const group=new T.Group();
    const puppet=clone(gltf.scene);
    group.add(puppet);
    group.position.x=x;
    scene.add(group);
    models.push(group);
    mixers.push(new T.AnimationMixer(puppet));
  }
  loaded=true;
  layout(1);
  play(clip);
  let last=performance.now(), start=last, frames=0;
  function render(t){
    if(!loaded)return;
    const dt=Math.min((t-last)*.001,.08);
    last=t;
    if(mode){
      if(!quiet) mixers.forEach((m,i)=>{if(i<mode)m.update(dt);});
      renderer.render(scene,camera);
      frames++;
      if(t-start>=1000){
        status.textContent=Math.round(frames*1000/(t-start))+' FPS · '+renderer.info.render.triangles+' 三角面';
        frames=0;
        start=t;
      }
    }else{start=t;frames=0;}
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}
start().catch(fallback);
