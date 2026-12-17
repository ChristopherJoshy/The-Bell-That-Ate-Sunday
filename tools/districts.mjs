// Run against Vite in a disposable profile. Render the production View
// independently of the save slots so every district can be checked at once.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const url=process.argv[2]??'http://127.0.0.1:5173/'
const dir='artifacts/districts'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',executablePath:process.env.CHROME_PATH})
try{
  const p=await browser.newPage({viewport:{width:1920,height:1080}})
  const errors=[]
  p.on('pageerror',error=>errors.push(error.message))
  p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await p.routeWebSocket('**/*',()=>{})
  await p.route(url,route=>route.fulfill({contentType:'text/html',body:'<style>body{margin:0}</style><main></main>'}))
  await p.goto(url)
  await p.evaluate(async()=>{
    const {View}=await import('/src/view.ts')
    const {Game}=await import('/src/game.ts')
    const {fresh}=await import('/src/save.ts')
    const {preferences}=await import('/src/settings.ts')
    const view=new View(document.querySelector('main'))
    window.show=async ({room,street})=>{
      const game=await Game.create({...fresh(),room,street},{scene(){}})
      await view.load(game)
      preferences.motion=true
      // Sample an unobstructed patch of paving, away from Pip and the jets.
      function sample(){
        view.draw(.52)
        const gl=view.renderer.getContext()
        const pixel=new Uint8Array(64*64*4)
        gl.readPixels(650,360,64,64,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
        let sum=0
        for(let i=0;i<pixel.length;i+=4)sum+=pixel[i]+pixel[i+1]+pixel[i+2]
        return sum
      }
      const first=sample(),second=sample()
      preferences.motion=false
      const stopped=sample(),still=sample()
      preferences.motion=true
      // Let the tram come back from its far stop for the clocktower shot.
      view.draw(street?.5:24.8)
      game.dispose()
      return {first,second,stopped,still}
    }
  })
  for(const room of [0,1,3,7,2]){
    const street=room===2?undefined:{x:13,z:11,heading:Math.PI/2}
    const sample=await p.evaluate(config=>window.show(config),{room,street})
    await p.screenshot({path:dir+'/'+room+'.png'})
    console.log(room,sample)
    assert.deepEqual(errors,[])
    assert.ok(sample.first>0)
    if(street){
      assert.notEqual(sample.first,sample.second)
      assert.equal(sample.stopped,sample.still)
    }
  }
}finally{
  await browser.close()
}
