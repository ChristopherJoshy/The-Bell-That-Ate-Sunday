// node tools/screens.mjs [http://127.0.0.1:5173/] [output-directory]
import assert from 'node:assert/strict'
import { mkdir,writeFile } from 'node:fs/promises'
import { chromium,devices } from '@playwright/test'

const url = process.argv[2] ?? 'http://127.0.0.1:5173/'
const dir = process.argv[3] ?? 'artifacts/screens'
await mkdir(dir,{ recursive:true })
const browser = await chromium.launch({
  headless:true, channel:'chrome',
  executablePath:process.env.CHROME_PATH,
})
const errors = []
const check = page => {
  page.setDefaultTimeout(15000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
}
const shot = (page,name) => page.screenshot({path:dir+'/'+name+'.png'})
async function checkController(){
  const p=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
  await p.routeWebSocket('**/*',()=>{})
  check(p)
  await p.addInitScript(()=>{
    const pad={connected:true,buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,0]}
    Object.defineProperty(navigator,'getGamepads',{value:()=>[pad]})
  })
  const press=button=>p.evaluate(async index=>{
    const key=navigator.getGamepads()[0].buttons[index]
    const frame=()=>new Promise(requestAnimationFrame)
    key.pressed=true
    await frame()
    await frame()
    key.pressed=false
    await frame()
  },button)
  await p.goto(url)
  await p.locator('#settings').click()
  await press(13)
  const music=p.getByRole('slider',{name:'Music'})
  assert(await music.evaluate(el=>document.activeElement===el))
  await press(15)
  assert.equal(await music.inputValue(),'70')
  await press(0)
  assert(await music.isVisible())
  await press(1)
  await press(0)
  const midnight=p.locator('.midnight canvas')
  await midnight.waitFor()
  const first=await midnight.evaluate(el=>el.toDataURL())
  await press(0)
  await p.waitForTimeout(220)
  assert.equal(await midnight.evaluate(el=>el.toDataURL()),first)
  assert.equal(await p.locator('.midnight small').innerText(),'2 / 4')
  await press(1)
  await p.locator('body.playing #game canvas').waitFor()
  await p.waitForFunction(()=>document.querySelector('#hint').textContent.includes('RB · Descend'))
  await press(8)
  await p.locator('section.map svg .player').waitFor()
  await press(8)
  await p.locator('body.playing #game canvas').waitFor()
  await p.waitForFunction(()=>document.querySelector('#hint').textContent.includes('RB · Descend'))
  await p.keyboard.press('a')
  await p.waitForFunction(()=>document.querySelector('#hint').textContent.includes('E · Descend'))
  await p.close()
}
try {
  const p=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'no-preference'})
  await p.routeWebSocket('**/*',()=>{})
  check(p)
  await p.goto(url)
  await p.locator('#new').waitFor()
  await p.locator('.title-art').evaluate(img=>img.decode())
  await p.evaluate(()=>document.fonts.ready)
  assert(await p.locator('#continue').isDisabled())
  await shot(p,'title')
  await p.locator('#settings').click()
  const toggle=p.getByRole('switch',{name:'Captions'})
  await toggle.click()
  assert.equal(await toggle.getAttribute('aria-checked'),'false')
  await toggle.click()
  await shot(p,'settings')
  await p.keyboard.press('Escape')
  await p.locator('#new').click()
  const midnight=p.locator('.midnight')
  const motion=await midnight.evaluate(async el=>{
    const canvas=el.querySelector('canvas')
    const first=canvas.toDataURL()
    await new Promise(r=>setTimeout(r,270))
    return [getComputedStyle(el).backgroundColor,getComputedStyle(el.querySelector('p')).color,
      first!==canvas.toDataURL()]
  })
  assert.deepEqual(motion,['rgb(0, 0, 0)','rgb(255, 255, 255)',true])
  await p.waitForFunction(()=>getComputedStyle(document.querySelector('.midnight p span')).opacity==='1')
  assert.equal(await midnight.locator('small').innerText(),'1 / 4')
  await shot(p,'loading')
  for(let page=2;page<=4;page++){
    await p.locator('#turn').click()
    assert.equal(await midnight.locator('small').innerText(),page+' / 4')
  }
  assert.equal(await p.locator('#turn').innerText(),'Find Nell')
  await p.keyboard.press('Enter')
  const canvas=p.locator('body.playing #game canvas')
  await canvas.waitFor()
  await p.waitForFunction(()=>document.querySelector('#hint').textContent.includes('E · Descend'))
  const sample=await canvas.evaluate(async c=>{
    const gl=c.getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
    const frame=()=>new Promise(requestAnimationFrame)
    // Exclude the entry fade and count frame intervals, not the initial callback.
    await new Promise(r=>setTimeout(r,750))
    const start=await frame()
    let last=start
    const gaps=[]
    do {
      const next=await frame()
      gaps.push(next-last)
      last=next
    } while(last-start<6000)
    gaps.sort((a,b)=>a-b)
    return {renderer,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],
      elapsedMs:Math.round(last-start),frames:gaps.length,rafFps:+(gaps.length*1000/(last-start)).toFixed(1),
      p95Ms:+gaps[Math.floor(gaps.length*.95)].toFixed(1),maxMs:+gaps.at(-1).toFixed(1)}
  })
  console.log('Belfry Row idle',sample)
  assert.deepEqual(sample.buffer,[1920,1080])
  await shot(p,'game')
  await p.keyboard.press('m')
  const marker=p.locator('section.map svg .player')
  await marker.waitFor()
  assert.equal(await p.locator('section.map h1').textContent(),'Belfry Row')
  await shot(p,'map')
  await p.click('#atlas')
  await p.locator('.map [aria-current="location"]',{hasText:'Belfry Row'}).waitFor()
  await shot(p,'map-world')
  await p.click('#atlas')
  await marker.waitFor()
  assert.equal(await p.locator('section.map h1').textContent(),'Belfry Row')
  await p.keyboard.press('Escape')
  await canvas.waitFor()
  await p.keyboard.press('Escape')
  await p.locator('#quit').click()
  await p.locator('#new').click()
  await p.mouse.move(0,0)
  assert.equal(await midnight.evaluate(el=>document.activeElement.id),'back')
  await shot(p,'restart')
  await p.keyboard.press('Escape')
  assert(await p.locator('#continue').isVisible())
  await p.locator('#new').click()
  await p.locator('#cancel').click()
  assert(await p.locator('#continue').isVisible())
  await p.locator('#new').click()
  assert.equal(await p.locator('#back').innerText(),'Continue my journey')
  await p.keyboard.press('Enter')
  await canvas.waitFor()
  assert.equal(await p.locator('#turn').count(),0)
  await p.reload()
  await p.locator('#continue').click()
  await canvas.waitFor()
  await p.close()
  await checkController()

  for(const [label,model] of [['phone','iPhone 13'],['tablet','iPad Pro 11']]){
    const mobile=await browser.newPage({...devices[model],defaultBrowserType:undefined})
    check(mobile)
    const downloads=[]
    mobile.on('request',r=>downloads.push(new URL(r.url()).pathname))
    await mobile.goto(url,{waitUntil:'networkidle'})
    assert.equal(await mobile.locator('#unsupported').innerText(),'Sorry, this game isn’t supported on mobile. Please use a PC.')
    assert.deepEqual(downloads.filter(path=>/\/(src|assets)\/(main|view|game)|\.(glb|wasm)$|three|rapier|\/scene\/(?!bell\.webp)/.test(path)),[])
    await shot(mobile,label)
    await mobile.close()
  }
  assert.deepEqual(errors,[])
  const report={browser:browser.version(),url,scene:'Belfry Row, idle',...sample,errors}
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2)+'\n')
  console.log('Title, settings, story, area and world maps, restart cancel, both Continue paths, gamepad, reduced motion, phone and tablet passed.')
}finally{
  await browser.close()
}
