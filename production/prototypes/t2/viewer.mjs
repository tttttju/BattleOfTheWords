import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { COSTUMES, mount } from './gear.ts';

const el = s=>document.querySelector(s);
const canvas=el('canvas'), status=el('output');
const clips=['Idle','Run','Attack','Hit','Victory','Ko','Awaken','Ultimate'];
const labels=['待机','奔跑','出拳','受击','胜利','倒地','觉醒','大招'];
const resize=()=>el('main').style.transform='translate(-50%,-50%) scale('+Math.min(innerWidth/1920,innerHeight/1080)+')';
onresize=resize;
resize();
let failed=false;
function fallback(error) {
  failed=true;
  status.textContent='静态预览 · 3D 不可用';
  el('img').hidden=false;
  canvas.hidden=true;
  document.querySelectorAll('label,button').forEach(n=>n.hidden=true);
  console.warn(String(error));
}
canvas.addEventListener('webglcontextlost',fallback);
function buttons(id, names, select) {
  const list=names.map((name,i)=>{
    const b=document.createElement('button');
    b.textContent=name;
    b.onclick=()=>{
      list.forEach(n=>n.setAttribute('aria-pressed',String(b===n)));
      select(i);
    };
    el(id).appendChild(b);
    return b;
  });
  list[0].click();
}
async function boot() {
  const config={canvas,antialias:true,alpha:true,preserveDrawingBuffer:true};
  const renderer=GPU ? new T.WebGPURenderer(config) : new T.WebGLRenderer(config);
  if (GPU) await renderer.init();
  const api=GPU?(renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2 兼容后端'):'WebGL2';
  const scene=new T.Scene(), camera=new T.OrthographicCamera(-6.3,6.3,1.95,-1.95,.1,60);
  camera.position.z=10;
  scene.add(new T.HemisphereLight(0xfff7ef,0xa9c8ed,1.65));
  for (const [x,y,z,power] of [[-4,6,5,2.05],[3,4,-3,3.8],[5,1,4,.74]]) {
    const light=new T.DirectionalLight(0xfff6ea,power);
    light.position.set(x,y,z);
    scene.add(light);
  }
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const models=await Promise.all(FILES.map(data=>loader.parseAsync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer,'')));
  let action=0,suit=-1,paused=false,detail=false,low=false,elapsed=0,last=0,samples=null;
  const actors=models.slice(0,2).map((model,i)=>{
    const root=model.scene, mixer=new T.AnimationMixer(root);
    scene.add(root);
    root.rotation.y=i?-.38:.38;
    const animations=clips.map((name,k)=>{
      const clip=(k<6?models[2]:model).animations.find(c=>c.name===name);
      if (!clip || clip.tracks.some(t=>!root.getObjectByName(t.name.split('.')[0]))) throw Error(name);
      return mixer.clipAction(clip);
    });
    return {root,mixer,animations,gear:null};
  });
  function pose() {
    for (const [i,a] of actors.entries()) {
      a.root.scale.setScalar(detail?2.15:action===0?.95:.78);
      a.root.position.set(i?3:-3,detail?-4.2:-1.36,0);
      a.gear?.dispose();
      a.gear=action===6?null:mount(a.root,suit);
      if (suit>=0 && action!==6 && !a.gear) throw Error('缺少装扮挂点');
      a.mixer.stopAllAction();
      const anim=a.animations[action];
      anim.reset().setLoop(action<2?T.LoopRepeat:T.LoopOnce,action<2?Infinity:1).play();
      anim.clampWhenFinished=true;
      a.mixer.update(0);
    }
    elapsed=0;
    status.textContent=api+'　·　'+labels[action]+'　·　'+(action===6?'战甲优先':COSTUMES[suit]?.[0]||'原貌');
  }
  buttons('#actions',labels,i=>{action=i;pose()});
  buttons('#suits',['原貌',...COSTUMES.map(c=>c[0])],i=>{suit=i-1;pose()});
  el('#pause').onclick=()=>{paused=!paused;el('#pause').textContent=paused?'继续':'暂停'};
  el('#detail').onclick=()=>{detail=!detail;el('#detail').textContent=detail?'看全身':'看细节';pose()};
  const size=()=>renderer.setSize(low?1200:1800,low?372:557,false);
  size();
  el('#low').onclick=()=>{low=!low;size();el('#low').setAttribute('aria-pressed',String(low))};
  el('#measure').onclick=()=>{
    paused=false;
    pose();
    el('#pause').textContent='暂停';
    samples=[];
    status.textContent=api+' · 正在采样…';
    document.querySelectorAll('button').forEach(n=>n.disabled=true);
  };
  el('#save').onclick=()=>{
    renderer.render(scene,camera);
    const still=document.createElement('canvas');
    still.width=canvas.width/2;
    still.height=canvas.height;
    still.getContext('2d').drawImage(canvas,-still.width,0);
    const link=document.createElement('a');
    link.href=still.toDataURL();
    link.download='T2-'+clips[action]+'-'+suit+'.png';
    link.click();
  };
  const duration=()=>actors[0].animations[action].getClip().duration;
  function frame(time) {
    if (failed) return;
    const dt=last ? time-last : 0;
    last=time;
    if (!paused) {
      elapsed+=Math.min(dt/1000,.08);
      if (action>=2 && elapsed>duration()+.65) {
        elapsed=0;
        for (const a of actors) a.animations[action].reset().play();
      }
      for (const a of actors) a.mixer.update(Math.min(dt/1000,.08));
    }
    renderer.render(scene,camera);
    if (samples) {
      samples.push(dt);
      if (samples.length===150) {
        const sorted=samples.slice(30).sort((a,b)=>a-b);
        status.textContent=api+' · 120 帧　中位 '+sorted[59].toFixed(2)+'　P95 '+sorted[113].toFixed(2)+'　最慢 '+sorted[119].toFixed(2)+' ms';
        samples=null;
        document.querySelectorAll('button').forEach(n=>n.disabled=false);
      }
    }
    requestAnimationFrame(frame);
  }
  el('img').hidden=true;
  document.querySelectorAll('label').forEach(n=>n.hidden=false);
  frame(performance.now());
}
boot().catch(fallback);
