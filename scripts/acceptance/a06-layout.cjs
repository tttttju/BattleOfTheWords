// 在 scripts/acceptance/a06.cjs 生成旧版文件后，对照两版听力题和中文选项。
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
async function run(){
  const browser=await chromium.launch()
  try{
    for(const version of ['old','new']){
      const p=await browser.newPage({viewport:{width:1280,height:720},offline:true})
      await p.addInitScript(()=>localStorage.setItem('wordarena.settings.v1',JSON.stringify({
        chars:{p1:'blaze',p2:'frost'},lastListId:'builtin-animals',
        config:{maxHp:2000,timePerQuestion:10,mode:'listen'}
      })))
      await p.goto(pathToFileURL(version==='old'?'_reports/a06/old.html':'dist/星火学院.html').href)
      for(const name of ['开始对战','开战'])await p.getByRole('button',{name}).first().click({timeout:5000})
      await p.waitForTimeout(7200)
      const metrics=await p.evaluate(()=>{
        const ctx=document.createElement('canvas').getContext('2d')
        return [...document.querySelectorAll('.bt-prompt,.bt-option-copy')].map(el=>{
          const s=getComputedStyle(el)
          ctx.font=s.fontWeight+' '+s.fontSize+' '+s.fontFamily
          const m=ctx.measureText(el.textContent)
          const range=document.createRange()
          range.selectNodeContents(el)
          const r=range.getBoundingClientRect()
          const scale=document.querySelector('.bt-question-panel').getBoundingClientRect().width/900
          const box=el.getBoundingClientRect()
          const baseline=(r.y-box.y)/scale+m.fontBoundingBoxAscent
          return {text:el.textContent,size:parseFloat(s.fontSize),client:el.clientHeight,scroll:el.scrollHeight,extra:el.scrollWidth-el.clientWidth,
            top:Math.round(baseline-m.actualBoundingBoxAscent),bottom:Math.round(box.height/scale-baseline-m.actualBoundingBoxDescent)}
        })
      })
      const options=metrics.filter((_,i)=>i%5!==0)
      console.log(version,options)
      assert.equal(options.length,8)
      assert.ok(options.every(o=>o.size===44 && o.extra===0))
      if(version==='new') assert.ok(options.every(o=>o.top>=0 && o.bottom>=0 && o.scroll===o.client))
      require('node:fs').writeFileSync('_reports/a06/'+version+'-layout.json',JSON.stringify(metrics))
      await p.screenshot({path:'_reports/a06/'+version+'-listen.jpg'})
      await p.context().close()
    }
  }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
