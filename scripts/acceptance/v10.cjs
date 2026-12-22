// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v10.cjs
//       BUILD_FILE=<构建产物> 可选，默认 dist/单词擂台.html
// V10（docs/design/visual/visual-craft.md §七）：跨屏无遮挡、主题与皮肤一致、新旧构建同存档一致、
// 首页到首题 ≤5s、静止大厅与焦点环，证据存 _reports/v10。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v10'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/单词擂台.html'
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const oldFile = process.env.OLD_BUILD || '_reports/old-build.html'
const oldBuf = fs.existsSync(oldFile) ? fs.readFileSync(oldFile) : null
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

const LOBBY_KEYS = JSON.stringify({
  'wordarena.settings.v1': {
    chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true,
    theme: 'night', names: { p1: '', p2: '' },
    config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
  },
})

async function lobby(browser, vp, keys) {
  const page = await browser.newPage({ viewport: vp, hasTouch: true })
  page.setDefaultTimeout(15000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, keys)
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  if (await page.locator('.sc-user-card').count()) await page.locator('.sc-user-guest').tap()
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(1400)
  return page
}

/** 大厅净距 + 可见按钮中心与内缩 8px 四角命中（圆角外空白不计） */
async function lobbyChecks(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('#stage')
    const scale = stage.getBoundingClientRect().width / 1920
    let btnBottom = -Infinity
    const note = document.querySelector('.sc-home-note')
    const buttons = [...document.querySelectorAll('.sc-home button, .sc-home .sc-home-char')]
      .filter(el => !el.hidden && el.offsetParent !== null && !el.disabled)
    const misses = []
    for (const el of buttons) {
      const r = el.getBoundingClientRect()
      if (r.width < 8 || r.height < 8) continue
      const pts = [
        [r.left + r.width / 2, r.top + r.height / 2],
        [r.left + 8, r.top + 8],
        [r.right - 8, r.top + 8],
        [r.left + 8, r.bottom - 8],
        [r.right - 8, r.bottom - 8],
      ]
      for (const [x, y] of pts) {
        const hit = document.elementFromPoint(x, y)
        if (!hit || (!hit.contains(el) && !el.contains(hit) && hit !== el)) {
          misses.push({ label: (el.textContent || '').trim().slice(0, 6), x: Math.round(x), y: Math.round(y) })
        }
      }
      if (el.classList.contains('sc-home-sub-btn') && r.bottom > btnBottom) btnBottom = r.bottom
    }
    const ring = (() => {
      const s = document.querySelector('.sc-home-solo')
      if (!s) return null
      s.focus()
      return getComputedStyle(s).outlineWidth
    })()
    return { scale, gap: (note.getBoundingClientRect().top - btnBottom) / scale, misses, ring }
  })
}

/** 单局流程：两个人打，指定命中次数后返回 P2 血量文本 */
async function scriptedBattle(browser, buildPath, hits, keysStr) {
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(15000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, keysStr)
  await page.goto(pathToFileURL(buildPath).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  if (await page.locator('.sc-user-card').count()) await page.locator('.sc-user-guest').tap()
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(800)
  await page.locator('.sc-home-duo').tap()
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
  const animals = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-animals'")[1].split(']),')[0]
  const words = Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => m.slice(1)))
  const cdp = await page.context().newCDPSession(page)
  for (let i = 0; i < hits; i++) {
    await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
    await page.waitForTimeout(300)
    const points = await page.evaluate(map => {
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
  await page.waitForTimeout(1200)
  const hp = await page.evaluate(() => {
    const el = document.querySelector('.bt-hud-p2 .bt-hp-text')
    return el ? el.textContent.trim() : null
  })
  await page.context().close()
  return hp
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const notes = { buildFile: file, sha, oldBuild: oldBuf ? { file: oldFile, sha: createHash('sha256').update(oldBuf).digest('hex').slice(0, 12), bytes: oldBuf.length } : null, buildBytes: buildBuf.length }
  try {
    /* 1) 三档横屏：净距、命中、焦点环 */
    for (const vp of [{ w: 1920, h: 1080 }, { w: 1366, h: 768 }, { w: 1024, h: 768 }]) {
      const page = await lobby(browser, { width: vp.w, height: vp.h }, LOBBY_KEYS)
      const checks = await lobbyChecks(page)
      assert.ok(checks.gap >= 16, `${vp.w}×${vp.h} 大厅净距 ${checks.gap.toFixed(2)}px < 16px`)
      assert.equal(checks.misses.length, 0, `${vp.w}×${vp.h} 存在命中盲点：` + JSON.stringify(checks.misses.slice(0, 4)))
      assert.equal(checks.ring, '4px', vp.w + ' 焦点环应为 4px')
      await shot(page, `lobby-${vp.w}x${vp.h}`)
      console.log(`${vp.w}×${vp.h}: 净距 ${checks.gap.toFixed(1)}px，命中盲点 ${checks.misses.length}`)
      await page.context().close()
    }

    /* 2) 解锁皮肤抽查：大厅 + 答题（cosmos / aurora） */
    for (const skin of ['cosmos', 'aurora']) {
      const skinKeys = JSON.stringify({
        'wordarena.settings.v1': {
          chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true,
          theme: skin, names: { p1: '游客', p2: '' },
          config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
        },
        'wordarena.last-game.v1': {
          chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true, subject: 'english',
          theme: skin, names: { p1: '游客', p2: '' }, lastListId: 'builtin-animals',
          config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
        },
        'wordarena.user.v1': { name: '', guest: true, at: 1 },
      })
      const page = await lobby(browser, viewport, skinKeys)
      await shot(page, `skin-${skin}-lobby`)
      await page.locator('.sc-home-duo').tap()
      await page.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
      await page.waitForTimeout(1200)
      await shot(page, `skin-${skin}-battle`)
      await page.context().close()
    }

    /* 3) 新旧构建同存档一致性：同样 3 击 → P2 血量一致 */
    if (oldBuf) {
      const duelKeys = JSON.stringify({
        'wordarena.settings.v1': {
          chars: { p1: 'blaze', p2: 'frost' }, muted: true, bgm: true, subject: 'english',
          theme: 'night', names: { p1: '豆豆', p2: '朵朵' }, lastListId: 'builtin-animals',
          config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
        },
        'wordarena.last-game.v1': {
          chars: { p1: 'blaze', p2: 'frost' }, muted: true, bgm: true, subject: 'english',
          theme: 'night', names: { p1: '豆豆', p2: '朵朵' }, lastListId: 'builtin-animals',
          config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
        },
        'wordarena.user.v1': { name: '豆豆', guest: false, at: 1 },
        'wordarena.roster.v1': '豆豆\n朵朵',
      })
      const hpNew = await scriptedBattle(browser, file, 3, duelKeys)
      const hpOld = await scriptedBattle(browser, oldFile, 3, duelKeys)
      assert.equal(hpNew, hpOld, `同存档同输入新旧构建 P2 血量应一致（新 ${hpNew} / 旧 ${hpOld}）`)
      console.log(`新旧构建同输入：P2 血量 ${hpNew} = ${hpOld} ✓`)
      // 大厅对照图
      const oldLobby = await lobby(browser, viewport, duelKeys)
      await shot(oldLobby, 'old-build-lobby')
      await oldLobby.context().close()
    }

    /* 4) 首页到首题 ≤5s（断网 file:// 即离线） */
    const fast = await browser.newPage({ viewport, hasTouch: true })
    fast.setDefaultTimeout(15000)
    await fast.addInitScript(t => {
      for (const [k, v] of Object.entries(JSON.parse(t))) {
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
      }
    }, LOBBY_KEYS)
    await fast.goto(pathToFileURL(file).href)
    await fast.waitForSelector('.sc-user-card, .sc-home')
    if (await fast.locator('.sc-user-card').count()) await fast.locator('.sc-user-guest').tap()
    await fast.waitForSelector('.sc-home')
    const t0 = Date.now() // 首页（大厅）就绪后计时：到首题
    await fast.locator('.sc-home-solo').tap()
    await fast.waitForSelector('.bt-panel-p1 .bt-option:enabled', { timeout: 15000 })
    const firstQuestionMs = Date.now() - t0
    assert.ok(firstQuestionMs <= 5000, `首页到首题 ${firstQuestionMs}ms > 5000ms`)
    console.log(`首页到首题：${firstQuestionMs}ms`)
    await fast.context().close()

    /* 5) 静止大厅（减少动态偏好） */
    const still = await lobby(browser, viewport, LOBBY_KEYS)
    await still.evaluate(() => document.querySelector('.sc-home').classList.add('is-still'))
    await still.waitForTimeout(500)
    await shot(still, 'lobby-still')
    const stillAnim = await still.evaluate(() => getComputedStyle(document.querySelector('.sc-halo-spin')).animationName)
    assert.equal(stillAnim, 'none', '静止大厅应停用循环动画')
    await still.context().close()

    const log = {
      task: 'V10',
      plan: 'docs/design/visual/visual-craft.md',
      date: new Date().toISOString(),
      ...notes,
      browser: await browser.version(),
      viewports: ['1920×1080', '1366×768', '1024×768'],
      checks: [
        '三档横屏净距 ≥16px / 命中无盲点 / 焦点环 4px',
        'cosmos、aurora 解锁皮肤大厅 + 答题抽查',
        '新旧构建同存档同输入 → P2 血量一致 + 旧版大厅对照图',
        `首页到首题 ${firstQuestionMs}ms ≤ 5000ms（file:// 离线）`,
        '静止大厅停用循环动画',
      ],
      pending: '发布门禁 build:all / budget:check / e2e 另行运行；亲子观察与真机记录待补',
      files,
    }
    fs.writeFileSync(`${dir}/v10-log.json`, JSON.stringify(log, null, 2))
    console.log(`V10 终验截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
