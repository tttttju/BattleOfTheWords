// 在 word-arena 运行，需外部 Playwright、Chromium 与 FFmpeg。
const {chromium}=require('playwright')
const fs=require('node:fs')
const {execFileSync}=require('node:child_process')
const {createHash}=require('node:crypto')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const dir='_reports/a06'
fs.mkdirSync(dir,{recursive:true})
const old=execFileSync('git',['show','7d0004f:docs/index.html'],{maxBuffer:32*1024*1024})
const hash=data=>createHash('sha256').update(data).digest('hex')
assert.equal(hash(old),'60196b5e0074ba7e864da678858a735e5ea1043991af2a1cfced1485e09d31fe')
fs.writeFileSync(dir+'/old.html',old)
const animals=fs.readFileSync('src/data/samples.ts','utf8').split("list('builtin-animals'")[1].split(']),')[0]
const words=Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m=>m.slice(1)))
const size={width:1280,height:720}
async function measure(browser,version,round){
  const name=version+round
  const file=version==='old'?dir+'/old.html':'docs/index.html'
  const page=await browser.newPage({viewport:size,recordVideo:{dir,size},hasTouch:true,offline:true})
  page.setDefaultTimeout(9500)
  const client=await page.context().newCDPSession(page)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>{
    localStorage.setItem('wordarena.settings.v1',JSON.stringify({
      chars:{p1:'blaze',p2:'frost'},lastListId:'builtin-animals',muted:false,bgm:true,
      config:{maxHp:2000,timePerQuestion:10,mode:'en2zh'}
    }))
  })
  await page.goto(pathToFileURL(file).href)
  const click=name=>page.getByRole('button',{name}).first().tap()
  await page.waitForTimeout(1000)
  const start=await page.evaluate(()=>performance.now())
  await click('开始对战')
  await page.waitForTimeout(800)
  await click('开战')
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
  const ready=await page.evaluate(()=>performance.now())-start
  assert.equal(await page.locator('.bt-star').count(),version==='new'?1:0)
  const shot=label=>page.screenshot({path:dir+'/'+name+'-'+label+'.jpg',quality:92})
  await page.waitForTimeout(450)
  await shot('ready')
  const bounds=await page.evaluate(()=>{
    const dims=sel=>{
      const el=document.querySelector(sel)
      return [el.offsetWidth,el.offsetHeight,parseFloat(getComputedStyle(el).fontSize)]
    }
    window.trace={frames:[],latencies:[],miss:0,overflow:0}
    const panels=[...document.querySelectorAll('.bt-question-panel')]
    const origin=panels.map(p=>p.getBoundingClientRect())
    document.addEventListener('pointerdown',e=>{
      const key=e.target.closest('.bt-option')
      if(!key)return
      const t=performance.now()
      requestAnimationFrame(()=>{
        if(!key.classList.contains('bt-correct'))trace.miss++
        trace.latencies.push(performance.now()-t)
      })
    },true)
    function sample(t){
      const shift=Math.max(...panels.map((panel,i)=>{
        const r=panel.getBoundingClientRect()
        return Math.hypot(r.x-origin[i].x,r.y-origin[i].y)
      }))
      trace.frames.push([t,shift,document.querySelectorAll('.bt-signature').length])
      if(!document.querySelector('.bt-winner'))requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
    return ['.bt-pause','.bt-speak-btn','.bt-option','.bt-hp-text','.bt-option-copy'].map(dims)
  })
  async function answer(both){
    await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
    await page.waitForTimeout(390)
    const touchPoints=await page.evaluate(({words,both})=>{
      return [...document.querySelectorAll('.bt-question-panel')].slice(both?0:1).map(panel=>{
        const word=panel.querySelector('.bt-prompt').textContent
        for(const el of panel.querySelectorAll('.bt-prompt,.bt-option-copy')){
          if(el.scrollWidth>el.clientWidth||el.scrollHeight>el.clientHeight)trace.overflow++
        }
        const key=[...panel.querySelectorAll('.bt-option-copy')].find(e=>e.textContent===words[word])
        const r=key.parentElement.getBoundingClientRect()
        return {x:r.x+r.width/2,y:r.y+r.height/2}
      })
    },{words,both})
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }
  for(let i=0;i<3;i++)await answer(true)
  await page.waitForTimeout(780)
  await page.keyboard.press('w')
  await page.keyboard.press('p')
  await page.waitForTimeout(580)
  await shot('duet')
  await page.waitForTimeout(1600)
  // 1230 血，六击触发护盾，第七击结束。
  for(let i=0;i<7;i++)await answer(false)
  await page.waitForSelector('.bt-winner.bt-p2')
  await page.waitForSelector('.sc-score-p2.sc-score-win')
  await page.waitForTimeout(600)
  await shot('result')
  const log=await page.evaluate(()=>trace)
  await page.locator('.sc-result-again').tap()
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
  assert.deepEqual(await page.locator('.bt-hp-text').allTextContents(),['2000 / 2000','2000 / 2000'])
  assert.deepEqual(errors,[])
  await page.context().close()
  await page.video().saveAs(dir+'/'+name+'.webm')
  await page.video().delete()
  const frames=log.frames
  const fps=a=>(a.length-1)*1000/(a.at(-1)[0]-a[0][0])
  const p95=a=>a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1]
  const dual=frames.filter(f=>f[2]===2)
  assert.ok(dual.length>1)
  assert.equal(log.latencies.length,13)
  assert.equal(bounds[4][2],44,'动物词表短选项应保持 44px')
  const result={name,browser:browser.version(),sha:hash(fs.readFileSync(file)),ready,bounds,
    fps:fps(frames),dual:fps(dual),maxShift:Math.max(...frames.map(f=>f[1])),
    frameP95:p95(frames.slice(1).map((f,i)=>f[0]-frames[i][0])),
    feedbackP95:p95(log.latencies.slice()),miss:log.miss,overflow:log.overflow}
  console.log(result)
  fs.writeFileSync(dir+'/'+name+'.json',JSON.stringify({result,...log}))
}
async function run(){
  const browser=await chromium.launch()
  try{
    for(const [v,r] of [['old',1],['new',1],['new',2],['old',2]])await measure(browser,v,r)
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
