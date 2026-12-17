// Vite + disposable Chrome. Start at New Game and use normal controls throughout.
import { chromium } from '@playwright/test'
import assert from 'node:assert/strict'

const url=process.argv[2]??'http://127.0.0.1:5173/'
const browser=await chromium.launch({channel:'chrome',executablePath:process.env.CHROME_PATH})
try {
  const page=await browser.newPage({viewport:{width:960,height:540}})
  const errors=[]
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.routeWebSocket('**/*',()=>{})
  // Observe movement on roofs and in town without changing the game clock.
  await page.route(/\/src\/main\.ts(?:\?.*)?$/,async route=>{
    const response=await route.fetch()
    await route.fulfill({response,body:await response.text()+
      '\nwindow.runner=()=>({x:game.player.x,grounded:game.player.grounded,vy:game.player.vy,street:game.data.street})\n'})
  })
  const room=name=>page.waitForFunction(name=>document.body.classList.contains('playing')&&
    document.querySelector('#room').textContent===name,name)
  const hint=text=>page.locator('#hint').filter({hasText:text}).waitFor()
  const use=()=>page.keyboard.press('e')
  async function approach(key,text){
    await page.keyboard.down(key)
    await hint(text)
    await page.keyboard.up(key)
    await use()
  }
  async function walkUntil(key,condition){
    await page.keyboard.down(key)
    await page.waitForFunction(condition)
    await page.keyboard.up(key)
  }
  async function bridge(key,roof){
    await page.keyboard.down(key)
    await page.waitForFunction(key=>{
      const {street}=window.runner()
      return street&&(key==='a'?street.x < -4:street.x > 36)
    },key)
    await room(roof)
    await page.keyboard.up(key)
    const data=await saved()
    assert.equal(data.street,undefined)
    assert.equal(data.x,2.85)
  }
  const coins=async()=>Number(await page.locator('#gears').textContent())
  const saved=()=>page.evaluate(async()=>(await import('/src/save.ts')).load())
  await page.goto(url)
  await page.click('#new')
  await page.click('#skip')
  await room('Belfry Row')
  await hint('Descend to Belfry Square')
  await use()
  await room('Belfry Square')
  const initial=await coins()
  await walkUntil('d',()=>window.runner().street.x>=7.4)
  assert.doesNotMatch(await page.locator('#hint').textContent(),/Trade with the owl/)
  await approach('d','Wake the fountain')
  for(const i of [0,1,1,2])await page.locator('.dial').nth(i).click()
  await page.getByText(/Wake another fountain/).waitFor()
  await page.click('#back')
  await page.waitForFunction(n=>Number(document.querySelector('#gears').textContent)===n,initial+25)
  await bridge('a','Belfry Row')

  // Cross the four gaps. The only market is in the district below Lantern Roofs.
  await page.keyboard.down('d')
  for(const x of [9.3,14.4,19.8,26]){
    await page.waitForFunction(x=>window.runner().grounded&&window.runner().x>=x,x)
    await page.keyboard.down('Space')
    await page.waitForFunction(()=>window.runner().vy<0)
    await page.keyboard.up('Space')
  }
  await room('Lantern Market')
  await page.keyboard.up('d')
  await walkUntil('d',()=>window.runner().street.x>=7.4)
  await hint('Trade with the owl')
  const balance=await coins()
  await approach('d','Wake the fountain')
  await page.getByText(/Your turn/).waitFor()
  for(const i of [0,2,1,0])await page.locator('.note').nth(i).click()
  await page.click('#travel-0')
  await room('Belfry Square')
  await hint('Travel by fountain')
  assert.equal(await coins(),balance+25)
  const before=await saved()
  assert.deepEqual(before.fountains,[0,1])
  assert.equal(before.room,0)
  assert.deepEqual(before.street,{x:16,z:14,heading:0})

  await page.reload()
  await page.click('#continue')
  await room('Belfry Square')
  assert.deepEqual(await saved(),before)
  await page.keyboard.press('m')
  await page.locator('section.map svg .player').waitFor()
  assert.equal(await page.locator('section.map h1').textContent(),'Belfry Square')
  assert.equal(await page.locator('.map-key').textContent(),'2 / 4 fountains')
  const fountain=page.locator('.map svg text',{hasText:'Fountain'})
  await fountain.waitFor()
  await page.click('#atlas')
  await page.locator('.map [aria-current="location"]',{hasText:'Belfry Square'}).waitFor()
  await page.click('#atlas')
  await fountain.waitFor()
  assert.equal(await page.locator('.map-key').textContent(),'2 / 4 fountains')
  await page.keyboard.press('Escape')
  await hint('Travel by fountain')
  await use()
  await page.click('#travel-1')
  await room('Lantern Market')
  assert.equal(await coins(),balance+25)
  // Round the south side of the fountain, then line up with the east bridge.
  await walkUntil('d',()=>window.runner().street.x>=20)
  await walkUntil('w',()=>window.runner().street.z<=11.1)
  await bridge('d','Lantern Roofs')
  await hint('Descend to Lantern Market')
  await use()
  await room('Lantern Market')
  await bridge('a','Lantern Roofs')
  assert.deepEqual(errors,[])
  console.log('Ladders, both bridge exits, the market, two fountains, travel, Continue and map passed.')
}finally{
  await browser.close()
}
