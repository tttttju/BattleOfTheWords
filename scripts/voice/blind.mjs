// 独立盲听工具。只读正式配音与头像，不含存档或分析脚本。
import {existsSync,readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const data=(path,type)=>'data:'+type+';base64,'+readFileSync(path).toString('base64');
const heroes={};
for(const s of JSON.parse(readFileSync('production/voice/manifest.json','utf8')).samples.filter(s=>s.release)){
  if(!heroes[s.id]){
    const file=s.id+'-portrait.webp';
    const folder='src/assets/chars/';
    heroes[s.id]={id:s.id,face:data(folder+(existsSync(folder+file)?'':'presets/')+file,'image/webp')};
  }
  heroes[s.id][s.kind]={text:s.text.split('（')[0],src:data(s.release,'audio/mpeg')};
}
assert.equal(Object.keys(heroes).length,56);
for(const hero of Object.values(heroes))for(const k of ['name','call','super','end'])assert.ok(hero[k]?.src);
const root='production/prototypes/voice-trial/';
const result=await build({entryPoints:[root+'trial.ts'],bundle:true,write:false,target:'es2017',minify:true,
  define:{CAST:JSON.stringify(Object.values(heroes))}});
mkdirSync('dist-mechanics',{recursive:true});
writeFileSync('dist-mechanics/voices.html',readFileSync(root+'index.html','utf8')+'<script>'+result.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>');
