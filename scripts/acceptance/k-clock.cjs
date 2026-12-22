// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/v03.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/k-clock.cjs
//       BUILD_FILE=<构建产物> 可选，默认 dist/星火学院.html
// K 段（认识钟表 T04）验收：三主题 × 三档真实开局、双人同答（键盘 + 触控）、
// 双钟面经过时间、低特效、3D 回退、结算错题清单与变式复习弹窗；断言钟面不被题板裁切、选项不遮钟面。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const CANDIDATE_CHROME = [
  process.env.CHROMIUM_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean)
const chromePath = CANDIDATE_CHROME.find(p => fs.existsSync(p))

const dir = '_reports/k-clock'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/星火学院.html'
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const buildBytes = buildBuf.length
const viewport = { width: 1920, height: 1080 }
const themes = ['night', 'academy', 'sunset']
const levels = ['basic', 'intermediate', 'challenge']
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

function buildSettings(opts) {
  return {
    chars: { p1: 'blaze', p2: 'frost' }, muted: true, bgm: false, subject: 'math',
    theme: opts.theme || 'night', names: { p1: '爸爸', p2: '乐乐' },
    choicePackIds: { math: 'builtin-math-clock' },
    choiceDifficulties: { math: opts.difficulty || 'basic' },
    lowFx: Boolean(opts.lowFx), renderMode: opts.renderMode || '2d',
    config: {
      maxHp: opts.maxHp ?? 10000, timePerQuestion: 0, mode: 'en2zh',
      damageLadder: opts.ladder || [100, 150, 220], shields: 0, suddenDeathSec: 0,
    },
  }
}

async function battle(browser, opts) {
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(15000)
  const settings = buildSettings(opts)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, JSON.stringify({
    'wordarena.settings.v1': settings,
    'wordarena.last-game.v1': settings,
  }))
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  if (await page.locator('.sc-user-card').count()) await page.locator('.sc-user-guest').tap()
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(400)
  await page.locator('.sc-home-duo').tap()
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
  await page.waitForTimeout(250)
  return page
}

async function sideReady(page, side, requireDouble) {
  return page.evaluate(([s, double]) => {
    const panel = document.querySelector('.bt-panel-' + s)
    if (!panel) return false
    const has = Boolean(panel.querySelector('svg.clock-face'))
    if (!has) return false
    return double ? Boolean(panel.querySelector('.clock-prompt-double')) : true
  }, [side, requireDouble])
}

async function tapPoint(page, x, y) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

async function tapSideOption(page, side) {
  const point = await page.evaluate(s => {
    const btn = document.querySelector(`.bt-panel-${s} .bt-option:not(:disabled)`)
    if (!btn) return null
    const r = btn.getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }, side)
  if (!point) return false
  await tapPoint(page, point.x, point.y)
  return true
}

/** 双方各自答自己的题：只推进尚未出现目标钟面的一方，另一侧保持当前钟面不动，直到双方同屏 */
async function ensureClockQuestion(page, requireDouble = false, sides = ['p1', 'p2']) {
  for (let i = 0; i < 24; i++) {
    const ok1 = !sides.includes('p1') || await sideReady(page, 'p1', requireDouble)
    const ok2 = !sides.includes('p2') || await sideReady(page, 'p2', requireDouble)
    if (ok1 && ok2) return true
    let clicked = false
    if (sides.includes('p1') && !ok1) clicked = (await tapSideOption(page, 'p1')) || clicked
    if (sides.includes('p2') && !ok2) clicked = (await tapSideOption(page, 'p2')) || clicked
    await page.waitForTimeout(clicked ? 1350 : 250)
  }
  return false
}

async function clockMetrics(page) {
  return page.evaluate(() => {
    const out = {}
    for (const side of ['p1', 'p2']) {
      const panel = document.querySelector('.bt-panel-' + side)
      const svgs = [...panel.querySelectorAll('svg.clock-face')]
      const rect = svgs[0].getBoundingClientRect()
      const panelRect = panel.getBoundingClientRect()
      const double = panel.classList.contains('bt-panel-clock-double')
      const minSize = double ? 260 : 300
      const options = [...panel.querySelectorAll('.bt-option')]
      const rects = options.map(o => o.getBoundingClientRect())
      const overlapOptions = rects.some(o => !(o.right <= rect.left || o.left >= rect.right || o.bottom <= rect.top || o.top >= rect.bottom))
      const copyClipped = [...panel.querySelectorAll('.bt-option-copy')].some(c => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().height > 56)
      const promptEl = panel.querySelector('.bt-prompt')
      const promptRect = promptEl.getBoundingClientRect()
      const optionsRect = panel.querySelector('.bt-options').getBoundingClientRect()
      const overlapPrompt = !(promptRect.right <= rect.left || promptRect.left >= rect.right || promptRect.bottom <= rect.top || promptRect.top >= rect.bottom)
      const promptOverlapOptions = !(promptRect.bottom <= optionsRect.top + 1 || promptRect.top >= optionsRect.bottom - 1)
      const promptClipped = promptEl.scrollWidth > promptEl.clientWidth + 1
        || promptRect.left < panelRect.left - 1 || promptRect.right > panelRect.right + 1
        || promptRect.top < panelRect.top - 1 || promptRect.bottom > panelRect.bottom + 1
      const clipped = rect.left < panelRect.left - 1 || rect.right > panelRect.right + 1 || rect.top < panelRect.top - 1 || rect.bottom > panelRect.bottom + 1
      out[side] = {
        svgCount: svgs.length,
        double,
        clockW: Math.round(rect.width),
        clockH: Math.round(rect.height),
        minSize,
        numberPx: Math.round((rect.width / 200) * 24),
        overlapOptions,
        overlapPrompt,
        promptOverlapOptions,
        promptClipped,
        clipped,
        copyClipped,
        minOptionW: Math.round(Math.min(...rects.map(r => r.width))),
        minOptionH: Math.round(Math.min(...rects.map(r => r.height))),
      }
    }
    return out
  })
}

function assertMetrics(metrics, label) {
  for (const side of ['p1', 'p2']) {
    const m = metrics[side]
    assert.ok(m.clockW >= m.minSize - 1, `${label} ${side} 钟面宽度 ${m.clockW} < ${m.minSize}`)
    assert.ok(m.clockH >= m.minSize - 1, `${label} ${side} 钟面高度 ${m.clockH} < ${m.minSize}`)
    assert.equal(m.overlapOptions, false, `${label} ${side} 选项遮住钟面`)
    assert.equal(m.overlapPrompt, false, `${label} ${side} 题干压住钟面`)
    assert.equal(m.clipped, false, `${label} ${side} 钟面超出题板`)
    assert.equal(m.copyClipped, false, `${label} ${side} 选项文字被折行或裁切`)
    assert.equal(m.promptOverlapOptions, false, `${label} ${side} 题干压住选项`)
    assert.equal(m.promptClipped, false, `${label} ${side} 题干超出题板或被横向裁切`)
    assert.ok(m.minOptionW >= 90 && m.minOptionH >= 90, `${label} ${side} 选项可点区 ${m.minOptionW}×${m.minOptionH} < 90×90`)
    const numberFloor = m.double ? 28 : 36
    assert.ok(m.numberPx >= numberFloor, `${label} ${side} 数字换算字号 ${m.numberPx} < ${numberFloor}`)
  }
}

/** 由钟面数据的 hour/minute 反推正确选项文本（与题库写法一致：整时 N时，其余 N时M分） */
async function correctAnswer(page, side) {
  return page.evaluate(s => {
    const panel = document.querySelector('.bt-panel-' + s)
    if (!panel) return null
    const svgs = [...panel.querySelectorAll('svg.clock-face')]
    if (!svgs.length) return null
    const fmt = (h, m) => (m === 0 ? `${h}时` : `${h}时${m}分`)
    if (svgs.length === 1) {
      return fmt(Number(svgs[0].dataset.hour), Number(svgs[0].dataset.minute))
    }
    const a = svgs[0].dataset, b = svgs[1].dataset
    const dur = (Number(b.hour) * 60 + Number(b.minute)) - (Number(a.hour) * 60 + Number(a.minute))
    return `${dur}分钟`
  }, side)
}

async function tapOption(page, side, text) {
  const point = await page.evaluate(([s, t]) => {
    const panel = document.querySelector('.bt-panel-' + s)
    const options = [...panel.querySelectorAll('.bt-option')]
    const idx = [...panel.querySelectorAll('.bt-option-copy')].findIndex(e => e.textContent === t)
    if (idx < 0) return null
    const r = options[idx].getBoundingClientRect()
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
  }, [side, text])
  assert.ok(point, `${side} 找不到选项 ${text}`)
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach()
}

async function main() {
  const browser = await chromium.launch(chromePath ? { executablePath: chromePath } : {})
  const notes = { buildFile: file, sha, buildBytes, viewport, checks: [] }
  try {
    // 1. 三主题 × 三档真实开局
    for (const theme of themes) {
      for (const difficulty of levels) {
        const page = await battle(browser, { theme, difficulty })
        const ok = await ensureClockQuestion(page, difficulty === 'challenge')
        assert.ok(ok, `${theme}/${difficulty} 未出现钟面题`)
        await page.waitForTimeout(200)
        const metrics = await clockMetrics(page)
        assertMetrics(metrics, `${theme}/${difficulty}`)
        // 长题干（24 时计时法 / 下午整时换算）必须完整换行展示，不压住选项也不超出题板
        const longPrompt = await page.evaluate(() => {
          const panel = document.querySelector('.bt-panel-p1')
          const prompt = panel.querySelector('.bt-prompt')
          const old = prompt.textContent
          prompt.textContent = panel.classList.contains('bt-panel-clock-double')
            ? '下午 4 时 30 分用 24 时计时法怎么表示？'
            : '小明上午 8 时上学，钟面短针指着几？'
          const pr = prompt.getBoundingClientRect()
          const or = panel.querySelector('.bt-options').getBoundingClientRect()
          const par = panel.getBoundingClientRect()
          const overlap = !(pr.bottom <= or.top + 1 || pr.top >= or.bottom - 1)
          const inside = pr.left >= par.left - 1 && pr.right <= par.right + 1 && pr.top >= par.top - 1 && pr.bottom <= par.bottom + 1
          const lines = Math.round(pr.height / parseFloat(getComputedStyle(prompt).lineHeight))
          prompt.textContent = old
          return { overlap, inside, lines }
        })
        assert.equal(longPrompt.overlap, false, `${theme}/${difficulty} 长题干压住选项`)
        assert.equal(longPrompt.inside, true, `${theme}/${difficulty} 长题干超出题板`)
        assert.ok(longPrompt.lines >= 2, `${theme}/${difficulty} 长题干未按预期换行`)
        assert.ok(metrics.p1.svgCount === metrics.p2.svgCount, `${theme}/${difficulty} 双方钟面数量不一致`)
        const double = metrics.p1.double
        const expectCount = double ? 2 : 1
        assert.equal(metrics.p1.svgCount, expectCount, `${theme}/${difficulty} 钟面数量应为 ${expectCount}`)
        await shot(page, `battle-${theme}-${difficulty}`)
        notes.checks.push(`battle-${theme}-${difficulty}:${double ? 'double' : 'single'}:${metrics.p1.clockW}px`)
        if (difficulty === 'challenge' && double) {
          const panelBox = await page.locator('.bt-panel-p1').boundingBox()
          if (panelBox) await shot(page, 'challenge-double-closeup', clipOf(panelBox, 8))
          notes.checks.push('double-clock-elapsed')
        }
        // 2. 双人同答（键盘 + 触控），只做一次（夜曲·基础）
        if (theme === 'night' && difficulty === 'basic' && !notes.dualDone) {
          const p1Ans = await correctAnswer(page, 'p1')
          const p2Ans = await correctAnswer(page, 'p2')
          const p1Idx = await page.evaluate(ans => [...document.querySelectorAll('.bt-panel-p1 .bt-option-copy')].findIndex(e => e.textContent === ans), p1Ans)
          assert.ok(p1Idx >= 0, 'P1 找不到正确答案')
          await page.keyboard.press(['a', 's', 'd', 'f'][p1Idx])
          await page.waitForSelector('.bt-panel-p1 .bt-option.bt-correct', { timeout: 4000 })
          await tapOption(page, 'p2', p2Ans)
          await page.waitForSelector('.bt-panel-p2 .bt-option.bt-correct', { timeout: 4000 })
          notes.dualDone = true
          notes.checks.push('dual-answer-keyboard-and-touch')
        }
        await page.context().close()
      }
    }

    // 3. 低特效
    const low = await battle(browser, { theme: 'night', difficulty: 'basic', lowFx: true })
    assert.ok(await ensureClockQuestion(low), '低特效未出现钟面题')
    assert.equal(await low.evaluate(() => document.documentElement.classList.contains('low-fx')), true, '低特效未生效')
    assertMetrics(await clockMetrics(low), 'low-fx')
    await shot(low, 'low-fx')
    notes.checks.push('low-fx')
    await low.context().close()

    // 4. 3D 回退：3D 请求下照常进入对战并渲染钟面
    const three = await battle(browser, { theme: 'night', difficulty: 'basic', renderMode: '3d' })
    assert.ok(await ensureClockQuestion(three), '3D 回退未出现钟面题')
    const applied = await three.evaluate(() => document.documentElement.getAttribute('data-render-mode'))
    assertMetrics(await clockMetrics(three), '3d-fallback')
    await shot(three, 'render-3d-fallback')
    notes.checks.push(`3d-fallback:${applied || 'unknown'}`)
    await three.context().close()

    // 5. 结算错题清单与变式复习弹窗
    const res = await battle(browser, { theme: 'night', difficulty: 'basic', maxHp: 10000, ladder: [9999] })
    assert.ok(await ensureClockQuestion(res, false, ['p1']), '结算场景未出现钟面题')
    const answer = await correctAnswer(res, 'p1')
    const wrongText = await res.evaluate(ans => [...document.querySelectorAll('.bt-panel-p1 .bt-option-copy')].map(e => e.textContent).find(t => t !== ans), answer)
    await tapOption(res, 'p1', wrongText)
    await res.waitForSelector('.bt-panel-p1 .bt-feedback', { timeout: 4000 })
    await res.waitForTimeout(900)
    // 连续答对（钟面题按钟面反推答案，文字题任点一个）直至一击 KO，结算保留刚才的钟表错题
    for (let i = 0; i < 12; i++) {
      if (await res.locator('.sc-result-foot').count()) break
      await res.locator('.bt-panel-p1 .bt-option:enabled').first().waitFor({ timeout: 6000 }).catch(() => {})
      const answer2 = await correctAnswer(res, 'p1')
      const fallback = await res.evaluate(() => document.querySelector('.bt-panel-p1 .bt-option:not(:disabled) .bt-option-copy')?.textContent || '')
      await tapOption(res, 'p1', answer2 || fallback).catch(() => {})
      await res.waitForTimeout(950)
    }
    await res.waitForSelector('.sc-result-foot', { timeout: 18000 })
    await res.waitForSelector('.sc-miss-clock svg.clock-face', { timeout: 6000 })
    await res.waitForTimeout(400)
    const missFit = await res.evaluate(() => {
      const item = document.querySelector('.sc-miss-item.sc-miss-clock-item')
      const grid = item.closest('.sc-miss-grid')
      const span = item.querySelector(':scope > span')
      const ir = item.getBoundingClientRect(), gr = grid.getBoundingClientRect(), sr = span.getBoundingClientRect()
      return {
        textVisible: sr.left >= ir.left - 1 && sr.right <= ir.right + 1 && sr.top >= ir.top - 1 && sr.bottom <= ir.bottom + 1,
        rowFits: ir.height <= grid.clientHeight + 1,
        noScrollX: item.scrollWidth <= item.clientWidth + 1,
        itemH: ir.height,
        gridH: grid.clientHeight,
      }
    })
    assert.equal(missFit.textVisible, true, '结算错题清单钟表题干文字超出卡片')
    assert.equal(missFit.rowFits, true, `结算错题清单钟表错题行高于滚动区，题干会被裁切（行 ${missFit.itemH} / 区 ${missFit.gridH}）`)
    assert.equal(missFit.noScrollX, true, '结算错题清单钟表错题横向溢出')
    // 首次胜利可能弹出“解锁新英雄 / 本局荣耀”弹窗，逐层跳过或关闭后再操作结算页
    for (let i = 0; i < 8; i++) {
      if (!(await res.locator('.gg-mask').count())) break
      if (await res.locator('.gg-summon').count()) {
        const skipAll = res.locator('.gg-summon button', { hasText: '跳过全部' }).first()
        if (await skipAll.count()) await skipAll.tap().catch(() => {})
      } else {
        const war = res.locator('.gg-mask button', { hasText: '看战报' }).first()
        if (await war.count()) await war.tap().catch(() => {})
        else await res.locator('.gg-mask button').last().tap().catch(() => {})
      }
      await res.waitForTimeout(350)
    }
    await shot(res, 'result-missed-clock')
    const reviewBtn = res.locator('.sc-result-foot button', { hasText: '错题再练' })
    assert.ok(await reviewBtn.count() >= 1, '结算页缺少错题再练按钮')
    await reviewBtn.first().tap()
    const pickPlayer = res.locator('.sc-review button', { hasText: 'P1' })
    if (await pickPlayer.count()) await pickPlayer.first().tap()
    await res.waitForSelector('.sc-review', { timeout: 5000 })
    notes.checks.push('result-missed-and-review-dialog')
    const dialogHasClock = await res.evaluate(() => Boolean(document.querySelector('.sc-review-clock svg.clock-face')))
    const closeVisible = await res.evaluate(() => {
      const d = document.querySelector('.sc-review')
      const b = d && d.querySelector(':scope > button')
      if (!d || !b) return false
      const dr = d.getBoundingClientRect(), br = b.getBoundingClientRect()
      return br.bottom <= dr.bottom + 1 && br.top >= dr.top - 1
    })
    assert.equal(closeVisible, true, '变式复习弹窗「返回结算」被裁切，需滚动才能点到')
    if (dialogHasClock) {
      await res.waitForTimeout(200)
      await shot(res, 'review-dialog-clock')
      notes.checks.push('review-dialog-clock')
    }
    await res.context().close()

    notes.status = 'passed'
    notes.files = files
    fs.writeFileSync(`${dir}/report.json`, JSON.stringify(notes, null, 2))
    console.log('k-clock 验收通过：', notes.checks.join(' | '))
  } finally {
    await browser.close()
  }
}

main().catch(err => {
  console.error('k-clock 验收失败：', err)
  process.exit(1)
})