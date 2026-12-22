// 离线涂色册回归。外部 playwright-core 与 Chromium 的配置同 scripts/acceptance/v01.cjs。
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')
const fs = require('node:fs')

async function run() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/google-chrome' })
  try {
    const dir = '_reports/coloring'
    fs.mkdirSync(dir, { recursive: true })
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, hasTouch: true, offline: true })
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(6000)
    await page.addInitScript(() => {
      if (window !== top) return
      const settings = JSON.stringify({
        chars: { p1: 'blaze', p2: 'frost' }, muted: true, subject: 'english', lastListId: 'builtin-animals',
        config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
      })
      localStorage.setItem('wordarena.settings.v1', settings)
      localStorage.setItem('wordarena.last-game.v1', settings)
      localStorage.setItem('wordarena.collection.v1', JSON.stringify([
        { key: 'p1', heroes: { blaze: { xp: 95, original: true } } },
        { key: 'p2', heroes: { frost: { xp: 9 } } },
      ]))
    })
    await page.goto(pathToFileURL(process.argv[2] || 'dist/index.html').href)
    await page.waitForSelector('.sc-user-card, .sc-home')
    if (await page.locator('.sc-user-guest').count()) await page.tap('.sc-user-guest')
    await page.locator('.sc-home-sub-btn').filter({ hasText: '收藏室' }).tap()
    await page.screenshot({ path: dir + '/room.png' })
    await page.tap('.cl-color-open')
    await page.screenshot({ path: dir + '/book.png' })
    assert.equal(await page.locator('.color-row').count(), 5)
    await page.tap('.color-reference')
    await page.tap('.color-words')
    await page.screenshot({ path: dir + '/reference.png' })
    const download = page.waitForEvent('download')
    await page.tap('.color-save')
    const bytes = fs.readFileSync(await (await download).path())
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [2480, 3508])
    await page.evaluate(() => {
      const append = document.body.appendChild.bind(document.body)
      document.body.appendChild = node => {
        const result = append(node)
        if (node.tagName === 'IFRAME') node.contentWindow.print = () => { node.dataset.printed = 'true' }
        return result
      }
    })
    await page.tap('.color-set')
    await page.waitForSelector('iframe[data-printed]', { state: 'attached' })
    const printed = page.frameLocator('iframe[data-printed]')
    assert.equal(await printed.locator('section img').count(), 5)
    assert.equal(await printed.locator('strong').count(), 0)
    await page.keyboard.press('Escape')
    await page.locator('.cl-users button').nth(1).tap()
    await page.tap('.cl-color-open')
    await page.screenshot({ path: dir + '/lock.png' })
    assert.match(await page.innerText('.color-secret'), /再答对 1 题/)
    assert.equal(await page.locator('.color-save,.color-print,.color-set').count(), 0)
    await page.tap('.color-back')
    await page.locator('.cl-head').getByText('返回', { exact: true }).tap()
    // 右座从 9 点出发，完成一局后从战报直达新卡。
    await page.locator('.sc-home-duo').tap()
    await page.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
    const animals = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-animals'")[1].split(']),')[0]
    const words = Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => m.slice(1)))
    const cdp = await page.context().newCDPSession(page)
    for (let i = 0; i < 4; i++) {
      await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
      await page.waitForTimeout(300)
      const points = await page.evaluate(map => {
        const panel = document.querySelector('.bt-panel-p2')
        const prompt = panel.querySelector('.bt-prompt').textContent.trim()
        const options = [...panel.querySelectorAll('.bt-option')]
        const idx = [...panel.querySelectorAll('.bt-option-copy')].findIndex(e => e.textContent === map[prompt])
        const r = options[idx].getBoundingClientRect()
        return [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
      }, words)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await page.waitForSelector('.sc-result-foot', { timeout: 15000 })
    // 守护兽召唤与本局荣耀是独立高光页：跳过后检查新卡入口
    for (const label of ['跳过全部', '看战报']) {
      const btn = page.locator('button', { hasText: label })
      if (await btn.count()) {
        await btn.first().tap()
        await page.waitForTimeout(500)
      }
    }
    await page.screenshot({ path: dir + '/result.png' })
    await page.tap('.sc-score-p2 .cl-result')
    await page.waitForSelector('.color-save')
    assert.match(await page.innerText('.color-tools'), /你好，霜/)
    assert.equal(await page.locator('.color-row img').count(), 1)
    assert.deepEqual(errors, [])
    console.log('涂色册离线回归通过')
  } finally { await browser.close() }
}
run().catch(e => { console.error(e); process.exitCode = 1 })
