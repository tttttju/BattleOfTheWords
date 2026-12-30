const {chromium}=require('playwright-core');
const {pathToFileURL}=require('url');
const fs=require('fs'),path=require('path'),assert=require('assert');
const url=(...parts)=>pathToFileURL(path.resolve(...parts)).href;
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:false,args:['--mute-audio']});
 try{
 const errors=[];
 const open=async()=>{
   const p=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:.5,offline:true,hasTouch:true});
   p.setDefaultTimeout(6000);
   p.on('pageerror',e=>errors.push(e.message));
   return p;
 };
 const p=await open();
 await p.goto(url('dist-mechanics','index.html'));
 assert.equal(await p.locator('table').count(),4);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.locator('a[href="voices.html"]').click();
 for(let i=0;i<4;i++){
   await p.locator('nav button').nth(i).tap();
   assert.equal(await p.locator('section button:disabled').count(),4);
   await p.tap('#play');
   await p.waitForSelector('section button:enabled');
   if(!i)await p.screenshot({path:'dist-mechanics/voices.png'});
   await p.tap(i?'section button':'#skip');
   await p.tap('section button');
   await p.tap('#next');
 }
 const download=p.waitForEvent('download');
 await p.tap('#save');
 const rows=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
 assert.deepEqual(rows.map(r=>r.slot),['name','call','super','end']);
 assert.equal(rows[0].choice,null);
 console.log('盲听通过');
 for(const [mode,on,empty] of [['dist',true,false],['dist-lite',true,false],['dist-lite',true,true],['dist-lite',false,false]]){
 const page=await open();
 await page.addInitScript(({on,empty})=>{
 localStorage.setItem('wordarena.settings.v1',JSON.stringify({chars:{p1:'blaze',p2:'frost'},muted:false,charVoice:on}));
 window.calls=[];
 const play=HTMLMediaElement.prototype.play;
 HTMLMediaElement.prototype.play=function(){if(this.src.includes(window.sample))window.calls.push('mp3');return play.call(this);};
 if(empty)speechSynthesis.getVoices=()=>[];
 const speak=speechSynthesis.speak.bind(speechSynthesis);
 speechSynthesis.speak=u=>{window.calls.push([u.text,u.voice?.localService]);speak(u);};
 },{on,empty});
 await page.goto(url(process.argv[2],mode,'index.html'));
 await page.waitForSelector('.sc-user-card, .sc-home');
 if(await page.locator('.sc-user-guest').count())await page.tap('.sc-user-guest');
 await page.locator('.sc-home-sub-btn').filter({hasText:'收藏室'}).tap();
 await page.tap('.gg-open');
 await page.evaluate(s=>window.sample=s,fs.readFileSync('src/assets/char-voice/tuantuan-name.mp3').toString('base64').slice(100,300));
 await page.getByText('听名字',{exact:true}).tap();
 await page.waitForTimeout(350);
 const calls=await page.evaluate(()=>window.calls);
 console.log(mode,on,empty,calls);
 assert.deepEqual(calls,!on||empty?[]:mode==='dist'?['mp3']:[['团团',true]]);
 await page.close();
 }
 assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
