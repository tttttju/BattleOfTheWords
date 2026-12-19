// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/v08.cjs
//       BUILD_FILE=<构建产物> 可选，默认 docs/index.html
// V08（docs/visual-craft.md §五）：设置页减轻阅读负担——
// 分组间距（同组 12px / 跨组 24px）、对阵预览独占一行、剩余时长信息标签化（含警告态）、
// 开战唯一主色、多选已选标记、题包为空、数学/听力/家长锁（真实存档）与滚动可达。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v08'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'docs/index.html'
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

function keys(theme, extra) {
  const settings = {
    chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true, subject: 'english',
    theme: theme || 'night', names: { p1: '豆豆', p2: '朵朵' },
    lastListId: 'builtin-animals',
    config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh', damageLadder: [900, 900, 900, 900], shields: 0 },
  }
  return JSON.stringify({
    'wordarena.settings.v1': settings,
    'wordarena.last-game.v1': settings,
    'wordarena.user.v1': { name: '豆豆', guest: false, at: 1 },
    'wordarena.roster.v1': '豆豆\n朵朵',
    ...extra,
  })
}

async function openSetup(browser, extra) {
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(12000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, keys('night', extra))
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(1000)
  await page.locator('.sc-home-sub-btn', { hasText: '选题' }).first().tap()
  await page.waitForSelector('.sc-fight-btn')
  await page.waitForTimeout(700)
  return page
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    /* 1) 常态：间距、对阵独占一行、信息标签、开战唯一主色、滚动可达 */
    const setup = await openSetup(browser)
    const metrics = await setup.evaluate(() => {
      const cs = (sel, pseudo) => getComputedStyle(document.querySelector(sel), pseudo || null)
      const matchup = document.querySelector('.sc-matchup')
      const col = document.querySelector('.sc-setup-right')
      const chip = document.querySelector('.sc-setup .chip')
      const pt = document.querySelector('.sc-pt-btn')
      return {
        chipMarginRight: cs('.sc-rules-row .chip').marginRight,
        chipMarginBottom: cs('.sc-rules-row .chip').marginBottom,
        secGap: cs('.sc-sec + .sc-sec').paddingTop,
        matchupW: matchup ? matchup.offsetWidth : 0,
        colInner: col ? col.clientWidth - 40 : 0,
        ptRadius: pt ? cs('.sc-pt-btn').borderRadius : '',
        ptShadow: pt ? cs('.sc-pt-btn').boxShadow : '',
        fightBg: cs('.sc-fight-btn').backgroundColor,
      }
    })
    assert.equal(metrics.chipMarginRight, '12px', '同组选项间距应为 12px')
    assert.equal(metrics.chipMarginBottom, '12px', '同组选项行距应为 12px')
    assert.equal(metrics.secGap, '20px', '跨组上间距应为 20px（加组尾 4px 合计 24px）')
    assert.ok(metrics.matchupW >= metrics.colInner - 8, `对阵预览应独占一行（宽 ${metrics.matchupW} vs 列内宽 ${metrics.colInner}）`)
    assert.equal(metrics.ptRadius, '999px', '剩余时长应为信息药丸标签')
    assert.equal(metrics.ptShadow, 'none', '信息标签不应有厚底边')
    assert.equal(metrics.fightBg, 'rgb(217, 182, 115)', '开战应为唯一哑光主色')
    // 质量收尾（评审 P0-1）：词表两列不得横向裁切
    const gridOverflow = await setup.evaluate(() => {
      const g = document.querySelector('.sc-list-grid')
      return { overflowX: g.scrollWidth - g.clientWidth, clipped: [...g.querySelectorAll('.sc-list-card')].filter(c => c.getBoundingClientRect().right > g.getBoundingClientRect().right + 1).length }
    })
    assert.ok(gridOverflow.overflowX <= 1 && gridOverflow.clipped === 0, '词表区不得横向裁切（超出 ' + gridOverflow.overflowX + 'px，裁切 ' + gridOverflow.clipped + ' 张）')
    // 截图返修：对局规则按钮选中加勾后文字不得折行（如「短局 · 1 分钟」）
    const chipWrap = await setup.evaluate(() =>
      [...document.querySelectorAll('.sc-rules-row .chip')].filter(c => c.scrollHeight > c.clientHeight + 1).length)
    assert.equal(chipWrap, 0, '对局规则按钮不得文字折行（' + chipWrap + ' 个折行）')
    await shot(setup, 'setup')
    // 滚动可达：右栏滚到底后最后一项完整在底栏之上
    const scroll = await setup.evaluate(() => {
      const out = {}
      for (const sel of ['.sc-setup-left', '.sc-setup-right']) {
        const col = document.querySelector(sel)
        if (!col || col.scrollHeight <= col.clientHeight) { out[sel] = 'no-scroll'; continue }
        col.scrollTop = col.scrollHeight
        const foot = document.querySelector('.sc-setup-foot').getBoundingClientRect().top
        let lastBottom = -Infinity
        for (const el of col.querySelectorAll('button, .sc-list-card, .sc-sec')) {
          if (el.offsetParent === null) continue
          const r = el.getBoundingClientRect()
          if (r.bottom > lastBottom) lastBottom = r.bottom
        }
        out[sel] = { lastBottom, footTop: foot, ok: lastBottom <= foot + 2 }
      }
      return out
    })
    for (const sel of ['.sc-setup-left', '.sc-setup-right']) {
      const v = scroll[sel]
      if (v !== 'no-scroll') assert.ok(v.ok, `${sel} 滚到底后最后一项应完整在底栏之上（${v.lastBottom.toFixed(1)} vs ${v.footTop.toFixed(1)}）`)
    }
    await shot(setup, 'setup-scrolled')
    await setup.context().close()

    /* 2) 多选：保留全部已选标记 */
    const multi = await openSetup(browser)
    await multi.locator('button', { hasText: '多选词表' }).first().tap()
    await multi.waitForTimeout(500)
    const before = await multi.locator('.sc-list-grid .sc-list-card.on').count() // 默认已选「动物」
    await multi.locator('.sc-list-grid .sc-list-card').nth(1).tap()
    await multi.waitForTimeout(300)
    const onCount = await multi.locator('.sc-list-grid .sc-list-card.on').count()
    assert.equal(onCount, before + 1, '多选应保留全部已选标记（原 ' + before + ' + 新选 1）')
    await shot(multi, 'setup-multi', clipOf(await multi.locator('.sc-setup-left').boundingBox(), 24))
    await multi.context().close()

    /* 3) 数学题包与听力题型 */
    const math = await openSetup(browser)
    await math.locator('.sc-subjects .chip', { hasText: '数学' }).first().tap()
    await math.waitForTimeout(600)
    await shot(math, 'setup-math', clipOf(await math.locator('.sc-setup-left').boundingBox(), 24))
    await math.context().close()
    const listen = await openSetup(browser)
    await listen.locator('.sc-setup .chip', { hasText: '听英文选中文' }).first().tap()
    await listen.waitForTimeout(500)
    await shot(listen, 'setup-listen', clipOf(await listen.locator('.sc-setup-right').boundingBox(), 24))
    await listen.context().close()

    /* 4) 题包为空（语文未导入） */
    const chinese = await openSetup(browser)
    await chinese.locator('.sc-subjects .chip', { hasText: '语文' }).first().tap()
    await chinese.waitForTimeout(600)
    await shot(chinese, 'setup-empty-pack', clipOf(await chinese.locator('.sc-setup-left').boundingBox(), 24))
    await chinese.context().close()

    /* 5) 家长锁警告态：先正常进设置，再写入真实超时存档并经护眼弹窗重新同步 */
    const today = (() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') })()
    const locked = await openSetup(browser)
    await locked.evaluate(t => {
      for (const [k, v] of Object.entries(JSON.parse(t))) {
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
      }
    }, JSON.stringify({
      'wordarena.playtime.v1': { dailyLimitMin: 20, date: today, usedMs: 21 * 60000, bonusMin: 0, unlockedToday: false, parentGateEnabled: false, warnBeforeMin: 5 },
    }))
    await locked.locator('.sc-pt-btn').tap()
    await locked.waitForSelector('.modal', { timeout: 8000 })
    // 完成按钮只移除遮罩，syncPlaytimeBtn 是弹窗内的 onChange 回调：触发一次无害开关让它重新读取
    const gateToggle = locked.locator('button', { hasText: '口算验证' })
    if (await gateToggle.count()) {
      await gateToggle.first().tap()
      await gateToggle.first().tap() // 拨回原位
      await locked.waitForTimeout(300)
    }
    await locked.locator('button', { hasText: '完成' }).first().tap()
    await locked.waitForTimeout(500)
    const lockInfo = await locked.evaluate(() => {
      const pt = document.querySelector('.sc-pt-btn')
      return { locked: pt.classList.contains('is-locked'), color: getComputedStyle(pt).color }
    })
    assert.ok(lockInfo.locked, '超时应进入家长锁警告态')
    await shot(locked, 'setup-locked', clipOf(await locked.locator('.sc-setup-foot').boundingBox(), 24))
    await locked.context().close()

    /* 6) 学院主题对照 */
    const academyKeys = keys('academy')
    const academy = await browser.newPage({ viewport, hasTouch: true })
    academy.setDefaultTimeout(12000)
    await academy.addInitScript(t => {
      for (const [k, v] of Object.entries(JSON.parse(t))) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }, academyKeys)
    await academy.goto(pathToFileURL(file).href)
    await academy.waitForSelector('.sc-home')
    await academy.waitForTimeout(1000)
    await academy.locator('.sc-home-sub-btn', { hasText: '选题' }).first().tap()
    await academy.waitForSelector('.sc-fight-btn')
    await academy.waitForTimeout(700)
    await shot(academy, 'setup-academy')
    await academy.context().close()

    const log = {
      task: 'V08',
      plan: 'docs/visual-craft.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes: buildBuf.length,
      browser: await browser.version(),
      viewport,
      checks: [
        '同组 12px / 跨组 24px 间距断言',
        '对阵预览独占一行、开战唯一主色',
        '剩余时长信息药丸（默认/警告态真实存档）',
        '多选已选标记、数学/听力/语文空题包、滚动可达、学院主题',
      ],
      pending: '家长锁弹窗与真机滚动、亲子阅读负担观察待补',
      files,
    }
    fs.writeFileSync(`${dir}/v08-log.json`, JSON.stringify(log, null, 2))
    console.log(`V08 验收截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
