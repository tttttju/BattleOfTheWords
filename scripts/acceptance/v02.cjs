// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v02.cjs
// V02（docs/design/visual/visual-refinement.md §4）：验收转正后的公共按钮与大厅样式——
// 三主题、动态入口（可复习 / 完成）、按压、焦点、禁用与解锁皮肤抽查。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v02'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/星火学院.html' // 可指向任意待测构建产物
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const shaFull = createHash('sha256').update(buildBuf).digest('hex')
const buildBytes = buildBuf.length
const FAULT = process.env.FAULT || '' // overlap：注入旧重叠布局，验收脚本应报错
const viewport = { width: 1920, height: 1080 }
const themes = ['night', 'academy', 'sunset']
const actionFace = { night: 'rgb(217, 182, 115)', academy: 'rgb(36, 94, 80)', sunset: 'rgb(230, 184, 121)' }
const crops = [
  { key: 'today', sel: '.sc-home-today', pad: 28 },
  { key: 'quick', sel: '.sc-home-quick-row', pad: 28 },
  { key: 'title', sel: '.sc-logo-zh', pad: 56 },
  { key: 'sub', sel: '.sc-home-sub-row', pad: 28 },
  { key: 'tools', sel: '.sc-home-tools', pad: 28 },
]
const files = []

async function shot(page, name, clip) {
  const path = `${dir}/${name}.jpg`
  await page.screenshot({ path, quality: 92, clip: clip ?? undefined })
  files.push(name + '.jpg')
}

function clipOf(box, pad) {
  const x = Math.max(0, box.x - pad)
  const y = Math.max(0, box.y - pad)
  return {
    x,
    y,
    width: Math.min(1920 - x, box.width + pad * 2),
    height: Math.min(1080 - y, box.height + pad * 2),
  }
}

async function enterLobby(browser, theme, extraKeys) {
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(12000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, JSON.stringify({
    'wordarena.settings.v1': {
      chars: { p1: 'blaze', p2: 'frost' }, lastListId: 'builtin-animals', muted: false, bgm: true,
      theme, names: { p1: '豆豆', p2: '' },
      config: { maxHp: 2000, timePerQuestion: 10, mode: 'en2zh' },
      ...extraKeys?.settings,
    },
    ...extraKeys,
  }))
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  if (await page.locator('.sc-user-card').count()) {
    await page.locator('.sc-user-guest').tap()
  }
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(1500)
  if (process.env.FAULT === 'overlap') {
    // 故障注入：恢复旧重叠布局，净距断言必须失败
    await page.addStyleTag({ content: '.sc-home-actions{margin-top:32px!important}.sc-logo-zh{height:186px!important}.sc-logo-en{margin-top:8px!important}' })
    await page.waitForTimeout(200)
  }
  return page
}

/** 大厅末排可见按钮最下缘与提示上缘的逻辑净距（按舞台缩放折算） */
async function lobbyGap(page) {
  return page.evaluate(() => {
    const stage = document.querySelector('#stage')
    const scale = stage.getBoundingClientRect().width / 1920
    let btnBottom = -Infinity
    let btnLabel = ''
    for (const el of document.querySelectorAll('.sc-home-sub-btn')) {
      if (el.hidden || el.offsetParent === null) continue
      const r = el.getBoundingClientRect()
      if (r.bottom > btnBottom) {
        btnBottom = r.bottom
        btnLabel = (el.textContent || '').trim().slice(0, 8)
      }
    }
    const note = document.querySelector('.sc-home-note')
    const noteTop = note.getBoundingClientRect().top
    return { btnBottom, btnLabel, noteTop, scale, gap: (noteTop - btnBottom) / scale }
  })
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    /* 1) 三主题新游客大厅：主按钮哑光材质 + 大厅细节全状态 + 底部净距 */
    for (const theme of themes) {
      const page = await enterLobby(browser, theme)
      const face = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-home-solo')).backgroundColor)
      assert.equal(face, actionFace[theme], theme + ' 主按钮应为哑光 ' + actionFace[theme])
      const after = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-home-solo'), '::after').content)
      assert.equal(after, 'none', '主按钮不应再有反光层')
      const gap = await lobbyGap(page)
      assert.ok(gap.btnBottom > -Infinity, '大厅应存在可见次按钮')
      assert.ok(gap.gap >= 16, `${theme} 底部净距 ${gap.gap.toFixed(2)}px < 16px（末排「${gap.btnLabel}」下缘 ${(gap.btnBottom / gap.scale).toFixed(2)}，提示上缘 ${(gap.noteTop / gap.scale).toFixed(2)}）`)
      await shot(page, `${theme}-lobby`)
      for (const c of crops) {
        const box = await page.locator(c.sel).boundingBox()
        await shot(page, `${theme}-${c.key}`, clipOf(box, c.pad))
      }
      await page.context().close()
    }

    /* 2) 动态入口：真实存档造 4 个到期词 → 复习入口；复习完成 → 禁用态 */
    const past = Date.now() - 86400000
    const dueItems = {}
    for (const [en, zh] of [['apple', '苹果'], ['tiger', '老虎'], ['river', '河流'], ['cloud', '云'], ['smile', '微笑']]) {
      dueItems['w:' + en] = { b: 1, d: past, r: 1, w: 0, l: 0, en, zh, src: 'builtin-animals' }
    }
    const duePage = await enterLobby(browser, 'night', {
      'wordarena.user.v1': { name: '豆豆', guest: false, at: Date.now() },
      'wordarena.mastery.v1': { v: 1, players: { 豆豆: { items: dueItems, days: [], reviewDoneDay: null, updatedAt: past } }, days: [], sessions: [] },
    })
    const reviewText = await page_evaluate(duePage, () => {
      const btn = document.querySelector('.sc-home-review')
      return btn && !btn.hidden ? btn.textContent : null
    })
    assert.ok(reviewText && reviewText.includes('今日复习 · 5'), '应显示可复习入口：' + reviewText)
    await shot(duePage, 'night-review-due')
    const subBox = await duePage.locator('.sc-home-sub-row').boundingBox()
    await shot(duePage, 'night-review-due-sub', clipOf(subBox, 28))
    await duePage.context().close()

    const today = new Date()
    const day = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0') + '-' + String(today.getDate()).padStart(2, '0')
    const donePage = await enterLobby(browser, 'night', {
      settings: { names: { p1: '豆豆', p2: '豆豆' } }, // reviewDoneToday 要求两个名字都完成
      'wordarena.user.v1': { name: '豆豆', guest: false, at: Date.now() },
      'wordarena.mastery.v1': { v: 1, players: { 豆豆: { items: {}, days: [], reviewDoneDay: day, updatedAt: past } }, days: [], sessions: [] },
    })
    const doneText = await page_evaluate(donePage, () => {
      const btn = document.querySelector('.sc-home-review')
      return btn && !btn.hidden ? btn.textContent + (btn.disabled ? '|disabled' : '|enabled') : null
    })
    assert.ok(doneText && doneText.includes('完成') && doneText.includes('disabled'), '复习完成应为禁用态：' + doneText)
    const doneBg = await page_evaluate(donePage, () => getComputedStyle(document.querySelector('.sc-home-review')).backgroundColor)
    assert.equal(doneBg, 'rgb(27, 43, 89)', '禁用入口应为安静次级底面')
    await shot(donePage, 'night-review-done-sub', clipOf(await donePage.locator('.sc-home-sub-row').boundingBox(), 28))
    await donePage.context().close()

    /* 3) 按压与焦点（键盘 Tab 到主按钮） */
    const page = await enterLobby(browser, 'night')
    await page.evaluate(() => document.querySelector('.sc-home-solo').classList.add('pressed'))
    await page.waitForTimeout(120)
    await shot(page, 'night-quick-pressed', clipOf(await page.locator('.sc-home-quick-row').boundingBox(), 28))
    await page.evaluate(() => document.querySelector('.sc-home-solo').classList.remove('pressed'))
    let focused = ''
    for (let i = 0; i < 40; i++) {
      focused = await page.evaluate(() => (document.activeElement ? document.activeElement.className : ''))
      if (focused.includes('sc-home-solo')) break
      await page.keyboard.press('Tab')
      await page.waitForTimeout(40)
    }
    assert.ok(focused.includes('sc-home-solo'), '应能 Tab 到主按钮，实际：' + focused)
    const focusOutline = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-home-solo')).outlineWidth)
    assert.equal(focusOutline, '4px', '键盘焦点应有 4px 外环')
    await shot(page, 'night-quick-focus', clipOf(await page.locator('.sc-home-quick-row').boundingBox(), 28))
    await page.context().close()

    /* 4) 解锁皮肤抽查：主题只改 --world / 背景，按钮材质应回落到星夜默认 */
    const skinPage = await enterLobby(browser, 'cosmos')
    const skinFace = await page_evaluate(skinPage, () => getComputedStyle(document.querySelector('.sc-home-solo')).backgroundColor)
    assert.equal(skinFace, actionFace.night, '解锁皮肤按钮应回落星夜哑光材质')
    await shot(skinPage, 'cosmos-lobby')
    await skinPage.context().close()

    const log = {
      task: 'V02',
      plan: 'docs/design/visual/visual-refinement.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes,
      browser: await browser.version(),
      viewport,
      themes,
      checks: [
        '三主题哑光主按钮与大厅细节',
        '复习入口（5 个到期词，真实存档）与完成禁用态（真实存档）',
        '按压态（pressed 类模拟）与键盘焦点 4px 外环',
        '解锁皮肤 cosmos 材质回落',
      ],
      pending: '解锁皮肤其余三款截图、真机按压与 5 组亲子对照待补',
      files,
    }
    fs.writeFileSync(`${dir}/v02-log.json`, JSON.stringify(log, null, 2))
    console.log(`V02 验收截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

function page_evaluate(page, fn, arg) {
  return page.evaluate(fn, arg)
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
