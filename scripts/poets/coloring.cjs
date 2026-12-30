// 用独立浏览器配置检查既有荣耀、满级收藏与八组线稿。
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const fs=require('node:fs');
const root=process.argv[2];
const {rows}=JSON.parse(fs.readFileSync(root+'/dist-poets/results.json','utf8'));
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
 try{
 const page=await browser.newPage({offline:true,hasTouch:true,viewport:{width:1920,height:1080},deviceScaleFactor:.5});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(5000);
 await page.addInitScript(rows=>{
   const heroes={};
   rows.forEach(p=>heroes[p.id]={xp:95,original:true});
   localStorage.setItem('wordarena.settings.v1',JSON.stringify({chars:{p1:'blaze',p2:'frost'},muted:true}));
   localStorage.setItem('wordarena.collection.v1',JSON.stringify([{key:'p1',heroes}]));
   localStorage.setItem('wordarena.unlocks.v1',JSON.stringify({v:1,profiles:{p1:{glory:{v:1,total:5200}}}}));
 },rows);
 await page.goto(pathToFileURL(root+'/dist/index.html').href);
 await page.waitForSelector('.sc-user-card,.sc-home');
 if(await page.locator('.sc-user-guest').count())await page.tap('.sc-user-guest');
 await page.locator('.sc-home-sub-btn').filter({hasText:'收藏室'}).tap();
 const seen=new Set();
 for(const [i,row] of rows.entries()){
   if(i%4===0){
    await page.tap('.cl-series');
    await page.locator('.cl-series-list button').filter({hasText:i?'宋词四友':'唐诗四友'}).tap();
   }
   await page.locator('.cl-hero').filter({hasText:row.name}).tap();
   await page.tap('.cl-color-open');
   for(let j=0;j<5;j++){
    await page.locator('.color-row').nth(j).tap();
    const src=await page.locator('.color-paper img').evaluate(async img=>{await img.decode();return img.src;});
    seen.add(src);
   }
   if(i===3){
    await page.tap('.color-words');
    await page.screenshot({path:'dist-poets/libai-color.png'});
    const download=page.waitForEvent('download');
    await page.tap('.color-save');
    const bytes=fs.readFileSync(await (await download).path());
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[2480,3508]);
   }
   await page.tap('.color-back');
 }
 assert.equal(seen.size,40);
 assert.deepEqual(errors,[]);
 console.log('40 unique cards and A4 PNG passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
