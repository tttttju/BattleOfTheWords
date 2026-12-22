// 在 word-arena 运行，需外部 playwright-core 与 Chromium（环境同 scripts/acceptance/a06.cjs）。
// 用法：NODE_PATH=<playwright-core 所在 node_modules> node scripts/acceptance/v01.cjs
// V01（docs/design/visual/visual-refinement.md §4）：同一构建采集大厅基线，
// 对照 原版 / A（主按钮试样）/ B（A + 今日修炼、标题、次入口试样）。
// 试样 CSS 位于 src/styles/screens.css 末尾 v1a / v1b 块，验收后整块移除。
const { chromium } = require('playwright-core')
const fs = require('node:fs')
const { createHash } = require('node:crypto')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

const dir = '_reports/v01'
fs.mkdirSync(dir, { recursive: true })
const file = 'dist/单词擂台.html'
const sha = createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12)
const viewport = { width: 1920, height: 1080 }
const themes = ['night', 'academy', 'sunset']
const variants = ['base', 'a', 'b']
const actionFace = { night: 'rgb(217, 182, 115)', academy: 'rgb(36, 94, 80)', sunset: 'rgb(230, 184, 121)' }
const crops = [
  { key: 'today', sel: '.sc-home-today', pad: 28 },
  { key: 'quick', sel: '.sc-home-quick-row', pad: 28 },
  { key: 'title', sel: '.sc-logo-zh', pad: 56 },
  { key: 'sub', sel: '.sc-home-sub-row', pad: 28 },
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

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
  })
  try {
    for (const theme of themes) {
      const page = await browser.newPage({ viewport, hasTouch: true })
      page.setDefaultTimeout(12000)
      await page.addInitScript(t => {
        localStorage.setItem('wordarena.settings.v1', JSON.stringify({
          chars: { p1: 'blaze', p2: 'frost' }, lastListId: 'builtin-animals', muted: false, bgm: true,
          theme: t,
          config: { maxHp: 2000, timePerQuestion: 10, mode: 'en2zh' },
        }))
      }, theme)
      await page.goto(pathToFileURL(file).href)
      await page.waitForSelector('.sc-user-card, .sc-home')
      if (await page.locator('.sc-user-card').count()) {
        await page.locator('.sc-user-guest').tap() // 新游客：从选人页以游客身份进大厅
      }
      await page.waitForSelector('.sc-home')
      await page.waitForTimeout(1500) // 等入场动画与角色进台
      assert.ok(await page.locator('.sc-home-solo').isVisible(), '大厅主按钮应可见')

      for (const variant of variants) {
        await page.evaluate(v => {
          const root = document.querySelector('.sc-home')
          root.classList.remove('v1a', 'v1b')
          if (v !== 'base') root.classList.add('v1' + v)
        }, variant)
        await page.waitForTimeout(350) // 等背景 140ms 过渡走完再读样式与截图
        // 试样是否真正生效：A/B 主按钮应为哑光实色（轮询等过渡结束）
        if (variant === 'a' || variant === 'b') {
          let face = ''
          for (let i = 0; i < 10; i++) {
            face = await page.evaluate(() => getComputedStyle(document.querySelector('.sc-home-solo')).backgroundColor)
            if (face === actionFace[theme]) break
            await page.waitForTimeout(150)
          }
          assert.equal(face, actionFace[theme], theme + ' 主按钮试样应为 ' + actionFace[theme])
        }
        await shot(page, `${theme}-${variant}`)
        if (theme !== 'night') continue
        for (const c of crops) {
          const box = await page.locator(c.sel).boundingBox()
          await shot(page, `${theme}-${variant}-${c.key}`, clipOf(box, c.pad))
        }
        // 模拟按压态（V01 打样记录，不替代真实手指验收）
        if (variant === 'a') {
          await page.evaluate(() => document.querySelector('.sc-home-solo').classList.add('pressed'))
          const box = await page.locator('.sc-home-quick-row').boundingBox()
          await shot(page, 'night-a-quick-pressed', clipOf(box, 28))
          await page.evaluate(() => document.querySelector('.sc-home-solo').classList.remove('pressed'))
        }
        // 模拟已达标态（仅样式打样，非真实存档）
        if (variant === 'b') {
          await page.evaluate(() => {
            const t = document.querySelector('.sc-home-today')
            t.classList.add('is-done')
            t.dataset.stage = 'done'
          })
          const box = await page.locator('.sc-home-today').boundingBox()
          await shot(page, 'night-b-today-done', clipOf(box, 28))
          await page.evaluate(() => {
            const t = document.querySelector('.sc-home-today')
            t.classList.remove('is-done')
            delete t.dataset.stage
          })
        }
      }
      await page.context().close()
    }
    const log = {
      task: 'V01',
      plan: 'docs/design/visual/visual-refinement.md',
      date: new Date().toISOString(),
      sha,
      browser: await browser.version(),
      viewport,
      themes,
      variants,
      variantsNote: {
        base: '原版（无试样类）',
        a: 'v1a：主按钮哑光材质（§2.3）',
        b: 'v1b：A + 今日修炼书封底、标题减重、次入口静音化（§3.1）',
      },
      simulated: ['night-a-quick-pressed（按压类）', 'night-b-today-done（已达标类）'],
      pending: '三状态（新游客/可复习/已达标）真实存档、亲子观察与真机记录待补',
      files,
    }
    fs.writeFileSync(`${dir}/v01-log.json`, JSON.stringify(log, null, 2))
    console.log(`V01 基线已采集：${files.length} 张 -> ${dir}/（构建 ${sha}，${await browser.version()}）`)
  } finally {
    await browser.close()
  }
}

main().catch(e => {
  console.error(e)
  process.exitCode = 1
})
