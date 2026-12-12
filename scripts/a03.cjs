// 离线动作回归。依赖外部 Playwright 和 Chromium，在 word-arena 根目录运行。
const { chromium } = require('playwright')
const { readFileSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const { resolve } = require('node:path')
const assert = require('node:assert/strict')
const reverse = process.argv.includes('--reverse')
const output = reverse ? '_reports/a05/reverse' : '_reports/a05'
const animals = readFileSync('src/data/samples.ts','utf8').split("list('builtin-animals'")[1].split(']),')[0]
const words = Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m=>m.slice(1)))
async function run() {
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({viewport:{width:1280,height:720},recordVideo:{dir:output,size:{width:1280,height:720}},offline:true,hasTouch:true})
    page.setDefaultTimeout(9000)
    const client = await page.context().newCDPSession(page)
    await page.addInitScript(reverse=>localStorage.setItem('wordarena.settings.v1',JSON.stringify({
      chars:reverse?{p1:'frost',p2:'blaze'}:{p1:'blaze',p2:'frost'},lastListId:'builtin-animals',
      config:{maxHp:2000,timePerQuestion:10,mode:'en2zh'}
    })),reverse)
    // A04 只观察，不替换音频输出或游戏时钟。
    await page.addInitScript(()=>{
      window.notes = []
      const create = AudioContext.prototype.createOscillator
      AudioContext.prototype.createOscillator = function() {
        const osc = create.call(this)
        const set = osc.frequency.setValueAtTime.bind(osc.frequency)
        osc.frequency.setValueAtTime = (freq,t)=>{
          window.notes.push(freq)
          return set(freq,t)
        }
        return osc
      }
    })
    await page.goto(pathToFileURL(resolve('docs/index.html')).href)
    for(const name of ['开始对战','开战']) await page.getByRole('button',{name}).first().tap()
    const shot = name=>page.screenshot({path:output+'/'+name+'.jpg',quality:90})
    const both = selector=>page.waitForFunction(s=>document.querySelectorAll(s).length===2,selector)
    const rest = ()=>both('.bt-star .bt-actor:not(.bt-attacking):not(.bt-hit):not(.bt-super-hit):not(.bt-casting):not(.bt-winner):not(.bt-loser)')
    async function answer(count) {
      await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
      if(count===2) await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
      await page.waitForTimeout(390)
      const touchPoints = await page.evaluate(({words,count})=>Array.from(document.querySelectorAll('.bt-question-panel')).slice(0,count).map(panel=>{
        const word = panel.querySelector('.bt-prompt').textContent
        const correct = [...panel.querySelectorAll('.bt-option-copy')].find(e=>e.textContent===words[word])
        const r = correct.parentElement.getBoundingClientRect()
        return {x:r.x+r.width/2,y:r.y+r.height/2}
      }),{words,count})
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints})
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    await page.waitForSelector('.bt-option:enabled')
    await page.evaluate(()=>{
      window.samples = []
      window.turns = []
      const panel = document.querySelector('.bt-panel-p1')
      const button = panel.querySelector('.bt-option')
      const fill = document.querySelector('.bt-hp-fill')
      const trail = document.querySelector('.bt-hp-trail')
      let start
      document.addEventListener('pointerdown',()=>{
        if(start || turns.length>=3) return
        start = performance.now()
        notes.length = 0
      },true)
      function frame(){
        const rect = panel.getBoundingClientRect()
        const right = document.querySelector('.bt-panel-p2').getBoundingClientRect()
        const elapsed = performance.now()-start
        if(start && !button.disabled && elapsed>50) {
          turns.push({ms:Math.round(elapsed),notes:notes.slice()})
          start = null
        }
        samples.push([rect.x+":"+right.x,rect.y+":"+right.y,trail.offsetWidth-fill.offsetWidth,
          document.querySelectorAll('.bt-energy-flight').length,
          panel.querySelector('.bt-timer-fill').style.width])
        if(turns.length<3) requestAnimationFrame(frame)
      }
      frame()
    })
    await answer(2)
    await both('.bt-attacking')
    await page.waitForTimeout(55)
    await shot('attack')
    await both('.bt-actor.bt-hit:not(.bt-attacking)')
    await page.waitForTimeout(85)
    await shot('hit')
    await rest()
    await answer(2)
    await answer(2)
    await both('.bt-charged')
    await rest()
    await page.waitForFunction(()=>window.turns.length===3)
    const report = await page.evaluate(()=>({
      times:turns.map(t=>t.ms),
      pitch:[523.25,587.33,659.25].map((freq,i)=>turns[i].notes.includes(freq)),
      positions:new Set(samples.map(s=>s.slice(0,2).join())).size,
      trail:Math.max(...samples.map(s=>s[2])),
      energy:Math.max(...samples.map(s=>s[3])),
      timerSteps:new Set(samples.map(s=>s[4])).size
    }))
    console.log(report)
    assert.equal(report.positions,1)
    assert.equal(report.energy,2)
    assert.ok(report.trail>0 && report.timerSteps>3)
    assert.ok(report.times.every(t=>t>=630 && t<850))
    assert.ok(report.pitch.every(Boolean))
    assert.equal(await page.locator('.bt-hp-trail').evaluateAll(els=>els.every(el=>
      el.style.width===el.parentElement.querySelector('.bt-hp-fill').style.width
    )),true)
    await shot('charged')
    await page.keyboard.press('w')
    await page.keyboard.press('p')
    await both('.bt-casting')
    await both('.bt-super-cutin')
    await page.waitForTimeout(560)
    const titles = await page.locator('.bt-super-cutin').evaluateAll(nodes=>nodes.map(el=>{
      const r=el.getBoundingClientRect()
      return {name:el.querySelector('strong').textContent,left:r.left,right:r.right}
    }))
    assert.deepEqual(titles.map(t=>t.name),reverse?['极光冰川','烈阳狮吼']:['烈阳狮吼','极光冰川'])
    assert.ok(titles[0].right<titles[1].left)
    await shot('duet')
    await both('.bt-super-hit:not(.bt-casting)')
    await rest()
    console.log('双方普攻、受击、满能量、同时大招与复位通过')
    const timer = () => page.locator('.bt-panel-p2 .bt-timer-fill').evaluate(el=>({
      at:performance.now(), width:parseFloat(el.style.width)
    }))
    const before = await timer()
    const hp = id=>page.locator('.bt-hud-'+id+' .bt-hp-text').evaluate(el=>parseInt(el.textContent))
    for(let i=0;i<11;i++){
      await answer(1)
      await page.waitForTimeout(670)
      if(i===1){
        const after = await timer()
        const elapsed = Math.round(after.at-before.at)
        const countdown = Math.round((before.width-after.width)*100)
        console.log({elapsed,countdown})
        assert.ok(Math.abs(elapsed-countdown)<100)
        assert.equal(await page.locator('.bt-energy-flight').count(),0)
      }
      if(await hp('p2')===1) break
    }
    assert.equal(await hp('p2'),1)
    await shot('guard')
    const remaining = await hp('p1')
    await page.keyboard.press('p')
    await page.waitForSelector('.bt-comeback')
    await page.waitForTimeout(175)
    await shot('counter')
    if(reverse) await page.keyboard.press('w')
    else await answer(1)
    await page.waitForSelector('.bt-winner')
    assert.equal(await hp('p1'),remaining-400)
    assert.equal(await page.locator('.bt-verdict').count(),1)
    assert.equal(await page.locator('.bt-signature,.bt-super-cutin,.bt-super-active').count(),0)
    await page.waitForTimeout(500)
    assert.equal(await page.locator('.bt-super-hit,.bt-super-damage').count(),0)
    console.log('护盾保留 1 血、400 反击、终局打断通过')
    assert.equal(await page.locator('.bt-winner').getAttribute('data-hero'),reverse?'frost':'blaze')
    await page.waitForSelector('.bt-loser')
    assert.equal(await page.locator('.bt-actor:is(.bt-attacking,.bt-casting,.bt-hit,.bt-super-hit,.bt-charged)').count(),0)
    assert.equal(await page.locator('.bt-super-button.bt-ready').count(),0)
    await shot('finish')
    await page.waitForSelector('.sc-star-result .sc-score-win')
    if(!reverse){
      await page.waitForTimeout(580)
      await shot('result')
    }
    assert.equal(await page.locator('.sc-score-win').count(),1)
    await page.locator('.sc-result-again').tap()
    assert.equal(await page.locator('.bt-signature,.bt-super-cutin,.bt-verdict,.sc-star-result').count(),0)
    await rest()
    await page.waitForSelector('.bt-option:enabled')
    assert.equal(await page.locator('.bt-actor.bt-charged').count(),0)
    assert.equal(await hp('p1'),2000)
    assert.equal(await hp('p2'),2000)
    await page.context().close()
    await page.video().saveAs(output+'/duel.webm')
    await page.video().delete()
    console.log('胜负、再战通过')
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
