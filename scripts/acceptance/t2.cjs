// 运行前生成 dist-t2 的两个单文件。仅使用外部 Playwright 与本机 Chromium。
const { chromium }=require('playwright-core')
const { pathToFileURL }=require('node:url')
const assert=require('node:assert/strict')
const fs=require('node:fs')
async function run() {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/google-chrome'})
  try {
    const reports={}
    for(const mode of ['index','webgpu']) {
      const page=await browser.newPage({viewport:{width:1920,height:1080},offline:true,hasTouch:true,deviceScaleFactor:0.5})
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.text().slice(0,220))})
      await page.goto(pathToFileURL('dist-t2/'+mode+'.html').href)
      await page.waitForFunction(()=>!document.querySelector('output').innerText.includes('准备'))
      const get=()=>page.locator('output').innerText()
      const label=await get()
      console.log(mode,label)
      assert.ok(label.startsWith(mode==='index'?'WebGL2':'WebGPU'),label)
      const click=async text=>page.getByRole('button',{name:text,exact:true}).tap()
      await page.screenshot({path:'dist-t2/'+mode+'.png'})
      async function sample(name) {
        await click('测帧时')
        await page.waitForFunction(()=>document.querySelector('output').innerText.includes('P95'),null,{timeout:60000})
        reports[mode+' '+name]=await get()
        console.log(name,await get())
      }
      await sample('待机')
      await click('大招')
      await sample('大招')
      await click('低特效')
      await sample('低特效大招')
      await click('低特效')
      await click('待机')
      await click('黄金皇冠')
      await page.screenshot({path:'dist-t2/'+mode+'-crown.png'})
      for(const suit of await page.locator('#suits button').allTextContents()) {
        await click(suit)
        assert.ok((await get()).includes(suit))
      }
      for(const action of await page.locator('#actions button').allTextContents()) {
        await click(action)
        assert.ok((await get()).includes(action))
      }
      await click('待机')
      await click('暂停')
      for(const suit of await page.locator('#suits button').allTextContents()) {
        await click(suit)
        const download=page.waitForEvent('download')
        await click('保存姿态')
        const image=await download
        const src=fs.readFileSync(await image.path()).toString('base64')
        assert.ok(await page.evaluate(async data=>{
          const img=new Image()
          img.src='data:image/png;base64,'+data
          await img.decode()
          const canvas=document.createElement('canvas')
          canvas.width=90;canvas.height=56
          const ctx=canvas.getContext('2d')
          ctx.drawImage(img,0,0,90,56)
          const pixels=ctx.getImageData(0,0,90,56).data
          return pixels[3]===0 && pixels.filter((n,i)=>i%4===3 && n>200).length>400
        },src),'透明姿态导出失败')
        await image.saveAs('dist-t2/'+mode+'-'+suit+'.png')
      }
      await click('低特效')
      await page.locator('#pause').press('Enter')
      await click('看细节')
      await click('待机')
      await page.screenshot({path:'dist-t2/'+mode+'-detail.png'})
      assert.deepEqual(errors,[])
      await page.close()
    }
    const fallback=await browser.newPage({offline:true})
    await fallback.addInitScript(()=>{
      const context=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:context.call(this,type,...args)
      }
    })
    await fallback.goto(pathToFileURL('dist-t2/index.html').href)
    await fallback.getByText('静态预览',{exact:false}).waitFor()
    assert.ok(await fallback.locator('img').isVisible())
    fs.writeFileSync('dist-t2/frames.json',JSON.stringify(reports,null,2))
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
