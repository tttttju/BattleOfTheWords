// 只写入全新的临时副本，避免污染冻结包、正式角色表和测试基线。
import {readdirSync,mkdtempSync,readFileSync,writeFileSync,symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {execFileSync} from 'node:child_process';


const dir=mkdtempSync(join(tmpdir(),'poets-'));
execFileSync('rsync',['-a',...['.git','node_modules','/dist*','_reports','/素材'].map(s=>'--exclude='+s),'./',dir+'/']);
symlinkSync(resolve('node_modules'),dir+'/node_modules','dir');
// 预览进度与正式档分开；复用护眼计时。
function isolate(path){
 const code=readFileSync(path,'utf8');
 const isolated=code.replace(/wordarena\.(?!playtime\.)/g,'wordarena.poets.');
 if(code!==isolated)writeFileSync(path,isolated);
}
function walk(folder){
 for(const e of readdirSync(folder,{withFileTypes:true})){
  const path=join(folder,e.name);
  if(e.isDirectory())walk(path);
  else if(e.name.endsWith('.ts'))isolate(path);
 }
}
walk(join(dir,'src'));
isolate(join(dir,'scripts/verify/e2e.mjs'));
console.log(dir);
