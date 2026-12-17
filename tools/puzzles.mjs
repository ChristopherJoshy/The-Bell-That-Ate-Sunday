// Standalone check for the fountain controls, startup retry and pause artwork.
// Uses a fresh browser profile without opening an existing save.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const url=process.argv[2]??'http://127.0.0.1:5173/'
const dir='artifacts/fountains'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',executablePath:process.env.CHROME_PATH})
const page=await browser.newPage({viewport:{width:1280,height:720}})
const errors=[]
page.setDefaultTimeout(10000)
page.on('pageerror',error=>errors.push(error.message))
await page.routeWebSocket('**/*',()=>{})
const shot=name=>page.screenshot({path:dir+'/'+name+'.png'})
try {
  await page.route('**/src/main.ts*',route=>route.abort(),{times:1})
  await page.goto(url)
  const retry=page.getByRole('button',{name:'Try again'})
  await retry.waitFor()
  assert(await retry.evaluate(b=>b===document.activeElement))
  await page.waitForLoadState('networkidle')
  await shot('startup-error')
  await retry.click()
  await page.locator('#new').waitFor()
  await page.locator('#new').click()
  await page.locator('#skip').click()
  await page.locator('body.playing').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('.sheet.pause').waitFor()
  await page.waitForLoadState('networkidle')
  await shot('pause')
  const assets=await page.locator('.sheet.pause').evaluate(el=>getComputedStyle(el,'::before').backgroundImage)
  assert.match(assets,/sunday-ride/)
  assert.match(assets,/sunday-bell/)

  // Isolate the puzzle controls from the locations of the district entrances.
  async function open(id) {
    await page.evaluate(async id=>{
      const {mountPuzzle}=await import('/src/puzzles.ts')
      const {Sound}=await import('/src/sound.ts')
      const root=document.getElementById('ui')
      const sound=new Sound()
      sound.unlock()
      const end=label=>()=>{root.textContent=label;sound.pause(true)}
      mountPuzzle(root,id,sound,end('solved'),end('closed'))
    },id)
  }
  const dials=page.locator('.dial')
  const bells=page.locator('.note')
  for(const [id,solution] of [[0,[1,2,1]],[3,[2,3,2,3]]]) {
    await open(id)
    await page.keyboard.press('ArrowRight')
    assert(await dials.nth(1).evaluate(el=>el===document.activeElement))
    await page.keyboard.press('Enter')
    assert.match(await dials.nth(1).getAttribute('aria-label'),/Points to 12/)
    await page.locator('.replay').click()
    await page.locator('.hint').click()
    assert(await dials.first().evaluate(el=>el===document.activeElement))
    await shot('clocks-'+id)
    for(const [i,n] of solution.entries()){
      for(let turn=0;turn<n;turn++)await dials.nth(i).click()
    }
    assert.equal(await page.locator('#ui').innerText(),'solved')
  }
  for(const [id,answer] of [[1,[0,2,1,0]],[7,[2,1,0,2,0,1]]]){
    await open(id)
    await page.getByText(/Your turn/).waitFor()
    await bells.nth(answer[0]).click()
    await bells.nth(0).click()
    await page.getByText(/Try note 2/).waitFor()
    await page.locator('.replay').click()
    await page.locator('.hint').click()
    await shot('bells-'+id)
    for(const i of answer.slice(1))await bells.nth(i).click()
    assert.equal(await page.locator('#ui').innerText(),'solved')
  }
  await open(7)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#ui').innerText(),'closed')
  assert.deepEqual(errors,[])
  console.log('Startup retry, pause art, linked clocks, forward and reverse tunes, reset, hints and exit passed.')
} finally {
  await browser.close()
}
