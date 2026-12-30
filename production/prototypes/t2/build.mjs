import { build } from 'esbuild';
import { readFileSync,writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const here=dirname(fileURLToPath(import.meta.url));
const read = file=>readFileSync(file,'utf8');
const data = file=>readFileSync(file).toString('base64');
for (const gpu of [false,true]) {
  const name=gpu?'webgpu':'index';
  const result=await build({
    entryPoints:[here+'/viewer.mjs'],bundle:true,minify:true,write:false,
    alias:gpu?{three:'three/webgpu'}:{},
    plugins:gpu?[{name:'addons',setup(b){
      b.onResolve({filter:/^three\/examples\//},args=>({path:process.cwd()+'/node_modules/'+args.path}));
    }}]:[],
    define:{ GPU:JSON.stringify(gpu), FILES:JSON.stringify([
      data('src/assets/models/tuantuan.glb'),data('dist-t2/tuantuan-2k.glb'),data('dist-t2/motions.glb'),
    ]) },
  });
  const html=read(here+'/index.html').replace('STATIC_IMAGE',data('src/assets/chars/tuantuan-idle.webp'));
  writeFileSync('dist-t2/'+name+'.html',html+'<!-- '+read('node_modules/three/LICENSE')+' -->\n<script>'+
    result.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script></body></html>');
}
