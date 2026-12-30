// 先运行 node scripts/art/hero-review.mjs 和 node scripts/acceptance/k07-build.mjs，外部浏览器配置同 coloring.cjs。
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')

async function verify() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/google-chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, hasTouch: true, offline: true, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', e => { errors.push(e.message); console.error(e.stack) })
    page.setDefaultTimeout(4000)
    const tap = text => page.getByText(text, { exact: true }).last().tap()
    const check = async selector => {
      const bad = await page.locator(selector).evaluateAll(nodes => nodes.filter(n =>
        n.offsetWidth < 90 || n.offsetHeight < 90 || n.scrollWidth > n.clientWidth + 2 ||
        n.scrollHeight > n.clientHeight + 2).map(n => [n.innerText,n.offsetWidth,n.offsetHeight,n.scrollWidth,n.scrollHeight]))
      assert.deepEqual(bad, [])
    }
    await page.goto(pathToFileURL('_reports/hero-review/index.html').href)
    await page.selectOption('#group', { index: 1 })
    for (const [index, count] of [[0,168],[2,224]]) {
      await page.selectOption('#view', { index })
      const total = await page.locator('article img').evaluateAll(async imgs => {
        await Promise.all(imgs.map(img => img.decode()))
        return new Set(imgs.map(img => img.src)).size
      })
      assert.equal(total, count)
      if (!index) await page.screenshot({ path: '_reports/hero-review/k06.png', fullPage: true })
    }
    await page.addInitScript(clip => {
      localStorage.setItem('wordarena.settings.v1', JSON.stringify({
        chars: { p1: 'tuantuan', p2: 'otter' }, muted: false, charVoice: true,
      }))
      window.namesPlayed = 0
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        if (this.src.endsWith(clip)) window.namesPlayed++
        return play.call(this)
      }
    }, readFileSync('src/assets/char-voice/tuantuan-name.mp3').toString('base64'))
    await page.goto(pathToFileURL('dist-k07/index.html').href)
    await page.waitForSelector('.sc-user-card, .sc-home')
    if (await page.locator('.sc-user-guest').count()) await page.tap('.sc-user-guest')
    await tap('收藏室')
    await page.locator('.cl-series').press('Enter')
    const menu = page.locator('.cl-series-list button')
    assert.equal(await menu.count(), 21)
    await check('.cl-series-list button')
    const order = (await menu.allTextContents()).slice(3)
    for (let i = 0; i < order.length; i++) {
      await menu.nth(i + 3).tap()
      assert.ok((await page.locator('.cl-series').innerText()).includes(order[i]))
      assert.equal(await page.locator('.cl-hero').count(), 4)
      if (i < order.length - 1) {
        if (!i) await page.waitForTimeout(270) // 同组返回时保留原按钮的 250ms 防连点
        await page.tap('.cl-series')
      }
    }
    await page.getByLabel('下一组英雄').tap()
    await page.getByLabel('上一组英雄').tap()
    assert.deepEqual(errors, [])
    await page.tap('.gg-open')
    const selected = page.locator('.gg-panel .gg-series.gg-on')
    assert.equal(await selected.innerText(), order[17])
    const saved = () => page.evaluate(() => localStorage.getItem('wordarena.unlocks.v1'))
    const before = await saved()
    await tap('免费练习')
    await page.locator('.gg-panel .gg-row:last-child button').first().tap()
    await tap('结束练习')
    assert.equal(await saved(), before)
    const seen = []
    for (let i = 0; i < 4; i++) {
      await tap('下一页')
      const teams = page.locator('.gg-panel .gg-series')
      for (let j = 0; j < await teams.count(); j++) {
        await teams.nth(j).tap()
        seen.push(await selected.innerText())
        await check('.gg-panel button')
        assert.equal(await page.locator('.gg-card').count(), 4)
      }
    }
    assert.deepEqual(seen, order)
    await tap('下一页')
    const plays = () => page.evaluate(() => window.namesPlayed)
    const quiet = await plays()
    await tap('下一页')
    await tap('上一页')
    assert.equal(await plays(), quiet)
    await tap('听名字')
    assert.ok(await plays() > quiet)
    await page.locator('.gg-panel button').first().tap()
    await page.tap('.cl-head-left > button')
    await tap('选题·选角色')
    if (!await page.locator('.sc-char-row-guardians').count()) await tap('传说守护者')
    const sides = page.locator('.sc-char-row-guardians')
    const side = i => sides.nth(i)
    assert.equal(await side(0).locator('.gg-on').textContent(), order[0])
    assert.equal(await side(1).locator('.gg-on').textContent(), order[6])
    const setupOrder = []
    for (let i = 0; i < 4; i++) {
      setupOrder.push(...await side(0).locator('.gg-series').allTextContents())
      await check('.sc-char-row-guardians button')
      await side(0).getByLabel('下页系列').tap()
    }
    assert.deepEqual(setupOrder, order)
    assert.equal(await side(1).locator('.gg-on').textContent(), order[6])
    await side(1).getByLabel('上页系列').tap()
    await side(0).getByLabel('上页系列').tap()
    await check('.sc-char-row-guardians button')
    assert.equal(await side(1).locator('.gg-series').count(), 5)
    await page.evaluate(() => sessionStorage.setItem('k07-open','yes'))
    for (const i of [0,1]) {
      await side(i).locator('.gg-series').last().tap()
      await page.locator('.gg-card').last().tap()
      await tap('课堂体验')
    }
    for (const i of [0,1]) {
      await side(i).locator('.gg-on').tap()
      assert.equal(await selected.innerText(), order[i ? 4 : 17])
      await page.locator('.gg-panel button').first().tap()
    }
    assert.deepEqual(errors, [])
    console.log('100 位 / 18 组，系列顺序、练习、双侧选人、课堂体验和返回定位通过')
  } finally { await browser.close() }
}
verify().catch(e => { console.error(e); process.exitCode = 1 })
