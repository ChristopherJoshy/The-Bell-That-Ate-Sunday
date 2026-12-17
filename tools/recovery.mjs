// node tools/recovery.mjs [Vite development URL]
// Fault injection is confined to a new, disposable Playwright browser profile.
import { chromium } from '@playwright/test'
import { mkdir,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const url=process.argv[2] ?? 'http://127.0.0.1:5173/'
const dir='artifacts/recovery'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',executablePath:process.env.CHROME_PATH})
const page=await browser.newPage({viewport:{width:1280,height:720}})
await page.routeWebSocket('**/*',()=>{})
page.setDefaultTimeout(15000)
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
const report={browser:browser.version(),url,errors}
const name='the-bell-that-ate-sunday'
const load=()=>page.evaluate(async()=> (await import('/src/save.ts')).load())
const reload=async()=>{
  await page.reload()
  await page.locator('#continue:enabled').waitFor()
}
const shot=label=>page.screenshot({path:dir+'/'+label+'.png'})
try{
  await page.addInitScript(()=>{
    if(sessionStorage.getItem('deny-idb'))indexedDB.open=()=>{throw new DOMException('Storage blocked','SecurityError')}
  })
  await page.goto(url)
  await page.locator('#new').waitFor()
  assert.equal(await load(),null)
  const {first,checkpoint}=await page.evaluate(async database=>{
    const {save,fresh}=await import('/src/save.ts')
    const first={...fresh(),room:1,coins:45,seen:[0,1],hp:4}
    const checkpoint={...first,room:3,coins:95,seen:[0,1,2,3],gates:[2]}
    await save(first)
    await save(checkpoint)
    const db=await new Promise((ok,fail)=>{
      const r=indexedDB.open(database)
      r.onsuccess=()=>ok(r.result)
      r.onerror=()=>fail(r.error)
    })
    const tx=db.transaction('checkpoints','readwrite')
    const store=tx.objectStore('checkpoints')
    const r=store.get('current')
    r.onsuccess=()=>store.put({...r.result,data:{...r.result.data,room:-1}},'current')
    await new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=()=>fail(tx.error)})
    db.close()
    return {first,checkpoint}
  },name)
  await reload()
  assert.deepEqual(await load(),first)
  report.indexedDBBackup=first
  for(const hp of [0,6,999]){
    await assert.rejects(page.evaluate(async data=>(await import('/src/save.ts')).save(data),{...first,hp}),/Invalid checkpoint/)
    assert.deepEqual(await load(),first)
  }
  report.rejectsInvalidHealth=true

  await page.evaluate(()=>sessionStorage.setItem('deny-idb','1'))
  await page.reload()
  await page.locator('#new').waitFor()
  await page.evaluate(async data=>{
    const {save}=await import('/src/save.ts')
    await save(data)
    await save({...data,coins:110})
  },checkpoint)
  await reload()
  assert.equal((await load()).coins,110)
  await page.evaluate(key=>localStorage.setItem(key+'.current','{bad JSON'),name)
  assert.deepEqual(await load(),checkpoint)
  report.localBackup=checkpoint
  await page.evaluate(()=>sessionStorage.removeItem('deny-idb'))
  await reload()
  assert.deepEqual(await load(),checkpoint)

  // Interrupt Continue with a required texture still in flight, then actually
  // navigate away. The second request runs with the ordinary asset loader.
  const wall='**/scene/wall.webp'
  await page.route(wall,()=>{}, {times:1})
  await Promise.all([page.waitForRequest(wall),page.locator('#continue').click()])
  assert.equal(await page.locator('.midnight').count(),0)
  assert.equal(await page.locator('body.playing').count(),0)
  await shot('interrupted')
  await reload()
  assert.deepEqual(await load(),checkpoint)
  await page.locator('#continue').click()
  await page.locator('body.playing #game canvas').waitFor()
  assert.equal(await page.locator('#room').textContent(),'Drowned Cathedral')
  assert.equal(await page.locator('#gears').textContent(),'95')
  assert.equal(await page.locator('#life').getAttribute('aria-label'),'4 of 5 health')
  await page.waitForTimeout(700)
  await shot('continued')
  assert.deepEqual(await load(),checkpoint)
  assert(await page.evaluate(key=>['current','previous'].every(k=>localStorage.getItem(key+'.'+k)===null),name))
  report.interruptedThenContinued=true
  report.fallbackMigrated=true

  await page.keyboard.press('Escape')
  await page.locator('#quit').click()
  await page.locator('#new').click()
  await page.locator('#replace').click()
  await page.locator('#skip').waitFor()
  assert.deepEqual(await load(),checkpoint)
  await page.locator('#skip').click()
  await page.locator('body.playing #game canvas').waitFor()
  const fresh=await page.evaluate(async()=> (await import('/src/save.ts')).fresh())
  assert.deepEqual(await load(),fresh)
  const keys=await page.evaluate(database=>new Promise((ok,fail)=>{
    const r=indexedDB.open(database)
    r.onerror=()=>fail(r.error)
    r.onsuccess=()=>{
      const db=r.result
      const query=db.transaction('checkpoints').objectStore('checkpoints').getAllKeys()
      query.onsuccess=()=>{ok(query.result);db.close()}
      query.onerror=()=>fail(query.error)
    }
  }),name)
  assert.deepEqual(keys,['current'])
  report.slotsAfterRestart=keys
  // Older saves could place Pip inside the owl. Keep upgrades and move to the aisle.
  await page.keyboard.press('Escape')
  await page.locator('#quit').click()
  await page.locator('#new').waitFor()
  const legacy={...first,street:{x:7.5,z:9.27,heading:0},bought:[0],fountains:[0,1,0]}
  await page.evaluate(async data=>(await import('/src/save.ts')).save(data),legacy)
  await reload()
  await page.locator('#continue').click()
  await page.locator('body.playing #game canvas').waitFor()
  assert.equal(await page.locator('#room').textContent(),'Lantern Market')
  assert.deepEqual(await load(),{...legacy,street:{...legacy.street,z:11},fountains:[0,1]})
  await page.keyboard.press('e')
  await page.locator('.shop').waitFor()
  assert.equal(await page.locator('.shop').count(),1)
  report.legacyMarketRestored=true
  assert.deepEqual(errors,[])
  await writeFile(dir+'/report.json',JSON.stringify(report,null,2)+'\n')
  console.log('IndexedDB and local backup recovery, interrupted Continue, migration and restart passed.')
}catch(error){
  await shot('failure').catch(()=>{})
  console.error(errors)
  throw error
}finally{
  await browser.close()
}
