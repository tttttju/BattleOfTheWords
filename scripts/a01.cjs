// 从仓库根目录运行，需 Playwright、Chromium 和 Playwright FFmpeg。
const { chromium } = require('playwright')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const fs = require('node:fs')
const dir = '_reports/a01'
async function run() {
  const browser = await chromium.launch()
  try {
    const size = {width:1280,height:720}
    const page = await browser.newPage({viewport:size,recordVideo:{dir,size},offline:true})
    const settings = {chars:{p1:'blaze',p2:'frost'},names:{p1:'',p2:''},lastListId:'builtin-animals',muted:false,bgm:true,config:{maxHp:2000,timePerQuestion:10,mode:'en2zh'}}
    await page.addInitScript(s=>localStorage.setItem('wordarena.settings.v1',JSON.stringify(s)),settings)
    const file = resolve('docs/index.html')
    await page.goto(pathToFileURL(file).href+'#home?demo=show&seed=20261202')
    const click = text=>page.getByRole('button',{name:text}).first().click({timeout:4000})
    await page.waitForTimeout(1000)
    await page.evaluate(()=>{
      window.start=performance.now()
      window.framesLog=[]
      window.hits=[]
      new MutationObserver(records=>{
        for(const record of records) for(const el of record.addedNodes)
          if(el.classList?.contains('bt-super-damage')) hits.push([performance.now()-start,el.textContent])
      }).observe(document.body,{subtree:true,childList:true})
      function frame(t){
        framesLog.push(t-start)
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    })
    await click('开始对战')
    await page.waitForTimeout(800)
    await click('开战')
    const first = async()=> {
      await page.waitForSelector('.bt-prompt:not(.bt-prompt-ready):not(:empty)',{timeout:9000})
      return page.evaluate(()=>performance.now()-start)
    }
    const ready=await first()
    console.log(ready,await page.locator('body').innerText())
    await page.locator('.sc-result').waitFor({timeout:150000})
    const log=await page.evaluate(()=>({hits,framesLog,end:performance.now()-start,result:document.body.innerText}))
    console.log(log.hits,log.result)
    await page.waitForTimeout(2000)
    await page.locator('.sc-result-again').click()
    const again=await first()
    await page.waitForTimeout(900)
    await page.context().close()
    await page.video().saveAs(dir+'/baseline.webm')
    await page.video().delete()
    const frames=log.framesLog.filter(t=>t>=ready&&t<log.end)
    const fps=frames.length*1000/(log.end-ready)
    console.log({fps,again})
    fs.writeFileSync(dir+'/log.json',JSON.stringify({browser:browser.version(),size,settings,ready,again,fps,...log}))
    if(!log.hits.length) throw Error('未检测到大招伤害')
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
