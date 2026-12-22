// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v04.cjs
// V04（docs/design/visual/visual-refinement.md §3.3 / §3.4）：验收名册、设置、结算与共享弹窗——
// 平面学院印记、细线分隔、游客描边、选中项勾形边线、结算只突出再来一局、家长验证弹窗。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v04'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/星火学院.html' // 可指向任意待测构建产物
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const shaFull = createHash('sha256').update(buildBuf).digest('hex')
const buildBytes = buildBuf.length
const viewport = { width: 1920, height: 1080 }
const files = []

/** 等元素可见、入场动画结束：连续两帧位置尺寸稳定且透明度为 1（减少动态效果时直接满足） */
async function waitStable(page, sel) {
  await page.waitForSelector(sel, { state: 'visible' })
  await page.evaluate(sel => new Promise(resolve => {
    const el = document.querySelector(sel)
    if (!el) return resolve()
    let last = null
    let stable = 0
    const tick = () => {
      const r = el.getBoundingClientRect()
      const cur = JSON.stringify([r.x, r.y, r.width, r.height])
      const op = getComputedStyle(el).opacity
      stable = last === cur && op === '1' ? stable + 1 : 0
      last = cur
      if (stable >= 2) resolve()
      else requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }), sel)
}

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
  return {
    'wordarena.settings.v1': settings,
    'wordarena.last-game.v1': settings, // 快速开局沿用这份快照（词表与规则）
  }
}

async function open(browser, extraKeys) {
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(12000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, JSON.stringify({ ...baseKeys(), ...extraKeys }))
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  return page
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    /* 1) 名册：空名单（突出输入与游客入口） */
    const empty = await open(browser)
    await empty.waitForSelector('.sc-user-card')
    await waitStable(empty, '.sc-user-card')
    assert.equal(await empty.locator('.sc-user-guest').evaluate(e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', '游客入口应为描边按钮')
    assert.ok(await empty.locator('.sc-user-confirm').isDisabled(), '空名字时确认应禁用')
    await shot(empty, 'user-empty')
    await shot(empty, 'user-empty-bottom', clipOf(await empty.locator('.sc-user-new').boundingBox().then(b => ({ ...b, height: b.height + 180 })), 28))
    await empty.context().close()

    /* 2) 名册：已有名单与切换返回 */
    const rosterKeys = {
      'wordarena.user.v1': { name: '豆豆', guest: false, at: 1 },
      'wordarena.roster.v1': '豆豆\n朵朵',
    }
    const withRoster = await open(browser, rosterKeys)
    await withRoster.waitForSelector('.sc-home')
    await withRoster.waitForTimeout(1200)
    await withRoster.locator('.sc-user-entry').tap() // 切换玩家
    await withRoster.waitForSelector('.sc-user-card')
    await waitStable(withRoster, '.sc-user-card')
    await withRoster.waitForTimeout(500) // 等弹窗动画结束再拍
    await shot(withRoster, 'user-switching')
    await withRoster.context().close()

    /* 3) 名册：输入有效名字后（确认主色 + 游客描边，两个位置固定） */
    const typing = await open(browser)
    await typing.waitForSelector('.sc-user-card')
    await waitStable(typing, '.sc-user-card')
    await typing.locator('.sc-user-input').fill('小火苗')
    assert.ok(await typing.locator('.sc-user-confirm').isEnabled(), '输入名字后确认应可用')
    await shot(typing, 'user-typed')
    await typing.context().close()

    /* 4) 设置：选题·选角色（选中项勾形边线，底部只突出开战） */
    const setupPage = await open(browser, rosterKeys)
    await setupPage.waitForSelector('.sc-home')
    await setupPage.waitForTimeout(1200)
    await setupPage.locator('.sc-home-sub-btn', { hasText: '选题' }).first().tap()
    await setupPage.waitForTimeout(800)
    const check = await setupPage.evaluate(() => {
      const chip = document.querySelector('.sc-setup .chip.on')
      return chip ? getComputedStyle(chip, '::before').content : 'no-on-chip'
    })
    assert.equal(check, '"✓ "', '选中项应有勾形标记')
    const fightBg = await setupPage.evaluate(() => getComputedStyle(document.querySelector('.sc-fight-btn')).backgroundColor)
    assert.equal(fightBg, 'rgb(217, 182, 115)', '开战按钮应为唯一哑光主色')
    await shot(setupPage, 'setup')
    await setupPage.context().close()

    /* 5) 结算：获胜（只突出再来一局，错题再练降为次按钮） */
    const battle = await open(browser, rosterKeys)
    await battle.waitForSelector('.sc-home')
    await battle.waitForTimeout(800)
    await battle.locator('.sc-home-duo').tap()
    await battle.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
    // 快速开局词表可能是内置动物表或一年级目录：把两份真实数据都求值合并
    const { build } = require('esbuild')
    const built = await build({ entryPoints: ['src/data/cambridge.ts'], bundle: true, format: 'cjs', platform: 'node', write: false })
    const mod = { exports: {} }
    new Function('module', 'exports', built.outputFiles[0].text)(mod, mod.exports, require)
    const words = {}
    for (const topicDef of mod.exports.CAMBRIDGE_LEVELS[0].topics) {
      for (const w of topicDef.words) if (!words[w.en]) words[w.en] = w.zh
    }
    const animals = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-animals'")[1].split(']),')[0]
    for (const m of animals.matchAll(/\['([^']+)', '([^']+)'\]/g)) words[m[1]] = m[2]
    const cdp = await battle.context().newCDPSession(battle)
    for (let i = 0; i < 5; i++) {
      await battle.waitForSelector('.bt-panel-p1 .bt-option:enabled')
      await battle.waitForTimeout(300)
      const points = await battle.evaluate(({ map, wrong }) => {
        const panel = document.querySelector('.bt-panel-p1')
        const prompt = panel.querySelector('.bt-prompt').textContent.trim()
        const options = [...panel.querySelectorAll('.bt-option')]
        const copies = [...panel.querySelectorAll('.bt-option-copy')].map(e => e.textContent)
        const idx = wrong
          ? copies.findIndex(t => t !== map[prompt])
          : copies.findIndex(t => t === map[prompt])
        const r = options[idx].getBoundingClientRect()
        return [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
      }, { map: words, wrong: i === 0 }) // 先答错 1 题生成错词，再连对 4 题终结
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await battle.waitForSelector('.sc-result-foot', { timeout: 15000 })
    // 守护兽召唤与本局荣耀是独立高光页：依次跳过，回到平静的结算底栏
    for (const label of ['跳过全部', '看战报']) {
      const btn = battle.locator('button', { hasText: label })
      if (await btn.count()) {
        await btn.first().tap()
        await battle.waitForTimeout(500)
      }
    }
    const againBg = await battle.evaluate(() => getComputedStyle(document.querySelector('.sc-result-again')).backgroundColor)
    assert.equal(againBg, 'rgb(217, 182, 115)', '再来一局应为唯一哑光主色')
    const reviewBg = await battle.evaluate(() => getComputedStyle([...document.querySelectorAll('.sc-result-foot .btn')].find(b => b.textContent.includes('再练'))).backgroundColor)
    assert.equal(reviewBg, 'rgb(27, 43, 89)', '错题再练应为安静次级底色')
    await shot(battle, 'result-win')
    await shot(battle, 'result-foot', clipOf(await battle.locator('.sc-result-foot').boundingBox(), 28))
    await battle.context().close()

    /* 6) 共享弹窗：家长验证（只强调当前确认动作） */
    const gate = await open(browser, rosterKeys)
    await gate.waitForSelector('.sc-home')
    await gate.waitForTimeout(1200)
    await gate.locator('.sc-parent-entry').tap()
    await gate.waitForSelector('.sc-pt-modal')
    await gate.waitForTimeout(500) // 等弹窗动画结束再拍
    await shot(gate, 'modal-parent-gate')
    await gate.context().close()

    const log = {
      task: 'V04',
      plan: 'docs/design/visual/visual-refinement.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes,
      browser: await browser.version(),
      viewport,
      checks: [
        '名册空名单/输入后/切换返回（真实名单存档）',
        '设置页选中项勾形标记与唯一主色开战',
        '结算获胜：再来一局唯一主色、错题再练次级',
        '家长验证弹窗',
      ],
      pending: '平局/错题再练弹窗/引导遮罩/休息锁截图、亲子 5 组观察与真机回归待补',
      files,
    }
    fs.writeFileSync(`${dir}/v04-log.json`, JSON.stringify(log, null, 2))
    console.log(`V04 验收截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
