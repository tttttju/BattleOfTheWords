const {chromium}=require('playwright-core');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const root=process.argv[2];
const prefix=process.argv.includes('--isolated')?'wordarena.poets.':'wordarena.';
const {rows}=require(join(root,'dist-poets/results.json'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:false,args:['--mute-audio']});
 try{
 const home=await browser.newPage({offline:true,viewport:{width:1920,height:1080},deviceScaleFactor:.5});
 await home.goto(pathToFileURL('dist-poets/index.html').href);
 await home.screenshot({path:'dist-poets/report.png'});
 await home.locator('input').first().fill('260');
 assert.equal(await home.locator('strong').innerText(),'已解锁 1 / 8');
 await home.locator('input').last().fill('0');
 assert.equal(await home.locator('[data-score="450"]').innerText(),'差 190 分');
 await home.locator('input').first().fill('5200');
 assert.equal(await home.locator('strong').innerText(),'已解锁 8 / 8');
 await home.locator('a[href="gallery.html"]').click();
 const assets=new Set();
 for(const label of ['头像','待机','出击','受击','胜利','觉醒']){
   await home.getByText(label,{exact:true}).click();
   await home.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
   for(const src of await home.locator('img').evaluateAll(imgs=>imgs.map(img=>img.src)))assets.add(src);
   assert.ok(await home.evaluate(()=>document.querySelector('section').getBoundingClientRect().bottom<=innerHeight));
   if(label==='觉醒')await home.click('#theme');
   await home.screenshot({path:'dist-poets/'+label+'.png'});
 }
 assert.equal(assets.size,48);
 await home.close();
 for(const ver of ['dist','dist-lite','dist-capacity']){
 const p=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1920,height:1080},deviceScaleFactor:.5,reducedMotion:'reduce'});
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
 p.setDefaultTimeout(5000);
 const tap=t=>p.getByText(t,{exact:true}).last().tap();
 const open=async()=>{
 await p.goto(pathToFileURL(join(root,ver,'index.html')).href);
 await p.waitForSelector('.sc-user-card,.sc-home');
 if(await p.locator('.sc-user-guest').count())await p.tap('.sc-user-guest');
 };
 const {readFileSync}=require('node:fs');
 const audioMap=[];
 for(const row of rows){
  for(const [j,kind] of ['name','end'].entries()){
   const b64=readFileSync(join(__dirname,'../../src/assets/poet-voice',row.id+'-'+kind+'.mp3')).toString('base64');
   audioMap.push({text:row.clips[j].text,tail:b64.slice(-1200)});
  }
 }
 await p.addInitScript(({prefix,audioMap})=>{
 const muted=!!sessionStorage.getItem('quiet');
 localStorage.setItem(prefix+'settings.v1',JSON.stringify({chars:{p1:'tuantuan',p2:'tuantuan'},muted,charVoice:true}));
 window.calls=[];window.ends=[];window.sysCalls=[];
 const speak=speechSynthesis.speak.bind(speechSynthesis);
 speechSynthesis.speak=u=>{
  window.sysCalls.push(u.text);
  return speak(u);
 };
 const origPlay=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){
  const src=this.src||'';
  const hit=audioMap.find(m=>src.endsWith(m.tail));
  if(hit){
   window.calls.push(hit.text);
   this.addEventListener('ended',()=>{window.ends.push(hit.text);},{once:true});
  }
  return origPlay.apply(this,arguments);
 };
 },{prefix,audioMap});
 await open();
 const book=async()=>{
 await tap('收藏室');await p.tap('.gg-open');if(ver==='dist-capacity'){
   assert.ok((await p.locator('.gg-panel').innerText()).includes('/ 108'));
   await tap('上一页');
  }else await tap('下一页');
  await tap('唐诗四友');
 };
 await book();
 for(const [i,row] of rows.entries()){
  if(i===4)await tap('宋词四友');
  await p.locator('.gg-card').nth(i%4).tap();
  if(ver!=='dist-capacity')await p.waitForFunction(q=>window.ends.includes(q),row.clips[0].text);
  const text=await p.locator('.poet-paper').innerText();
  assert.ok(text.includes(row.clips[1].text.slice(0,-1)));
  const bad=await p.locator('.gg-panel button,.poet-paper,.gg-panel').evaluateAll(ns=>ns.filter(n=>n.offsetHeight<90||n.offsetWidth<90||n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2||n.getBoundingClientRect().bottom>1080).map(n=>[n.innerText,n.clientWidth,n.scrollWidth,n.clientHeight,n.scrollHeight]));
  assert.deepEqual(bad,[]);
  const source=()=>p.locator('.gg-stage img').evaluate(async e=>{await e.decode();return e.src;});
  const idle=await source();
  if(i===3)await p.screenshot({path:'dist-poets/'+ver+'.png'});
  await tap('看觉醒');
  assert.notEqual(await source(),idle);
  if(ver==='dist')await p.screenshot({path:'dist-poets/art/'+row.id+'-book.png'});
  await p.waitForTimeout(260);
  await tap('看原貌');
  assert.equal(await source(),idle);
  if(i===3){
   await tap('看贴纸');await tap('回诗卷');
  }
  await tap('听名句');
  if(ver!=='dist-capacity')await p.waitForFunction(q=>window.ends.includes(q),row.clips[1].text);
 }
 assert.deepEqual(await p.evaluate(()=>window.calls),rows.flatMap(r=>r.clips.map(c=>c.text)));
 assert.deepEqual(await p.evaluate(()=>window.sysCalls),[]);
 const save=()=>p.evaluate(prefix=>localStorage.getItem(prefix+'unlocks.v1'),prefix);
 const before=await save();
 await tap('免费练习');await p.locator('.gg-panel .gg-row:last-child button').first().tap();await tap('结束练习');
 assert.equal(await save(),before);
 await p.evaluate(prefix=>{sessionStorage.setItem('quiet','1');localStorage.setItem(prefix+'unlocks.v1',JSON.stringify({v:1,profiles:{p1:{glory:{v:1,total:5200}},p2:{glory:{v:1,total:5200}}}}));},prefix);
 await p.reload();await open();await book();await tap('听名字');await tap('听名句');
 assert.deepEqual(await p.evaluate(()=>window.calls),[]);
 assert.deepEqual(await p.evaluate(()=>window.sysCalls),[]);
 await p.locator('.gg-panel button').first().tap();await p.tap('.cl-head-left > button');
 await tap('选题·选角色');
 if(!await p.locator('.sc-char-row-guardians').count())await tap('传说守护者');
 for(let i=0;i<2;i++){
 const side=p.locator('.sc-char-row-guardians').nth(i);
 await side.getByLabel(ver==='dist-capacity'?'上页系列':'下页系列').tap();
 await side.getByText('唐诗四友',{exact:true}).tap();
 await p.locator('.gg-card').last().tap();
 await tap('选我出战');
 }
 assert.deepEqual(errors,[]);
 console.log(ver,'8 人 16 句、免费练习、静音、双人同选通过');
 await p.close();
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
