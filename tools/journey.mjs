// Run with Vite on port 5173. Uses a fresh Chrome profile and no seeded saves.
// node tools/journey.mjs [--film] [url]    --film requires FFmpeg on PATH.
import { chromium } from '@playwright/test'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { spawn, execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'

const args = process.argv.slice(2)
const film = args.includes('--film')
const url = args.find(arg => arg !== '--film') || 'http://127.0.0.1:5173/'
const dir = 'artifacts/journey'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
const errors = []
page.on('pageerror', error => errors.push(String(error)))
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
page.on('response', response => { if (response.status() >= 400) errors.push(response.url()) })
page.setDefaultTimeout(15000)
await page.routeWebSocket('**/*', () => {})
// Swap the frame scheduler only in this browser. Normal input polling, HUD,
// movement, save writes, room transitions and combat all run in main's frame().
await page.route(/\/src\/main\.ts(?:\?.*)?$/, async route => {
  const response = await route.fetch()
  const source = await response.text()
  const body = source.replaceAll('requestAnimationFrame(frame);', '')
    .replace('view.draw(dt);', 'elapsed += dt; if (elapsed >= 0.5 || g.event) paint();')
    + `
    let elapsed = 0;
    function paint() { view.draw(elapsed); elapsed = 0 }
    window.journey = {
      get mode() { return mode },
      get game() { return game },
      step() { frame(last + 1000/60 + 1e-6) },
      paint
    };
    `
  await route.fulfill({ response, body })
})
const screenshot = name => page.screenshot({ path: dir + '/' + name + '.png' })
await page.exposeFunction('capture', async name => {
  console.log('Capture', name)
  await screenshot(name)
})

// Write directly from the WebGL canvas so CSS prompts and the HUD stay out
// of shot. A slow encoder or renderer only affects how long the run takes.
function startEncoder() {
  const temp = dir + '/highlights-' + process.pid + '.mp4'
  const child = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', '30', '-vcodec', 'mjpeg', '-i', 'pipe:0',
    '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-pix_fmt', 'yuv420p',
    '-vf', 'scale=1280:720:out_color_matrix=bt709:out_range=tv', '-colorspace', 'bt709',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', temp,
  ], { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true })
  let failure, count = 0
  child.on('error', e => { failure = e })
  child.stdin.on('error', e => { failure ??= e })
  const closed = new Promise(resolve => child.once('close', resolve))
  return {
    async send(base64) {
      if (failure) throw failure
      // Wait until the pipe accepts this frame before requesting another.
      await new Promise((resolve, reject) =>
        child.stdin.write(Buffer.from(base64, 'base64'), err => err ? reject(err) : resolve()))
      if (++count % 150 === 0) console.log('Encoded', count / 30, 'seconds')
    },
    async finish(pcm) {
      child.stdin.end()
      const code = await closed
      if (failure) throw failure
      assert.equal(code, 0, 'FFmpeg failed')
      assert.ok(count > 0 && count < 50 * 30, 'Unexpected film length')
      assert.equal(pcm.length,count*1600*2*2)
      execFileSync('ffmpeg',['-v','error','-y','-i',temp,'-f','s16le','-ar','48000','-ac','2','-i','pipe:0',
        '-c:v','copy','-c:a','aac','-b:a','192k','-af','afade=t=out:st='+(count/30-.55)+':d=0.55',
        '-movflags','+faststart',dir+'/highlights.mp4'],{input:pcm,windowsHide:true})
      await unlink(temp)
      console.log('Saved highlights.mp4', count, 'frames,', count / 30, 'seconds')
    },
    stop() { if (child.exitCode === null) child.kill() },
  }
}

// Render the game's own score and effects against the time of the edited
// footage. OfflineAudioContext uses the browser mixer at full sample accuracy
// even when GPU readback takes longer than a real-time frame.
async function soundtrack({events,frames}){
  const {Sound}=await import('/src/sound.ts')
  const context=new OfflineAudioContext(2,frames*1600,48000)
  const Context=window.AudioContext, interval=window.setInterval
  let time=0
  const sound=new Sound()
  Object.defineProperties(context,{
    currentTime:{configurable:true,get:()=>time},
    state:{configurable:true,value:'running'},
  })
  try{
    window.AudioContext=function(){return context}
    window.setInterval=()=>0
    sound.mix(.65,.76)
    sound.unlock()
  }finally{
    window.AudioContext=Context
    window.setInterval=interval
  }
  let k=0
  for(let tick=0;tick<frames*2;tick++){
    time=tick/60
    while(k<events.length&&events[k][0]===tick){
      const [,method,...values]=events[k++]
      sound[method](...values)
    }
    sound.schedule()
  }
  delete context.currentTime
  delete context.state
  const output=await context.startRendering()
  const pcm=new Int16Array(output.length*2)
  for(let ch=0;ch<2;ch++){
    const samples=output.getChannelData(ch)
    for(let i=0;i<samples.length;i++)pcm[i*2+ch]=Math.round(32767*Math.min(1,Math.max(-1,samples[i])))
  }
  const bytes=new Uint8Array(pcm.buffer)
  let data=''
  for(let i=0;i<bytes.length;i+=32768)data+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return btoa(data)
}

async function play(film) {
  const clock = window.journey
  const notes = [], dashes = [], visits = []
  // (First tick excluded, final tick included) relative to first entry.
  // Cut on movement, skipping the shop and the long pause on the echo plate.
  const cuts = {
    0: [0, 206], 1: [60, 230], 2: [132, 378], 3: [0, 246],
    4: [640, 792], 5: [140, 376], 6: [0, 818], 7: [0, 366],
    8: [42, 206], 9: [80, 298],
  }
  let ticks = 0, entered = 0, cut
  const events=[]
  let frames=0, recording=false, audioTick=0
  if(film){
    const sound=clock.game.audio
    const play=sound.play.bind(sound)
    sound.play=(name,pan=0)=>{
      if(recording)events.push([audioTick,'play',name,pan])
      play(name,pan)
    }
  }
  function check(ok, message) {
    if (ok) return
    const { room, player, data } = clock.game
    throw Error(message + ' at ' + room.name + ' (' + player.x + ', ' + player.y + '), ' +
      clock.mode + ', hp ' + data.hp + ', tick ' + ticks)
  }
  let keys = []
  function setKeys(next) {
    const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }))
    for (const key of keys) if (!next.includes(key)) send('keyup', key)
    for (const key of next) if (!keys.includes(key)) send('keydown', key)
    keys = next
  }
  async function step(...next) {
    check(clock.mode === 'play', 'Expected gameplay')
    setKeys(next)
    const now=ticks-entered+1
    recording=cut&&now>cut[0]&&now<=cut[1]
    if(recording&&now===cut[0]+1){
      const {region,surface}=clock.game.audio
      events.push([audioTick,'scene',region,surface])
    }
    clock.step()
    if(recording){
      const {mode,phase,critical}=clock.game.audio
      events.push([audioTick,'situation',mode,phase,critical])
      audioTick++
    }
    recording=false
    ticks++
    const local = ticks - entered
    if (cut && local > cut[0] && local <= cut[1] && local % 2 === 0) {
      const canvas = document.querySelector('#game canvas')
      check(canvas.width === 1280 && canvas.height === 720, 'Unexpected render size')
      // Read synchronously before WebGL releases the drawing buffer.
      clock.paint()
      const jpg = canvas.toDataURL('image/jpeg', 0.95)
      check(jpg.startsWith('data:image/jpeg;base64,') && jpg.length > 30000, 'Blank film frame')
      await window.sendFrame(jpg.slice(jpg.indexOf(',') + 1))
      frames++
    }
  }
  async function capture(name) {
    if (clock.mode === 'play') clock.paint()
    await document.fonts.ready
    if(clock.mode!=='play') await Promise.all(document.getAnimations()
      .filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{})))
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    await window.capture(name)
  }
  async function enter(id) {
    setKeys([])
    for (let i = 0; i < 750 && clock.mode === 'load'; i++) await new Promise(r => setTimeout(r, 20))
    check(clock.mode === 'play' && clock.game.data.room === id, 'Expected room ' + id)
    entered = ticks
    cut = film && !visits.includes(clock.game.name) && (clock.game.town ? [0, 48] : cuts[id])
    visits.push(clock.game.name)
    // Let the CSS curtain clear, without spending a frame of gameplay.
    await new Promise(r => setTimeout(r, 400))
  }
  function close(mode) {
    check(clock.mode === mode, 'Expected ' + mode)
    setKeys([])
    document.querySelector('#ui [data-back]').click()
    check(clock.mode === 'play', 'Did not resume')
  }
  async function move(x, y, jump = false, dash = false) {
    const { player: p, data, enemies } = clock.game
    for (let i = 0; i < 300; i++) {
      const dx = x - p.x
      const buttons = Math.abs(dx) < 0.16 ? [] : [dx > 0 ? 'KeyD' : 'KeyA']
      if (jump) buttons.push('Space')
      if (dash && i === 27) buttons.push('ShiftLeft')
      if (enemies.some(e => e.hp && Math.abs(e.x - p.x) < 2.5)) buttons.push('KeyJ')
      await step(...buttons)
      if (dash && i === 27) {
        check(p.dash > 0, 'Midair dash failed')
        dashes.push(data.room)
      }
      if (i > 1 && p.grounded && !p.vx && Math.abs(x - p.x) < 0.2 && p.y === y) {
        setKeys([])
        return
      }
    }
    check(false, 'Missed target ' + x + ', ' + y)
  }
  async function cross(from, to, dir = 1) {
    const edge = dir > 0 ? from.x + from.w : from.x
    const next = dir > 0 ? to.x : to.x + to.w
    await move(edge - dir * 0.55, from.y)
    await move(next + dir * 0.8, to.y, true, Math.abs(next - edge) > 5)
  }
  async function exit(next, dir = 1) {
    for (let i = 0; i < 350 && clock.mode === 'play'; i++) await step(dir > 0 ? 'KeyD' : 'KeyA')
    await enter(next)
  }
  async function visitMarket() {
    const { town, data } = clock.game
    check(town?.id === 1 && town.name === 'Lantern Market', 'Missing market arrival')
    check(data.street.x === 2.6 && data.street.z === 11, 'Wrong market entrance')
    await capture('market-arrival')
    for (let n = 0; n < 100 && data.street.x < 7.45; n++) await step('KeyD')
    check(clock.game.prompt.includes('Trade with the owl'), 'Missing owl prompt')
    await step('KeyE')
    check(clock.mode === 'shop', 'Shop did not open')
    await capture('shop')
    const balance = data.coins
    document.querySelector('.shop-stock button').click()
    check(data.bought.includes(0) && data.hp === 6 && data.coins === balance - 60, 'Heart Bell purchase failed')
    close('shop')
    await exit(1, -1)
    check(data.street.x <= -6.5, 'Exited before crossing the left bridge')
    check(!clock.game.town && clock.game.name === 'Lantern Roofs', 'Expected Lantern Roofs')
    check(Math.abs(clock.game.player.x - 2.85) < .01, 'Wrong roof landing')
  }
  async function traverse() {
    const { room, data } = clock.game
    check(!clock.game.town && room.owl === undefined, 'Expected a roof without a merchant')
    const id = data.room, roofs = room.platforms
    for (let i = 0; i < roofs.length; i++) {
      const roof = roofs[i]
      if (i) await cross(roofs[i - 1], roof)
      const here = x => x >= roof.x && x <= roof.x + roof.w
      for (const [x, y, line] of room.notes) {
        if (!here(x) || notes.includes(line)) continue
        await move(x - Math.min(1.15, x - roof.x - .5), y)
        await capture('room-' + id)
        await step('KeyE')
        check(document.getElementById('ui').innerText.includes(line), 'Wrong note')
        notes.push(line)
        if (!id) await capture('letter')
        close('story')
      }
      if (room.door && here(room.door[0]) && !data.seen.includes(room.door[2])) {
        const [x, y, bonus] = room.door
        await move(x, y)
        await step('KeyE')
        await enter(bonus)
        await traverse()
        await exit(id, -1)
        return traverse()
      }
      if (room.gate && here(room.gate[0])) {
        const [a, b] = room.gate
        await move(a, 0)
        for (let t = 0; t < 180; t++) await step()
        await step('KeyK')
        await move(b, 0)
        check(data.gates.includes(id), 'Echo did not unlock gate')
        await capture('echo-' + id)
      }
    }
    // Return via the left exit of each bonus, so no main-route jump is skipped.
    if (id >= 8) {
      await move(room.width - 2, 0)
      for (let i = roofs.length - 1; i > 0; i--) await cross(roofs[i], roofs[i - 1], -1)
    }
  }
  await enter(0)
  for (let i = 0; i < 6; i++) {
    await traverse()
    await exit(i + 1)
    if(i===0)await visitMarket()
  }
  const { enemies: [boss], player: p } = clock.game
  let warned = false
  const attacks=[]
  let prior=boss.state
  for (let t = 0; t < 1800 && boss.hp; t++) {
    const actions = ['KeyJ']
    const dx = boss.x - p.x
    if (Math.abs(dx) > 1.6 || dx * p.facing < 0) actions.push(dx < 0 ? 'KeyA' : 'KeyD')
    const imminent=boss.waves.some(w=>Math.abs(p.x-w.x)<1.7&&(p.x-w.x)*w.vx>0)
    if ((boss.state === 'warn' && boss.progress > 0.8) || p.vy > 0 || imminent) actions.push('Space')
    if (t && t % 180 === 0) actions.push('KeyK')
    await step(...actions)
    if(prior!=='warn'&&boss.state==='warn')attacks.push(boss.phase+' '+boss.intent)
    prior=boss.state
    if(boss.state==='warn'&&boss.intent==='wave'&&boss.phase===3&&boss.progress>.72&&boss.progress<.74)await capture('wave')
    if (!warned && boss.state === 'warn' && boss.progress > 0.6) {
      warned = true
      await capture('room-6')
    }
  }
  check(warned && !boss.hp, 'Warden still alive or warning missing')
  check(['1 charge','2 wave','3 charge','3 wave'].every(a=>attacks.includes(a)),'Skipped attack lesson')
  await exit(7)
  // Walk the lower row, then catch the high row on two return jumps.
  await move(12, 0)
  await move(8, 0, true)
  await move(4, 0, true)
  await move(clock.game.room.nell - 1.3, 0)
  // Let the final meeting breathe for a second.
  if (film) while (ticks - entered < cuts[7][1]) await step()
  await capture('room-7')
  await step('KeyM')
  for(let i=0;i<42;i++)clock.step()
  await capture('map')
  close('map')
  await step('KeyE')
  check(clock.mode === 'story' && clock.game.data.ended, 'Ending failed')
  await capture('ending')
  const { hp, seen, defeated, gates, bought, collected } = clock.game.data
  if(film)window.film={events,frames}
  return { ticks, hp, seen, visits, notes, dashes, attacks, defeated, gates, bought, gears: collected.length }
}

let encoder
try {
  if (film) {
    encoder = startEncoder()
    await page.exposeFunction('sendFrame', encoder.send)
  }
  await page.goto(url)
  await page.locator('#new').click()
  await page.locator('#skip').click()
  await page.mouse.move(0, 0)
  await page.locator('body.playing').waitFor()
  const report = await page.evaluate(play, film)
  assert.deepEqual(report.seen, [0, 8, 1, 2, 3, 9, 4, 5, 6, 7])
  assert.deepEqual(report.dashes, [2, 4, 5])
  assert.deepEqual(report.gates, [2, 4])
  assert.deepEqual(report.bought, [0])
  assert.equal(report.notes.length, 8)
  assert.equal(report.gears, 150)
  assert.ok(report.defeated.includes('6:0'))
  if(film){
    const track=await page.evaluate(()=>window.film)
    const audio=Buffer.from(await page.evaluate(soundtrack,track),'base64')
    assert.ok(audio.some(x=>x!==0),'Silent film mix')
    await encoder.finish(audio)
  }
  await page.reload()
  await page.locator('#continue').click()
  await page.locator('body.playing').waitFor()
  const saved = await page.evaluate(() => window.journey.game.data)
  assert.equal(saved.room, 7)
  assert.ok(saved.ended)
  assert.equal(saved.collected.length, report.gears)
  for (const field of ['hp', 'seen', 'bought', 'defeated', 'gates']) assert.deepEqual(saved[field], report[field])
  report.continuedAfterReload = true
  assert.deepEqual(errors, [])
  console.log(report)
  await writeFile(dir + '/report.json', JSON.stringify(report, null, 2) + '\n')
} catch (error) {
  if (errors.length) console.error(errors)
  await screenshot('failure').catch(() => {})
  throw error
} finally {
  encoder?.stop()
  await browser.close()
}
