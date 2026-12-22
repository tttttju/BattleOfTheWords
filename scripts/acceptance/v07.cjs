// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v07.cjs
//       BUILD_FILE=<构建产物> 可选，默认 dist/星火学院.html
// V07（docs/design/visual/visual-craft.md §四）：学院图形与玩家名册——
// 学院印记（星 + 弧 + 书页）、推荐/达标统一笔画标记、名册首字印记与勾形选中、
// 英文副标对照样、VS 短弧刻线对照样、结算胜者徽章与合作双星。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v07'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/星火学院.html'
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const shaFull = createHash('sha256').update(buildBuf).digest('hex')
const viewport = { width: 1920, height: 1080 }
const files = []

async function shot(page, name, clip) {
  const path = `${dir}/${name}.jpg`
  await page.screenshot({ path, quality: 92, clip: clip ?? undefined })
  files.push(name + '.jpg')
}
function clipOf(box, pad) {
  const x = Math.max(0, box.x - pad)
  const y = Math.max(0, box.y - pad)
  return { x, y, width: Math.min(1920 - x, box.width + pad * 2), height: Math.min(1080 - y, box.height + pad * 2) }
}

function baseKeys(theme) {
  const settings = {
    chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true, subject: 'english',
    theme: theme || 'night', names: { p1: '豆豆', p2: '' },
    lastListId: 'builtin-animals',
    config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
  }
  return { 'wordarena.settings.v1': settings, 'wordarena.last-game.v1': settings }
}

async function open(browser, extraKeys, wide) {
  const page = await browser.newPage({ viewport: wide ? { width: 960, height: 540 } : viewport, hasTouch: true })
  page.setDefaultTimeout(12000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, JSON.stringify({ ...baseKeys(), ...extraKeys }))
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  if (await page.locator('.sc-user-card').count()) await page.locator('.sc-user-guest').tap()
  await page.waitForSelector('.sc-home, .sc-user-card')
  await page.waitForTimeout(1200)
  return page
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    /* 1) 名册：空名单（简化印记 + 新提示）、输入后、切换返回（首字印记 + 勾形选中） */
    const empty = await browser.newPage({ viewport, hasTouch: true })
    empty.setDefaultTimeout(12000)
    await empty.addInitScript(t => {
      localStorage.setItem('wordarena.settings.v1', JSON.stringify({ chars: { p1: 'blaze', p2: 'frost' }, muted: false, theme: 'night' }))
    }, null)
    await empty.goto(pathToFileURL(file).href)
    await empty.waitForSelector('.sc-user-card')
    await empty.waitForTimeout(700)
    const emptyInfo = await empty.evaluate(() => {
      const crest = document.querySelector('.sc-user-crest svg')
      const simple = document.querySelector('.sc-user-empty svg')
      return {
        crestPx: crest ? crest.getAttribute('width') : null,
        simplePx: simple ? simple.getAttribute('width') : null,
        simpleArcs: simple ? simple.innerHTML.includes('14.6-7.4') : false,
        text: (document.querySelector('.sc-user-empty span') || {}).textContent || '',
      }
    })
    assert.equal(emptyInfo.crestPx, '80', '标题印记应为 80px')
    assert.equal(emptyInfo.simplePx, '28', '空名单应使用印记简化版（32px 以下只保留星与书页）')
    assert.ok(!emptyInfo.simpleArcs, '简化版不应含短弧（只保留星与书页）')
    assert.ok(emptyInfo.text.includes('写下名字'), '空名单提示应为简短文案')
    await shot(empty, 'user-empty')
    await empty.context().close()

    const rosterKeys = {
      'wordarena.user.v1': { name: '豆豆', guest: false, at: 1 },
      'wordarena.roster.v1': '豆豆\n朵朵\n王小明同学',
    }
    const switching = await open(browser, rosterKeys)
    await switching.locator('.sc-user-entry').tap()
    await switching.waitForSelector('.sc-user-card')
    await switching.waitForTimeout(700)
    const rosterInfo = await switching.evaluate(() => {
      const initial = document.querySelector('.sc-user-initial')
      const cur = document.querySelector('.sc-user-name.is-current')
      return {
        initialText: initial ? initial.textContent : '',
        initials: document.querySelectorAll('.sc-user-initial').length,
        check: cur ? getComputedStyle(cur, '::before').content : '',
      }
    })
    assert.equal(rosterInfo.initials, 3, '每个名字前应有首字印记')
    assert.equal(rosterInfo.initialText, '豆', '印记取名字首字')
    assert.equal(rosterInfo.check, '"✓ "', '当前玩家应有勾形与文字')
    await shot(switching, 'user-switching')
    await switching.locator('.sc-user-input').fill('小火苗')
    await switching.waitForTimeout(300)
    await shot(switching, 'user-typed')
    await switching.context().close()

    /* 2) 大厅：推荐标记统一笔画 + 英文副标对照样 */
    const home = await open(browser, rosterKeys)
    const tagIcon = await home.evaluate(() => !!document.querySelector('.sc-home-today-tag svg'))
    assert.ok(tagIcon, '推荐标记应为统一笔画的图形标记')
    await shot(home, 'home')
    await shot(home, 'home-title', clipOf(await home.locator('.sc-home-center').boundingBox().then(b => ({ ...b, height: 300 })), 20))
    const enBox = () => home.locator('.sc-logo-en').boundingBox()
    await shot(home, 'home-en-base', clipOf(await enBox(), 40))
    await home.evaluate(() => document.querySelector('.sc-home').classList.add('v7-en'))
    await home.waitForTimeout(250)
    await shot(home, 'home-en-v7', clipOf(await enBox(), 40))
    await home.evaluate(() => document.querySelector('.sc-home').classList.remove('v7-en'))
    await home.context().close()

    /* 3) 对战：VS 外框短弧刻线对照 */
    const battle = await open(browser, rosterKeys)
    await battle.locator('.sc-home-duo').tap()
    await battle.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
    await battle.waitForTimeout(1200) // 等开场 VS 动画落定
    const vsBox = () => battle.locator('.bt-vs').boundingBox()
    await shot(battle, 'vs-base', clipOf(await vsBox(), 36))
    await battle.evaluate(() => document.documentElement.classList.add('v7-vs'))
    await battle.waitForTimeout(250)
    await shot(battle, 'vs-v7', clipOf(await vsBox(), 36))
    await battle.evaluate(() => document.documentElement.classList.remove('v7-vs'))
    await battle.context().close()

    /* 4) 结算：胜者徽章（星与弧） */
    const win = await open(browser, rosterKeys)
    await win.locator('.sc-home-duo').tap()
    await win.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
    const animals = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-animals'")[1].split(']),')[0]
    const words = Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => m.slice(1)))
    const cdp = await win.context().newCDPSession(win)
    for (let i = 0; i < 4; i++) {
      await win.waitForSelector('.bt-panel-p1 .bt-option:enabled')
      await win.waitForTimeout(300)
      const points = await win.evaluate(map => {
        const panel = document.querySelector('.bt-panel-p1')
        const prompt = panel.querySelector('.bt-prompt').textContent.trim()
        const options = [...panel.querySelectorAll('.bt-option')]
        const idx = [...panel.querySelectorAll('.bt-option-copy')].findIndex(e => e.textContent === map[prompt])
        const r = options[idx].getBoundingClientRect()
        return [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
      }, words)
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await win.waitForSelector('.sc-result-foot', { timeout: 15000 })
    // 守护兽召唤与本局荣耀是独立高光页：依次跳过，再拍胜者徽章
    for (const label of ['跳过全部', '看战报']) {
      const btn = win.locator('button', { hasText: label })
      if (await btn.count()) {
        await btn.first().tap()
        await win.waitForTimeout(500)
      }
    }
    const badge = await win.evaluate(() => {
      const b = document.querySelector('.sc-win-badge svg')
      return b ? { arcs: b.innerHTML.includes('14.6-7.4'), w: b.getAttribute('width') } : null
    })
    assert.ok(badge && badge.arcs && badge.w === '34', '胜者徽章应使用星与弧印记')
    await shot(win, 'result-win-badge', clipOf(await win.locator('.sc-score-card.sc-score-win').boundingBox(), 28))
    await win.context().close()

    /* 5) 合作结算：双星（合作通关真实对局） */
    const coop = await open(browser, rosterKeys)
    const coopCdp = await coop.context().newCDPSession(coop)
    await coop.locator('.sc-home-sub-btn', { hasText: '双人合作' }).first().tap()
    await coop.waitForTimeout(800)
    const fight = coop.locator('.sc-fight-btn')
    if (await fight.count()) await fight.tap()
    await coop.waitForSelector('.bt-panel-p1 .bt-option:enabled', { timeout: 20000 })
    for (let i = 0; i < 16; i++) {
      if (await coop.locator('.sc-result-foot').count()) break
      await coop.waitForSelector('.bt-panel-p1 .bt-option:enabled', { timeout: 15000 }).catch(() => {})
      if (await coop.locator('.sc-result-foot').count()) break
      await coop.waitForTimeout(300)
      const points = await coop.evaluate(map => {
        const panel = document.querySelector('.bt-panel-p1')
        if (!panel) return []
        const prompt = panel.querySelector('.bt-prompt').textContent.trim()
        const options = [...panel.querySelectorAll('.bt-option')]
        const idx = [...panel.querySelectorAll('.bt-option-copy')].findIndex(e => e.textContent === map[prompt])
        if (idx < 0) return []
        const r = options[idx].getBoundingClientRect()
        return [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
      }, words)
      if (!points.length) break
      await coopCdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
      await coopCdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await coop.waitForSelector('.sc-result-foot', { timeout: 20000 })
    // 解锁/召唤高光页依次跳过，回到平静结算
    for (let r = 0; r < 5; r++) {
      if (!await coop.locator('.gg-btn, .gg-summon').count()) break
      for (const label of ['跳过全部', '看战报', '看积分', '返回大厅']) {
        const btn = coop.locator('button', { hasText: label })
        if (await btn.count()) {
          await btn.first().tap()
          await coop.waitForTimeout(500)
        }
      }
    }
    const stars = await coop.evaluate(() => document.querySelectorAll('.sc-coop-stars svg').length)
    assert.equal(stars, 2, '合作通关应展示双星')
    await shot(coop, 'result-coop')
    await coop.context().close()

    const log = {
      task: 'V07',
      plan: 'docs/design/visual/visual-craft.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes: buildBuf.length,
      browser: await browser.version(),
      viewport,
      checks: [
        '学院印记 80px / 空态简化版 44px（无弧）与新空名单文案',
        '名册首字印记、当前玩家勾形 + 文字',
        '推荐/达标统一笔画图形标记',
        '英文副标 v7-en 与 VS 短弧 v7-vs 对照样（默认不生效）',
        '结算胜者徽章星与弧、合作双星（真实通关）',
      ],
      pending: 'v7-en / v7-vs 对照的取舍与亲子偏好记录待 V10',
      files,
    }
    fs.writeFileSync(`${dir}/v07-log.json`, JSON.stringify(log, null, 2))
    console.log(`V07 验收截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
