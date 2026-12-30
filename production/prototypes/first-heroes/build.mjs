import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
const root=fileURLToPath(new URL('.',import.meta.url));
const art={};
for (const id of ['libai','hornram','snipbug','tieshan','erlang','blaze','frost','tuantuan','paopao','dou','shark']) {
  const sample=['libai','hornram','snipbug'].includes(id);
  art[id]={};
  for (const pose of ['portrait','idle','attack','hit','win','awaken']) {
    const file=sample?root+'art/'+id+'-'+pose+'.webp':pose==='awaken'?'src/assets/legend/'+id+'.webp':'src/assets/chars/'+id+'-'+pose+'.webp';
    art[id][pose]='data:image/webp;base64,'+readFileSync(file).toString('base64');
  }
}
const result=await build({entryPoints:[root+'viewer.ts'],bundle:true,write:false,target:'es2017',minify:true,define:{ART:JSON.stringify(art)}});
mkdirSync('dist-heroes',{recursive:true});
writeFileSync('dist-heroes/index.html',readFileSync(root+'index.html','utf8')+'<script>'+result.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>');
