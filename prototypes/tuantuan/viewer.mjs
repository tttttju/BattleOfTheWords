import { growFleece } from './fleece.mjs';
import { makeEffects } from './effects.mjs';
import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

const $ = s=>document.querySelector(s);
const stage=$('main'), status=$('output'), canvas=$('canvas');
function fit(){stage.style.transform='scale('+Math.min(innerWidth/1920,innerHeight/1080)+')';}
onresize=fit;
fit();
for(let i=1;i<=62;i++){
  const star=document.createElement("i");
  star.textContent=i%8?"·":"✦";
  star.style.cssText="left:"+((i*727)%1887)+"px;top:"+(135+(i*i*157)%799)+"px;font-size:"+(13+i%5*6)+"px";
  $(".sky").appendChild(star);
}

const [left,right]=document.images;
const poses=[0,0,1,2,3,4,1];
const samples=[0,.27,.39,.12,.5,1.68,.96];
const models=[];
const closeup=4;
let mode=0, yaw=.58, clip=0, loaded=false, armored=false, animations, dirty=true;
let quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
function button(id,label,fn){
  const b=document.createElement('button');
  b.textContent=label;
  b.onclick=fn;
  $(id).appendChild(b);
  return b;
}
function active(b,on){
  b.classList.toggle('active',on);
  b.setAttribute('aria-pressed',String(on));
}
function play(i) {
  clip=i;
  dirty=true;
  if(i===5)armored=true;
  active(suit,armored);
  active(fx,quiet);
  stage.classList.toggle('gold',armored);
  left.src=right.src=ART[armored && i===0 ? 4 : poses[i]];
  document.querySelectorAll('nav button').forEach((b,j)=>active(b,i===j));
  for(const actor of models){
    const {mixer,gear}=actor;
    actor.coat.visible=!quiet;
    const fibers=actor.coat.geometry;
    fibers.setDrawRange(0,3*Math.floor(fibers.index.count/3*(mode===closeup?1:mode===3?.23:.44)));
    actor.effects.group.visible=false;
    mixer.stopAllAction();
    // The exported transformation animates the same joints as the persistent outfit.
    for(const piece of gear)piece.scale.setScalar(armored && i!==5 ? 1 : .001);
    const action=mixer.clipAction(animations[i]).reset().play();
    actor.action=action;
    if(i>1){
      action.setLoop(T.LoopOnce,1);
      action.clampWhenFinished=true;
    }
    mixer.setTime(quiet?samples[i]:0);
  }
}
function layout(n){
  mode=loaded?n:0;
  left.hidden=mode>0;
  right.hidden=mode>=2;
  stage.classList.toggle('sheet',mode===3);
  stage.classList.toggle('solo',mode===closeup);
  canvas.hidden=!mode;
  models.forEach(({obj,shadow},i)=>{
    obj.visible=shadow.visible=i<(mode===closeup?1:mode);
    models[i].effects.group.visible=false;
    obj.position.x=mode===closeup?-1.527:mode===3 ? (i-1)*3.32 : (i===0?-2.55:2.55);
    obj.scale.x=mode!==3 && i===1 ? -1 : 1;
    obj.rotation.y=mode===3 ? i*Math.PI/2 : i?-yaw:yaw;
  });
  document.querySelectorAll('aside button').forEach((b,j)=>{
    if(j<=4)active(b,mode===j);
  });
  status.textContent=mode ? quiet ? '低特效 · 关键姿势' : '正在绘制' : '双 2D · 离线精灵';
  dirty=true;
}
function fallback(){
  loaded=false;
  layout(0);
  status.textContent='已回退到 2D';
  for(const b of document.querySelectorAll('aside button,footer button'))b.disabled=true;
}
['待机','奔跑','出拳','受击','胜利','觉醒','无敌滚滚球'].forEach((s,i)=>button('nav',s,()=>play(i)));
['双 2D','3D + 2D','双 3D','三视图','特写'].forEach((s,i)=>button('aside',s,()=>{layout(i);play(i===3?0:clip);}));
const turn=step=>{
  yaw+=step*Math.PI/4;
  layout(mode===3?2:mode||closeup);
};
button('footer','↶ 左转',()=>turn(-1));
button('footer','右转 ↷',()=>turn(1));
const suit=button('footer','战甲',()=>{armored=!armored;play(0);});
const fx=button('aside','低特效',()=>{quiet=!quiet;layout(mode);play(clip);});
play(0);
layout(0);
canvas.addEventListener('webglcontextlost',fallback);

function makeShadow(){
  const pad=document.createElement('canvas');
  pad.width=pad.height=128;
  const ctx=pad.getContext('2d'), gradient=ctx.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'#04021aff');
  gradient.addColorStop(.56,'#04021ab0');
  gradient.addColorStop(1,'#04021a00');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,128,128);
  return new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(pad),depthWrite:false}));
}
async function start(){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true});
  function resize(){
    const scale=Math.min(1,Math.max(.6,Math.min(innerWidth/1920,innerHeight/1080)*devicePixelRatio*1.21));
    renderer.setSize(Math.round(1920*scale),Math.round(1080*scale),false);
    dirty=true;
  }
  resize();
  addEventListener('resize',resize);
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-5.2,5.2,1.9,-1.9,.1,50);

  scene.add(new T.HemisphereLight(0xfff5ef,0xffa77a,.89));
  const key=new T.DirectionalLight(0xffebd9,1.39), rim=new T.DirectionalLight(0xffd584,4);
  const fill=new T.DirectionalLight(0xafdbff,.64);
  key.position.set(-3,5,4);
  rim.position.set(-1,3,-4);
  fill.position.set(3,1,4);
  scene.add(key,rim,fill);
  // Wide overhead softbox, warm key and cool bounce reflected in the lacquer and metal.
  const studio=new Float32Array(128*64*4);
  for(let j=0;j<64;j++)for(let i=0;i<128;i++){
    const y=j/64,x=i/128;
    const stripe=(x>.28 && x<.33 || x>.66 && x<.77) && y>.34 && y<.79;
    const energy=stripe?3.4:y>.82?1.58:y<.33?.18:.042;
    studio.set([energy,energy*.91,energy*.86,1],(j*128+i)*4);
  }
  const env=new T.DataTexture(studio,128,64,T.RGBAFormat,T.FloatType);
  env.mapping=T.EquirectangularReflectionMapping;
  env.needsUpdate=true;
  scene.environment=env;

  const data=Uint8Array.from(atob(MODEL),c=>c.charCodeAt(0));
  const gltf=await new GLTFLoader().parseAsync(data.buffer,'');
  animations=gltf.animations;

  let surface;
  gltf.scene.traverse(node=>{if(node.material?.name==='Plush-fefefe')surface=node;});
  const attach=growFleece(surface);
  for(let i=0;i<3;i++){
    const obj=new T.Group(), puppet=clone(gltf.scene), shadow=makeShadow();
    const coat=attach(puppet.getObjectByName(surface.name));
    obj.add(puppet);
    scene.add(obj,shadow);
    const gear=['Armor','Diadem','MantleL','MantleR'].map(id=>puppet.getObjectByName(id));
    models.push({obj,shadow,gear,coat,effects:makeEffects(scene),root:puppet.getObjectByName('Pelvis'),mixer:new T.AnimationMixer(puppet)});
  }
  loaded=true;
  layout(closeup);
  play(clip);
  const point=new T.Vector3();
  let last=performance.now(),start=last,frames=0,previousMode=-1;
  function render(t){
    if(!loaded)return;
    const dt=Math.min((t-last)*.001,.18);
    last=t;
    if(mode && (dirty||!quiet)){
      const solo=mode===closeup;
      const halfWidth=solo?3.66:5.2;
      const halfHeight=halfWidth*9/16;
      const floor=solo?932:777;
      camera.left=-halfWidth;
      camera.right=halfWidth;
      camera.top=halfHeight;
      camera.bottom=-halfHeight;
      const center=(floor-540)*halfWidth/960;
      camera.position.set(0,center+.46,12);
      camera.lookAt(0,center,0);
      camera.updateProjectionMatrix();
      for(let i=0;i<(solo?1:mode);i++){
        const {root,mixer,shadow,effects,action}=models[i];
        if(!quiet)mixer.update(dt);
        // Keep the forward roll inside its frame in the close-up and turnaround.
        const base=solo?-1.527:mode===3?(i-1)*3.32:(i===0?-2.55:2.55);
        const advance=root.position.z*Math.sin(models[i].obj.rotation.y);
        const follow=clip===2 ? 1.14 : .79;
        models[i].obj.position.x=base-(solo||mode===3 ? advance*follow : 0);
        root.getWorldPosition(point);
        const height=Math.max(0,point.y-1.22);
        if(!quiet)effects.update(point,animations[clip].name,action.time,i===1?-1:1);
        shadow.position.set(point.x,.019,point.z-.42);
        shadow.scale.set(2.61+height,.36+height*.1,1);
        shadow.material.opacity=1-height;
      }
      renderer.render(scene,camera);
      dirty=false;
      // Exclude shader compilation and the first draw after each mode change.
      if(previousMode!==mode){
        previousMode=mode;
        frames=0;
        start=performance.now();
      }else frames++;
      if(!quiet && t-start>=1000 && frames>4){
        status.textContent=Math.round(frames*1000/(t-start))+' FPS · '+renderer.info.render.triangles+' 三角面';
        frames=0;
        start=t;
      }
    }else{start=t;frames=0;previousMode=-1;}
    requestAnimationFrame(render);
  }
  requestAnimationFrame(render);
}
start().catch(fallback);
