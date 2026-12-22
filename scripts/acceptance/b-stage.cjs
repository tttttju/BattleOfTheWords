// NODE_PATH 指向本机 Playwright，离线验证构建产物。
const { chromium } = require('playwright')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const { pathToFileURL } = require('node:url')
const dir = '_reports/b-stage'
fs.mkdirSync(dir, { recursive: true })
const animals = fs.readFileSync('src/data/samples.ts','utf8').split("list('builtin-animals'")[1].split(']),')[0]
const words = Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => m.slice(1)))
async function run(browser, mode) {
  const page = await browser.newPage({viewport:{width:1280,height:720},hasTouch:true,offline:true})
  page.setDefaultTimeout(9000)
  const errors = []
  page.on('pageerror', e => { errors.push(e.message); console.error(e) })
  await page.addInitScript(() => localStorage.setItem('wordarena.settings.v1',JSON.stringify({
    chars:{p1:'volt',p2:'titan'},lastListId:'builtin-animals',muted:true,
    config:{maxHp:2000,timePerQuestion:0,mode:'en2zh',boostMultiplier:1,boostQuestions:0}
  })))
  const shot = name => page.screenshot({path:dir+'/'+mode+'-'+name+'.jpg',quality:90})
  await page.goto(pathToFileURL('dist/星火学院.html').href)
  await page.getByRole('button',{name:'开始对战'}).first().waitFor()
  await page.waitForTimeout(650)
  await page.getByRole('button',{name:'开始对战'}).first().tap()
  await page.waitForTimeout(600)
  await page.locator('.sc-sec-playmode').waitFor()
  await page.locator(mode==='duel'?'.sc-advanced':'.sc-sec-playmode .chip:last-child').tap()
  await page.waitForTimeout(300)
  await shot('setup')
  await page.locator('.sc-pick-heroes').tap()
  await page.waitForTimeout(300)
  await shot('heroes')
  await page.locator('.sc-to-rules').tap()
  await page.locator('.sc-fight-btn').tap()
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
  await page.waitForTimeout(400)
  async function answer(player, right = true) {
    const panel = page.locator('.bt-panel-'+player)
    await panel.locator('.bt-option:enabled').first().waitFor()
    const word = await panel.locator('.bt-prompt').textContent()
    const choices = await panel.locator('.bt-option-copy').allTextContents()
    assert.ok(words[word], word)
    await panel.locator('.bt-option').nth(choices.findIndex(v=>(v===words[word])===right)).tap()
  }
  if (mode==='duel') {
    for (let i=0;i<3;i++) { await answer('p1'); await answer('p2') }
    await page.waitForTimeout(900)
    await shot('skills')
    await page.locator('.bt-ward-p1').tap()
    await page.keyboard.press('o')
    await page.waitForTimeout(950)
    assert.match(await page.locator('.bt-talent-p1').textContent(), /守护/)
    assert.match(await page.locator('.bt-talent-p2').textContent(), /强化/)
    await shot('guard')
  } else {
    await shot('start')
    if (mode==='win') {
      await answer('p1'); await answer('p1'); await answer('p2')
      await page.waitForTimeout(950)
      await shot('shield')
      for (let i=0;i<5;i++) { await answer('p1'); await answer('p2') }
    } else {
      for(let i=0;i<7;i++) await answer(i%2?'p1':'p2',false)
    }
    await page.locator('.sc-result-again').waitFor()
    await shot('result')
    const result = await page.locator('.sc-result-big').textContent()
    assert.match(result,mode==='win'?/点亮/:/未完成/)
    await page.locator('.sc-result-again').tap()
    await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
    assert.match(await page.locator('.bt-stage-label').textContent(), /聚能 · 剩 18 题/)
  }
  assert.deepEqual(errors,[])
  console.log(mode, 'passed')
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH})
  try { for (const mode of ['duel','win','loss']) await run(browser,mode) }
  finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
