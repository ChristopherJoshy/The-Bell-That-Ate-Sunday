// Render the identical frame with one source disabled at a time. Pixel
// differences exclude the HTML HUD and are measured on the WebGL canvas.
import { chromium } from '@playwright/test'
import { mkdir,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='artifacts/lighting'
await mkdir(dir,{recursive:true})
const browser=await chromium.launch({channel:'chrome',executablePath:process.env.CHROME_PATH})
try{
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())})
  await page.goto(process.argv[2]||'http://127.0.0.1:5173/')
  await page.locator('#new').waitFor()
  const results=await page.evaluate(async()=>{
    const [{View},{Game},{fresh},{Sound}]=await Promise.all([
      import('/src/view.ts'),import('/src/game.ts'),import('/src/save.ts'),import('/src/sound.ts')
    ])
    const root=document.querySelector('#game')
    root.hidden=false
    const view=new View(root)
    const {scene,camera,renderer}=view
    const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    function sample(){
      renderer.render(scene,camera)
      const pixels=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL readback error')
      return pixels
    }
    const shots=[]
    for(const [room,x] of [[0,1.34],[1,6.73],[3,1.26],[6,4],[8,2.35]]){
      const game=await Game.create({...fresh(),room,x},new Sound())
      await view.load(game)
      const lit=sample()
      const measures={room:game.room.name}
      const sun=scene.children.find(o=>o.isDirectionalLight)
      const lights=scene.children.filter(o=>o.isPointLight)
      const hero=scene.getObjectByName('Hood').localToWorld(camera.position.clone().set(0,0,0)).project(camera)
      const cx=(hero.x+1)*w*.5,cy=(hero.y+1)*h*.5
      function measure(variant){
        const after=sample()
        let changed=0,local=0
        for(let i=0;i<lit.length;i+=4){
          if(Math.max(Math.abs(lit[i]-after[i]),Math.abs(lit[i+1]-after[i+1]),Math.abs(lit[i+2]-after[i+2]))<5)continue
          changed++
          if(Math.abs((i/4)%w-cx)<112&&Math.abs(Math.floor(i/4/w)-cy)<106)local++
        }
        measures[variant]={changed,withinHeroArea:local}
      }
      sun.castShadow=false
      measure('sunShadows')
      sun.castShadow=true
      if(lights.some(o=>o.intensity>0)){
        for(const l of lights)l.intensity=0
        measure('localLight')
      }
      shots.push(measures)
      game.dispose()
    }
    view.dispose()
    return shots
  })
  console.log(JSON.stringify(results,null,2))
  await writeFile(dir+'/light.json',JSON.stringify(results,null,2)+'\n')
  assert.deepEqual(errors,[])
  for(const item of results){
    assert.ok(item.sunShadows.changed>50,item.room+' lacks a cast shadow')
    if(item.localLight)assert.ok(item.localLight.changed>100,item.room+' lacks visible local lighting')
  }
}finally{
  await browser.close()
}
