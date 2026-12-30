import { poetFor, speechText } from '../poets/catalog';

let active: SpeechSynthesisUtterance | undefined;
export function stopPoem(){
  if(!active)return;
  active=undefined;
  try {window.speechSynthesis.cancel();} catch { /* 本机不支持 */ }
}
export function sayPoem(id:string,kind:string,muted=false){
  const p=poetFor(id);
  if(!p || muted || (kind!=='name' && kind!=='end'))return false;
  stopPoem();
  try{
    const synth=window.speechSynthesis;
    const voice=synth.getVoices().find(v=>v.localService && /^zh[-_](CN|Hans)([-_]|$)/i.test(v.lang));
    if(!voice)return false;
    const u=new SpeechSynthesisUtterance(speechText(p,kind));
    active=u;
    u.voice=voice;
    u.lang='zh-CN';
    u.onend=u.onerror=()=>{if(active===u)active=undefined;};
    synth.speak(u);
    return true;
  }catch{active=undefined;return false;}
}
