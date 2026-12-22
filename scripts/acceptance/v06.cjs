// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v06.cjs
//       BUILD_FILE=<构建产物> 可选，默认 dist/星火学院.html
// V06（docs/design/visual/visual-craft.md §三）：主按钮材质同构图打样——
// A 现版 / B 细边 / C 细边加纹理，三主题全图 + 原尺寸局部 + 960×540 远观图，
// 并核对同构图（按钮包围盒一致）、按压、键盘焦点与试样生效。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v06'
fs.mkdirSync(dir, { recursive: true })
const file = process.env.BUILD_FILE || 'dist/星火学院.html'
const buildBuf = fs.readFileSync(file)
const sha = createHash('sha256').update(buildBuf).digest('hex').slice(0, 12)
const shaFull = createHash('sha256').update(buildBuf).digest('hex')
const viewport = { width: 1920, height: 1080 }
const themes = ['night', 'academy', 'sunset']
const variants = ['a', 'b', 'c'] // a=现版 b=v6b 细边 c=v6c 细边加纹理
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

async function lobby(browser, theme, wide) {
  const page = await browser.newPage({ viewport: wide ? { width: 960, height: 540 } : viewport, hasTouch: true })
  page.setDefaultTimeout(12000)
  await page.addInitScript(t => {
    localStorage.setItem('wordarena.settings.v1', JSON.stringify({
      chars: { p1: 'blaze', p2: 'frost' }, muted: false, bgm: true,
      theme: t, names: { p1: '游客', p2: '' },
      config: { maxHp: 3000, timePerQuestion: 10, mode: 'en2zh' },
    }))
  }, theme)
  await page.goto(pathToFileURL(file).href)
  await page.waitForSelector('.sc-user-card, .sc-home')
  if (await page.locator('.sc-user-card').count()) await page.locator('.sc-user-guest').tap()
  await page.waitForSelector('.sc-home')
  await page.waitForTimeout(1500)
  return page
}

async function setVariant(page, v) {
  await page.evaluate(v => {
    const root = document.querySelector('.sc-home')
    root.classList.remove('v6b', 'v6c')
    if (v === 'b') root.classList.add('v6b')
    if (v === 'c') root.classList.add('v6c')
  }, v)
  await page.waitForTimeout(350) // 等过渡结束
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    for (const theme of themes) {
      const page = await lobby(browser, theme)
      const baseBox = await page.locator('.sc-home-solo').boundingBox()
      // 选型后 v6b/v6c 试样已删除：对转正构建只复验 A（现版），对照样张见 v06-log
      const probeBase = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-home-solo')).boxShadow)
      await page.evaluate(() => document.querySelector('.sc-home').classList.add('v6b'))
      const probeB = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-home-solo')).boxShadow)
      await page.evaluate(() => document.querySelector('.sc-home').classList.remove('v6b'))
      const sampling = probeB !== probeBase
      for (const v of (sampling ? variants : ['a'])) {
        await setVariant(page, v)
        // 试样生效核对
        const probe = await page.evaluate(v => {
          const s = document.querySelector('.sc-home-solo')
          const cs = getComputedStyle(s)
          const pa = getComputedStyle(s, '::after')
          return {
            shadow: cs.boxShadow,
            after: pa.content + '/' + pa.opacity + '/' + pa.backgroundImage,
          }
        }, v)
        if (v === 'a') assert.ok(probe.after.startsWith('none'), 'A 现版不应有纹理层')
        if (v === 'b') assert.ok(/12px/.test(probe.shadow) && /rgba\(0, 0, 0, 0.16\)/.test(probe.shadow), 'B 应使用 12px/黑16% 软影：' + probe.shadow)
        if (v === 'c') {
          assert.ok(/12px/.test(probe.shadow) && /rgba\(0, 0, 0, 0.16\)/.test(probe.shadow), 'C 应继承 B 的软影')
          assert.ok(/data:image/.test(probe.after), 'C 底面应有静态纹理层')
          assert.ok(parseFloat(probe.after.split('/')[1]) <= 0.04, '纹理不透明度不得超过 4%')
        }
        // 同构图：按钮包围盒与 A 完全一致
        const box = await page.locator('.sc-home-solo').boundingBox()
        for (const k of ['x', 'y', 'width', 'height']) {
          assert.ok(Math.abs(box[k] - baseBox[k]) < 0.5, `${theme}/${v} 与 A 构图不一致（${k}: ${box[k]} vs ${baseBox[k]}）`)
        }
        await shot(page, `${theme}-${v}`)
        const crop = await page.locator('.sc-home-quick-row').boundingBox()
        await shot(page, `${theme}-${v}-quick`, clipOf(crop, 28))
        // 按压态（pressed 类模拟）
        if (v !== 'a') {
          await page.evaluate(() => document.querySelector('.sc-home-solo').classList.add('pressed'))
          await page.waitForTimeout(120)
          await shot(page, `${theme}-${v}-quick-pressed`, clipOf(crop, 28))
          await page.evaluate(() => document.querySelector('.sc-home-solo').classList.remove('pressed'))
          await page.waitForTimeout(120)
        }
      }
      await page.context().close()

      // 远观图：960×540 视口，舞台等比缩至一半
      for (const v of variants) {
        const far = await lobby(browser, theme, true)
        await setVariant(far, v)
        await shot(far, `${theme}-${v}-far`)
        await far.context().close()
      }
    }

    /* 键盘焦点环在 B/C 下不裁切（星夜） */
    const focusPage = await lobby(browser, 'night')
    await setVariant(focusPage, 'c')
    let focused = ''
    for (let i = 0; i < 40; i++) {
      focused = await focusPage.evaluate(() => (document.activeElement ? document.activeElement.className : ''))
      if (focused.includes('sc-home-solo')) break
      await focusPage.keyboard.press('Tab')
      await focusPage.waitForTimeout(40)
    }
    assert.ok(focused.includes('sc-home-solo'), '应能 Tab 到主按钮')
    const ring = await focusPage.evaluate(() => {
      const s = document.querySelector('.sc-home-solo')
      const cs = getComputedStyle(s)
      return { width: cs.outlineWidth, offset: cs.outlineOffset }
    })
    assert.equal(ring.width, '4px', '焦点环应为 4px')
    await shot(focusPage, 'night-c-focus', clipOf(await focusPage.locator('.sc-home-quick-row').boundingBox(), 40))
    await focusPage.context().close()

    const log = {
      task: 'V06',
      plan: 'docs/design/visual/visual-craft.md',
      date: new Date().toISOString(),
      buildFile: file,
      sha,
      shaFull,
      buildBytes: buildBuf.length,
      browser: await browser.version(),
      viewport,
      variants: { a: '现版（V05 后稳定布局）', b: 'v6b 细边', c: 'v6c 细边加 --grain 纹理 2%（上限 4%）' },
      checks: ['三主题 A/B/C 全图 + 原尺寸局部 + 960×540 远观', '同构图断言（包围盒一致）', '按压态与键盘焦点', '试样生效与不透明度上限'],
      pending: 'A/B/C 保留方案由亲子对照与用户决定，淘汰样删除后记录到项目计划',
      files,
    }
    fs.writeFileSync(`${dir}/v06-log.json`, JSON.stringify(log, null, 2))
    console.log(`V06 打样已采集：${files.length} 张 -> ${dir}/（构建 ${sha}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
