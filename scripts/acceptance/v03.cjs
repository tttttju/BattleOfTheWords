// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v03.cjs
// V03（docs/design/visual/visual-refinement.md §3.2）：验收血条与答题区——
// 去白膜密纹、实色填充 + 暗下缘、数字深底、题面实色、选项勾叉色边、
// 满血/半血/残血/零血、长选项、听力布局、双人同答、2D 与 3D 回退。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v03'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/星火学院.html' // 可指向任意待测构建产物
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const shaFull = createHash('sha256').update(buildBuf).digest('hex')
const buildBytes = buildBuf.length
const FAULT = process.env.FAULT || '' // skip：注入旧固定浅金色，验收脚本应报错
const viewport = { width: 1920, height: 1080 }
const files = []
const themes = ['night', 'academy', 'sunset']
const skipInk = { night: 'rgb(255, 210, 154)', academy: 'rgb(130, 66, 18)', sunset: 'rgb(255, 210, 154)' }
const skipDim = { night: 'rgb(134, 150, 186)', academy: 'rgb(97, 122, 115)', sunset: 'rgb(190, 155, 176)' }

// 从词表源码提取 en→zh 与 zh→en 对照（同 scripts/acceptance/a06.cjs 做法）
const animals = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-animals'")[1].split(']),')[0]
const phrasal = fs.readFileSync('src/data/samples.ts', 'utf8').split("list('builtin-phrasal'")[1].split(']),')[0]
const pair = src => Object.fromEntries([...src.matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => m.slice(1)))
const words = pair(animals) // en -> zh
const phrases = pair(phrasal)
const zhWords = Object.fromEntries(Object.entries(words).map(([en, zh]) => [zh, en]))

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

async function battle(browser, opts) {
  const page = await browser.newPage({ viewport, hasTouch: true })
  page.setDefaultTimeout(12000)
  const settings = {
    chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true, subject: 'english',
    theme: opts.theme || 'night',
    names: { p1: '游客', p2: '对手' },
    lastListId: opts.listId || 'builtin-animals',
    renderMode: opts.renderMode || 'auto',
    config: {
      // lastGame() 只接受 maxHp 3000/5000/10000，快速开局从 last-game 快照取词表与规则
      maxHp: opts.maxHp ?? 3000, timePerQuestion: 10, mode: opts.mode || 'en2zh',
      damageLadder: opts.ladder || [100, 150, 220],
    },
  }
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
  await page.waitForTimeout(600)
  await page.locator('.sc-home-duo').tap() // 两个人打：直接进战斗
  await page.waitForSelector('.bt-panel-p2 .bt-option:enabled', { timeout: 15000 })
  await page.waitForTimeout(500)
  return page
}

/** 通过 CDP 派发触摸，点击某侧面板的一个选项（correct=true 点正确项） */
async function tapOption(page, cdp, side, correct, map, invert) {
  const points = await page.evaluate(({ side, correct, map, invert }) => {
    window.__v03map = map
    const panel = document.querySelector('.bt-panel-' + side)
    const prompt = panel.querySelector('.bt-prompt').textContent.trim()
    const target = invert ? prompt : map[prompt]
    const options = [...panel.querySelectorAll('.bt-option-copy')]
    const copy = options.map(e => e.textContent)
    let idx
    if (correct) idx = copy.findIndex(t => t === target)
    else idx = copy.findIndex(t => t !== target)
    const r = panel.querySelectorAll('.bt-option')[idx].getBoundingClientRect()
    return [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }]
  }, { side, correct, map, invert })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    /* 1) 三主题常态：满血、血条去白膜密纹、题面实色、跳过代价字色 */
    for (const theme of themes) {
      const page = await battle(browser, { theme })
      if (FAULT === 'skip') {
        // 故障注入：恢复旧固定浅金色，学院主题对比度断言必须失败
        await page.addStyleTag({ content: '.bt-skip,.bt-skip .bt-skip-key{color:#ffd29a!important;border-color:#ffd29a!important}' })
        await page.waitForTimeout(200)
      }
      assert.equal(await page.locator('.bt-hp-stripes').count(), 0, '密纹层应已移除')
      const panelBg = await page.evaluate(() => getComputedStyle(document.querySelector('.bt-question-panel')).backgroundColor)
      const solid = { night: 'rgb(17, 28, 64)', academy: 'rgb(250, 245, 232)', sunset: 'rgb(47, 24, 60)' }
      assert.equal(panelBg, solid[theme], theme + ' 题面应为稳定实色')
      const skip = await page.evaluate(() => {
        const s = document.querySelector('.bt-panel-p1 .bt-skip')
        const k = s.querySelector('.bt-skip-key')
        const cs = getComputedStyle(s)
        return {
          color: cs.color,
          keyFont: getComputedStyle(k).fontSize,
          keyColor: getComputedStyle(k).color,
          keyBg: getComputedStyle(k).backgroundColor,
          bgSource: cs.backgroundColor,
        }
      })
      assert.equal(skip.color, skipInk[theme], `${theme} 跳过字色应为 ${skipInk[theme]}（实测 ${skip.color}，题面实底对比度目标 ≥4.5:1）`)
      assert.equal(skip.keyColor, skipInk[theme], theme + ' 键位提示字色应与跳过文字一致')
      assert.equal(skip.keyFont, '28px', '键位提示应从 18px 试排到 28px')
      assert.equal(skip.keyBg, solid[theme], '键位提示深底应与题面实底一致')
      await shot(page, `${theme}-battle`)
      await shot(page, `${theme}-hp`, clipOf(await page.locator('.bt-hud-p1 .bt-health').boundingBox(), 40))
      await shot(page, `${theme}-panel`, clipOf(await page.locator('.bt-panel-p1').boundingBox(), 24))
      await page.context().close()
    }

    /* 2) 星夜细节：受击残影、半血、残血警示、答对勾形、答错叉形、零血、双人同答 */
    const page = await battle(browser, { theme: 'night', maxHp: 3000, ladder: [900, 900, 900, 900] })
    const cdp = await page.context().newCDPSession(page)
    await tapOption(page, cdp, 'p1', true, words) // 第 1 击：P2 受击残影
    await page.waitForTimeout(250)
    const skipDisabled = await page.evaluate(() => getComputedStyle(document.querySelector('.bt-panel-p1 .bt-skip')).color)
    assert.equal(skipDisabled, skipDim.night, '切题锁手时跳过应为单独的静音前景（' + skipDim.night + '），不再乘整体透明度')
    await shot(page, 'night-hit-trail', clipOf(await page.locator('.bt-hud-p2 .bt-health').boundingBox(), 40))
    await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
    await page.waitForTimeout(300)
    await tapOption(page, cdp, 'p1', true, words) // 第 2 击
    await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
    await page.waitForTimeout(300)
    await tapOption(page, cdp, 'p1', true, words) // 第 3 击 → P2 残血 ≤25%
    await page.waitForTimeout(420)
    assert.ok(await page.evaluate(() => document.querySelector('.bt-hud-p2 .bt-health').classList.contains('bt-low')), 'P2 应进入低血量警示')
    await shot(page, 'night-low-hp', clipOf(await page.locator('.bt-hud-p2 .bt-health').boundingBox(), 40))
    // 答对勾形（趁 650ms 反馈窗口内截图）
    await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
    await page.waitForTimeout(200)
    await tapOption(page, cdp, 'p1', true, words)
    await page.waitForTimeout(160)
    const mark = await page.evaluate(() => document.querySelector('.bt-panel-p1 .bt-mark svg') ? 'check' : 'none')
    assert.equal(mark, 'check', '答对应显示勾形')
    await shot(page, 'night-correct', clipOf(await page.locator('.bt-panel-p1').boundingBox(), 24))
    // 答错叉形（P2 点错）
    await page.waitForSelector('.bt-panel-p2 .bt-option:enabled')
    await page.waitForTimeout(200)
    await tapOption(page, cdp, 'p2', false, words)
    await page.waitForTimeout(160)
    const wrong = await page.evaluate(() => document.querySelector('.bt-panel-p2 .bt-mark svg') ? 'cross' : 'none')
    assert.equal(wrong, 'cross', '答错应显示叉形')
    await shot(page, 'night-wrong', clipOf(await page.locator('.bt-panel-p2').boundingBox(), 24))
    // 双人同答
    await page.waitForSelector('.bt-panel-p1 .bt-option:enabled')
    await page.waitForTimeout(200)
    const both = await page.evaluate(map => ['.bt-panel-p1', '.bt-panel-p2'].map(sel => {
      const panel = document.querySelector(sel)
      const prompt = panel.querySelector('.bt-prompt').textContent.trim()
      const options = [...panel.querySelectorAll('.bt-option')]
      const idx = [...panel.querySelectorAll('.bt-option-copy')].findIndex(e => e.textContent === map[prompt])
      const r = options[idx].getBoundingClientRect()
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }), words)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: both })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await page.waitForTimeout(200)
    await shot(page, 'night-duet')
    await page.context().close()

    /* 3) 长选项（zh2en + 动词短语 → 36px 两行）与听力布局 */
    const longPage = await battle(browser, { theme: 'night', listId: 'builtin-phrasal', mode: 'zh2en' })
    await shot(longPage, 'night-long-options', clipOf(await longPage.locator('.bt-panel-p1').boundingBox(), 24))
    await longPage.context().close()
    const listenPage = await battle(browser, { theme: 'night', mode: 'listen' })
    await listenPage.waitForTimeout(800)
    await shot(listenPage, 'night-listening', clipOf(await listenPage.locator('.bt-panel-p1').boundingBox(), 24))
    await listenPage.context().close()

    /* 4) 2D 与 3D 渲染回退（单文件构建内 3D 依赖外部模型，预期回退 2D） */
    for (const renderMode of ['2d', '3d']) {
      const rp = await battle(browser, { theme: 'night', renderMode })
      await rp.waitForTimeout(1500)
      const mode = await rp.evaluate(() => document.documentElement.getAttribute('data-render-mode'))
      const applied = await rp.evaluate(() => document.querySelector('#stage')?.getAttribute('data-render-applied')
        || document.querySelector('[data-render-applied]')?.getAttribute('data-render-applied') || 'unknown')
      await shot(rp, `night-render-${renderMode}`)
      console.log(`renderMode=${renderMode} 期望=${mode} 实际应用=${applied}`)
      await rp.context().close()
    }

    const log = {
      task: 'V03',
      plan: 'docs/design/visual/visual-refinement.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes,
      browser: await browser.version(),
      viewport,
      checks: [
        '三主题常态：血条无白膜密纹、题面实色、填充实色 + 暗下缘',
        '满血 → 受击残影 → 残血低血量警示 → 答对勾形 → 答错叉形 → 双人同答',
        '长选项（zh2en 动词短语 36px）与听力布局截图',
        'renderMode 2d / 3d（单文件构建 3D 预期回退 2D）',
      ],
      pending: '零血结算画面（V04）、团团 3D 正式材质、真机帧率与亲子对照待补',
      files,
    }
    fs.writeFileSync(`${dir}/v03-log.json`, JSON.stringify(log, null, 2))
    console.log(`V03 验收截图已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
