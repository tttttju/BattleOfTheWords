// 先运行 node production/prototypes/first-heroes/build.mjs。浏览器配置同 coloring.cjs。
const {chromium}=require('playwright-core')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs')
const assert=require('node:assert/strict')
async function run(){
 const browser=await chromium.launch({headless:!process.env.SHOW_CHROME,args:['--mute-audio'],executablePath:process.env.CHROMIUM_PATH||'/usr/bin/google-chrome'})
 try {
  const page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:.5,hasTouch:true,offline:true,reducedMotion:'reduce'})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const tap=name=>page.getByRole('button',{name,exact:true}).tap()
  const screen=async name=>{
    const bad=await page.evaluate(async()=>{
      await Promise.all(Array.from(document.images,im=>im.decode()))
      return [...document.querySelectorAll('button,#stage,.panel,.tile,footer,header,main')].filter(e=>
        e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2||
        (e.tagName==='BUTTON'&&(e.offsetWidth<90||e.offsetHeight<90))).map(e=>[e.className,e.textContent.slice(0,20),e.scrollHeight,e.clientHeight,e.scrollWidth,e.clientWidth])
    })
    assert.deepEqual(bad,[])
    await page.screenshot({path:'dist-heroes/'+name+'.png'})
  }
  await page.addInitScript(()=>{
    const native=speechSynthesis.speak.bind(speechSynthesis)
    window.clips=[]
    speechSynthesis.speak=u=>{
      u.addEventListener('end',()=>window.clips.push(u.text))
      native(u)
    }
  })
  await page.goto(pathToFileURL('dist-heroes/index.html').href)
  await screen('preview')
  if(process.env.SHOW_CHROME)await page.waitForFunction(()=>speechSynthesis.getVoices().length>0,null,{timeout:3000}).catch(()=>{})
  await tap('听名字')
  if(process.env.SHOW_CHROME)await page.waitForFunction(()=>window.clips.length===1,null,{timeout:6000})
  await tap('听名句')
  assert.equal(await page.locator('#caption').innerText(),'长风破浪会有时！')
  if(process.env.SHOW_CHROME){
    await page.waitForFunction(()=>window.clips.length===2,null,{timeout:6000})
    console.log(await page.evaluate(()=>window.clips))
  }
  await tap('静音')
  for (const name of ['李白','角锤','剪剪']){
    await tap(name)
    for(const pose of ['待机','出招','受击','胜利','头像','觉醒']){
      await tap(pose)
      await page.locator('#model').evaluate(img=>img.decode())
      await tap('同屏对照')
      assert.equal(await page.locator('.tile').count(),9)
      await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
      if(pose==='觉醒')await screen(name+'-觉醒')
      await tap('看动作')
    }
    await tap('头像对照')
    assert.equal(await page.locator('.tile img').count(),27)
    await screen(name+'-头像')
    await tap('看动作')
    await tap('换背景')
    await tap('左右翻转')
    await screen(name+'-背景')
  }
  await tap('双人')
  const sides=page.locator('.side')
  for(const name of ['李白','角锤','剪剪']){
    for(const i of [0,1])await sides.nth(i).getByText(name,{exact:true}).tap()
    await sides.nth(0).getByText('出招').tap()
    await sides.nth(1).getByText('受击').tap()
    assert.deepEqual(await page.locator('.side img').evaluateAll(nodes=>nodes.map(n=>n.alt)),[name+'出招',name+'受击'])
    await screen(name+'-双人')
  }
  await tap('看剪影')
  await tap('认一认')
  await screen('quiz')
  for(let i=0;i<3;i++){
    await page.locator('.pick').first().press('Enter')
    await page.locator('.pick').last().tap()
    await tap('下一题')
  }
  const file=page.waitForEvent('download')
  await tap('导出记录')
  const rows=JSON.parse(fs.readFileSync(await (await file).path(),'utf8'))
  assert.equal(rows.length,3)
  assert.equal(new Set(rows.map(row=>row.target)).size,3)
  if(process.env.SHOW_CHROME)assert.deepEqual(await page.evaluate(()=>window.clips),['我是李白！','长风破浪会有时！'])
  assert.deepEqual(errors,[])
  console.log('通过：三人六图、同屏九人、三档头像、镜像、剪影、三背景、首次辨认导出')
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
