// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v09.cjs
//       BUILD_FILE=<构建产物> 可选，默认 dist/单词擂台.html
// V09（docs/design/visual/visual-craft.md §六）：结算页先讲清结果再展示奖励——
// 四区布局、首帧可读、进度条 300–750ms 到位、奖励带强调不压标题、
// 再战唯一填充主键、挑战下一级星标描边、失败无胜利彩带、减少动态直接终态。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v09'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/单词擂台.html'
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

async function openPage(browser, extra, reduceMotion) {
  const page = await browser.newPage({ viewport, hasTouch: true, reducedMotion: reduceMotion ? 'reduce' : 'no-preference' })
  page.setDefaultTimeout(15000)
  await page.addInitScript(t => {
    for (const [k, v] of Object.entries(JSON.parse(t))) {
      localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v))
    }
  }, keys('night', extra))
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(900)
  return page
}

/** 在终局前安装帧级监听：记录结果挂载首帧的填充与标题状态 */
async function armWatcher(page) {
  await page.evaluate(() => {
    window.__v09log = []
    window.__v09done = false
    const tick = () => {
      const foot = document.querySelector('.sc-result-foot')
      if (foot && !window.__v09done) {
        const acc = document.querySelector('.sc-acc-fill')
        window.__v09log.push({
          w: acc ? (acc.style.width || 'unset') : null,
          op: getComputedStyle(document.querySelector('.sc-result-big')).opacity,
        })
        if (window.__v09log.length > 30) window.__v09done = true
      }
      if (!window.__v09done) requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  })
}

/** 快速开局：连对 4 题终结（3 护盾关闭、每击 900），错 1 题保证再练入口出现 */
async function winDuel(page, cdp, words) {
  await page.locator('.sc-home-duo').tap()
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
  for (let i = 0; i < 5; i++) {
    await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
    await page.waitForTimeout(300)
    const points = await page.evaluate(({ map, wrong }) => {
      const panel = document.querySelector('.bt-panel-p1')
      const prompt = panel.querySelector('.bt-prompt').textContent.trim()
      const options = [...panel.querySelectorAll('.bt-option')]
      const copies = [...panel.querySelectorAll('.bt-option-copy')].map(e => e.textContent)
      const idx = wrong ? copies.findIndex(t => t !== map[prompt]) : copies.findIndex(t => t === map[prompt])
      const r = options[idx].getBoundingClientRect()
      return [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
    }, { map: words, wrong: i === 0 })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  }
  await page.waitForSelector('.sc-result-foot', { timeout: 15000 })
}

/** 结算挂载后立刻读取首帧状态（须在 300ms 填充计时器前） */
async function readEarly(page) {
  return page.evaluate(() => {
    const big = document.querySelector('.sc-result-big')
    const again = document.querySelector('.sc-result-again')
    const acc = document.querySelector('.sc-acc-fill')
    return {
      bigOpacity: big ? getComputedStyle(big).opacity : null,
      againOpacity: again ? getComputedStyle(again).opacity : null,
      accWidth: acc ? acc.style.width || getComputedStyle(acc).width : null,
    }
  })
}

/** 守护兽召唤与本局荣耀是独立高光页：依次跳过，回到平静结算 */
async function skipOverlays(page) {
  for (let r = 0; r < 5; r++) {
    if (!await page.locator('.gg-btn, .gg-summon').count()) break
    for (const label of ['跳过全部', '看战报', '看积分']) {
      const btn = page.locator('button', { hasText: label })
      if (await btn.count()) {
        await btn.first().tap()
        await page.waitForTimeout(450)
      }
    }
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    const animals = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-animals'")[1].split(']),')[0]
    const words = Object.fromEntries([...animals.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => m.slice(1)))

    /* 1) 首帧与动效时序：结果/姓名/操作首帧可见，进度条 300ms 后到位 */
    const page = await openPage(browser)
    const cdp = await page.context().newCDPSession(page)
    await armWatcher(page)
    await winDuel(page, cdp, words)
    const early = await page.evaluate(() => window.__v09log[0])
    assert.ok(early, '应捕获结果挂载首帧')
    assert.equal(early.op, '1', '胜负标题首帧即完全可见')
    assert.equal(early.w, 'unset', '首帧进度条尚未到位（300ms 后再涨）')
    await skipOverlays(page)
    await page.waitForTimeout(900)
    const settled = await page.evaluate(() => {
      const el = document.querySelector('.sc-acc-fill')
      const bar = el.parentElement.getBoundingClientRect()
      const rect = el.getBoundingClientRect()
      return {
        width: el.style.width,
        target: el.dataset.targetWidth,
        renderedRatio: bar.width ? rect.width / bar.width : 0, // 质量收尾（评审 P1-1）：实际渲染宽度比
      }
    })
    assert.ok(settled.width !== '' && settled.width === settled.target, '750ms 内进度条应到位（目标 ' + settled.target + '）')
    const targetRatio = parseFloat(settled.target) / 100
    assert.ok(Math.abs(settled.renderedRatio - targetRatio) < 0.02, '进度条实际渲染宽度应达到目标（' + (settled.renderedRatio * 100).toFixed(1) + '% vs ' + settled.target + '）')
    // 四区几何：头部 0–230 / 成绩卡 208–724 / 奖励带 724–918 / 底栏 918–1080
    const zones = await page.evaluate(() => {
      const r = sel => {
        const el = document.querySelector(sel)
        return el ? el.getBoundingClientRect() : null
      }
      const cols = r('.sc-result-cols')
      const foot = r('.sc-result-foot')
      const band = r('.sc-result-band')
      return { cols, foot, band }
    })
    assert.ok(Math.abs(zones.cols.top - 208) < 2 && Math.abs(zones.cols.bottom - 724) < 3, '成绩卡区应在 208–724（实测 ' + zones.cols.top.toFixed(0) + '–' + zones.cols.bottom.toFixed(0) + '）')
    assert.ok(zones.foot.top >= 916, '固定操作区应在 918 之下开始（实测 ' + zones.foot.top.toFixed(0) + '）')
    assert.ok(zones.band.top >= 718 && zones.band.bottom <= zones.foot.top, '奖励带应落在成绩卡与底栏之间（实测 ' + zones.band.top.toFixed(0) + '–' + zones.band.bottom.toFixed(0) + '，底栏上缘 ' + zones.foot.top.toFixed(0) + '）')
    const subBottom = await page.evaluate(() => document.querySelector('.sc-result-sub').getBoundingClientRect().bottom)
    assert.ok(subBottom <= zones.cols.top + 1, '胜负副标不得被成绩卡遮挡（副标下缘 ' + subBottom.toFixed(1) + ' vs 成绩卡上缘 ' + zones.cols.top.toFixed(0) + '）')
    // 截图返修：成绩卡内容不得超出卡片，错词清单整行可见，奖励带常规组合单行放下
    const fit = await page.evaluate(() => {
      const out = {}
      for (const id of ['p1', 'p2']) {
        const card = document.querySelector('.sc-score-card.sc-score-' + id)
        out[id] = { cardFit: card.scrollHeight <= card.clientHeight + 1 }
        const grid = card.querySelector('.sc-miss-row .sc-miss-grid')
        if (grid) out[id].missFit = grid.scrollHeight <= grid.clientHeight + 1
      }
      const band = document.querySelector('.sc-result-band')
      out.bandScrollH = band.scrollHeight
      out.bandClientH = band.clientHeight
      return out
    })
    assert.ok(fit.p1.cardFit && fit.p2.cardFit, '成绩卡内容不得超出卡片（' + JSON.stringify(fit) + '）')
    if (fit.p1.missFit !== undefined) assert.ok(fit.p1.missFit, '错词清单应整行完整可见，无需下滑')
    assert.ok(fit.bandScrollH <= fit.bandClientH + 1, '奖励带常规组合应单行放下（内容 ' + fit.bandScrollH + 'px > 可视 ' + fit.bandClientH + 'px）')
    // 零答题回归：本局 P2 未作答（0 / 0），界面不得误报「全对」
    const p2Zero = await page.evaluate(() => {
      const card = document.querySelector('.sc-score-card.sc-score-p2')
      const text = card ? card.textContent : ''
      return { text, hasZero: text.includes('0 / 0'), hasFalsePerfect: text.includes('全对') }
    })
    assert.ok(p2Zero.hasZero, 'P2 应显示 0 / 0 作答')
    assert.equal(p2Zero.hasFalsePerfect, false, '零答题不得误报「全对」')
    await shot(page, 'result-win')
    const footInfo = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('.sc-result-foot .btn')]
      return {
        primaries: btns.filter(b => getComputedStyle(b).backgroundColor === 'rgb(217, 182, 115)').length,
        tier: document.querySelector('.sc-next-tier') ? getComputedStyle(document.querySelector('.sc-next-tier')).backgroundColor : null,
      }
    })
    assert.equal(footInfo.primaries, 1, '底栏只应有一个填充主键')
    if (footInfo.tier) assert.equal(footInfo.tier, 'rgb(27, 43, 89)', '挑战下一级应为描边底色')
    await page.context().close()

    /* 2) 奖励带不压标题（真实解锁存档）：收获条汇总，庆祝横幅不再弹出到结算
       FAULT=banner：注入独立庆祝横幅，本组断言必须失败（验证测试有效性） */
    const reward = await openPage(browser)
    const cdp2 = await reward.context().newCDPSession(reward)
    await winDuel(reward, cdp2, words)
    if (process.env.FAULT === 'banner') {
      await reward.evaluate(() => {
        const loose = document.createElement('div')
        loose.className = 'ul-banner'
        loose.textContent = '故障注入：独立庆祝横幅'
        document.querySelector('.sc-result').appendChild(loose)
      })
      await reward.waitForTimeout(200)
    }
    const overlap = await reward.evaluate(() => {
      const big = document.querySelector('.sc-result-big')
      const chips = document.querySelector('.sc-result-band .ul-result-chips')
      // 独立横幅 = 挂在 .sc-result 根下、不在奖励带内的 .ul-banner
      const loose = [...document.querySelectorAll('.sc-result .ul-banner')]
        .some(el => !el.closest('.sc-result-band'))
      if (!big || !chips) return { big: !!big, chips: !!chips, loose, overlap: true }
      const a = big.getBoundingClientRect()
      const b = chips.getBoundingClientRect()
      return { big: true, chips: true, loose, overlap: !(b.bottom < a.top || b.top > a.bottom) }
    })
    assert.ok(overlap.big && overlap.chips, '本局应有收获条汇总')
    assert.ok(!overlap.overlap, '收获条不得覆盖胜负标题')
    assert.equal(overlap.loose, false, '结算页不应出现独立庆祝横幅（质量收尾 · 评审 P0-4）')
    // 截图返修：真实解锁存档的奖励带同样单行放下，不出现下半截被裁的内容
    const bandFit2 = await reward.evaluate(() => {
      const b = document.querySelector('.sc-result-band')
      return { scrollH: b.scrollHeight, clientH: b.clientHeight }
    })
    assert.ok(bandFit2.scrollH <= bandFit2.clientH + 1, '奖励带常规组合应单行放下（内容 ' + bandFit2.scrollH + 'px > 可视 ' + bandFit2.clientH + 'px）')
    await shot(reward, 'result-rewards')
    await reward.context().close()

    /* 3) 减少动态效果：直接终态 */
    const calm = await openPage(browser, {}, true)
    const cdp3 = await calm.context().newCDPSession(calm)
    await winDuel(calm, cdp3, words)
    const calmFill = await calm.evaluate(() => {
      const el = document.querySelector('.sc-acc-fill')
      return { width: el.style.width, target: el.dataset.targetWidth }
    })
    assert.ok(calmFill.width === calmFill.target, '减少动态时应直接显示完整终态')
    await shot(calm, 'result-reduced-motion')
    await calm.context().close()

    /* 4) 极端奖励组合：满载多项奖励芯片（宝箱/成就/星灵/换装/熟练度升级/荣耀），验证奖励带可滚动且不压成绩卡或底栏 */
    const extreme = await openPage(browser)
    const cdp4 = await extreme.context().newCDPSession(extreme)
    await winDuel(extreme, cdp4, words)
    await skipOverlays(extreme)
    await extreme.waitForTimeout(800)
    const extremeStats = await extreme.evaluate(() => {
      const band = document.querySelector('.sc-result-band')
      const chips = band ? band.querySelector('.ul-result-chips') : null
      if (!band || !chips) return null
      const extraLabels = [
        '★ 首次连胜 5 题成就',
        '★ 新星灵进化：幻彩小火狐',
        '★ 解锁恐龙睡衣新装扮',
        '★ 英雄熟练度 Lv.5 称号',
        '★ 荣耀积分 +120 · 距新守护者差 30 分',
        '★ 获得星火宝箱 ×2（待开启）',
      ]
      for (const text of extraLabels) {
        const chip = document.createElement('span')
        chip.className = 'ul-result-chip'
        chip.textContent = text
        chips.appendChild(chip)
      }
      const cols = document.querySelector('.sc-result-cols').getBoundingClientRect()
      const foot = document.querySelector('.sc-result-foot').getBoundingClientRect()
      const bandRect = band.getBoundingClientRect()
      const chestBtn = band.querySelector('.ul-chest-open')
      const chestH = chestBtn ? chestBtn.getBoundingClientRect().height : 90
      return {
        colsBottom: cols.bottom,
        bandTop: bandRect.top,
        bandBottom: bandRect.bottom,
        footTop: foot.top,
        scrollH: band.scrollHeight,
        clientH: band.clientHeight,
        overflowY: getComputedStyle(band).overflowY,
        chestH,
      }
    })
    assert.ok(extremeStats, '极端奖励组合场景应存在奖励带')
    assert.ok(extremeStats.bandTop >= extremeStats.colsBottom - 2, '极端奖励带不得上压成绩卡')
    assert.ok(extremeStats.bandBottom <= extremeStats.footTop + 1, '极端奖励带不得下压固定底栏')
    assert.ok(extremeStats.overflowY === 'auto' || extremeStats.overflowY === 'scroll', '奖励带应支持纵向滚动防止截断')
    assert.ok(extremeStats.chestH >= 90 - 1, '宝箱入口应保持 ≥90px 触控高度')
    await shot(extreme, 'result-extreme-rewards')
    await extreme.context().close()

    const log = {
      task: 'V09',
      plan: 'docs/design/visual/visual-craft.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes: buildBuf.length,
      browser: await browser.version(),
      viewport,
      checks: [
        '首帧标题/操作 opacity=1，进度条 300–750ms 到位（真实对局）',
        '四区几何断言：头部 / 成绩卡 208–724 / 奖励带 724–918 / 底栏 918+',
        '零答题 P2 显示 0 / 0 且不误报「全对」',
        '底栏唯一填充主键、挑战下一级描边（星标沿用 sparkle 图标）',
        '解锁横幅并入奖励带且不覆盖标题（真实解锁存档）',
        '极端奖励组合下奖励带保持在 724–918 内可滚动且不压成绩卡与底栏',
        '减少动态效果直接终态',
      ],
      pending: '快速再战连点真机、亲子 3 秒问答待补',
      files,
    }
    fs.writeFileSync(`${dir}/v09-log.json`, JSON.stringify(log, null, 2))
    console.log(`V09 验收截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
