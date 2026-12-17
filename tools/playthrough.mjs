// node tools/playthrough.mjs [http://127.0.0.1:5173/]
import { chromium } from '@playwright/test'
import { spawnSync } from 'node:child_process'
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'

const bench = process.argv.includes('--1080')
const url = new URL(process.argv.slice(2).find(a=>a!=='--1080') ?? 'http://127.0.0.1:5173/').href
const dir = bench?'artifacts/1080':'artifacts/play'
const viewport = bench?{width:1920,height:1080}:{ width: 1280, height: 720 }
const results=[]
const clips = []
let room = 0

function fail(message) {
  process.exitCode = 1
  console.error('Room', room, message)
}

async function seed(page, index) {
  // A blank document on the same origin prevents the previous game's autosave
  // from racing the seeding transaction. All storage belongs to this test context.
  await page.route(url, route => route.fulfill({
    contentType: 'text/html', body: '<!doctype html><title>Checkpoint</title><link rel="icon" href="data:,">',
    headers: { 'cache-control': 'no-store' },
  }), { times: 1 })
  await page.goto(url, { waitUntil: 'domcontentloaded' })
  await page.evaluate(async room => {
    const name = 'the-bell-that-ate-sunday'
    const data = {
      room, x: 2.5, hp: 5, coins: 10, seen: [room], collected: [], defeated: [],
      memory: {}, bought: [], gates: [], ended: false,
    }
    await new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => request.result.createObjectStore('checkpoints')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const db = request.result
        const tx = db.transaction('checkpoints', 'readwrite')
        const store = tx.objectStore('checkpoints')
        store.clear()
        store.put({ version: 1, revision: Date.now(), data }, 'current')
        tx.onabort = () => reject(tx.error)
        tx.oncomplete = () => resolve()
        db.close()
      }
    })
  }, index)
  await page.reload({ waitUntil: 'domcontentloaded' })
}

// Measure real browser animation callbacks during movement. This is distinct
// from the video encoder rate and includes the overhead of software rendering.
function measure(page) {
  return page.evaluate(() => new Promise(resolve => {
    const gl=document.querySelector('#game canvas').getContext('webgl2')
    const info=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
    let start,previous
    const gaps=[]
    const next = now => {
      start??=now
      if(previous!==undefined)gaps.push(now-previous)
      previous=now
      const elapsed=now-start
      if (elapsed < 1050) requestAnimationFrame(next)
      else {
        gaps.sort((a,b)=>a-b)
        resolve({renderer,frames:gaps.length,elapsed,fps:1000*gaps.length/elapsed,
          p95Ms:+gaps[Math.floor(gaps.length*.95)].toFixed(2),maxMs:+gaps.at(-1).toFixed(2)})
      }
    }
    requestAnimationFrame(next)
  }))
}

async function play(page) {
  await page.keyboard.down('d')
  await wait(700)
  await page.keyboard.up('d')
  await page.keyboard.down('Space')
  await wait(375)
  await page.keyboard.up('Space')
  const png = await page.screenshot({ path: dir + '/room-' + room + '.png' })
  // Sample the composited center, away from HUD text. A WebGL readback
  // outside the rendering callback can return black even on a healthy frame.
  return page.evaluate(async bytes => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + bytes
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 36
    const ctx = canvas.getContext('2d')
    const w = image.width, h = image.height
    ctx.drawImage(image, w * .15, h * .2, w * .7, h * .6, 0, 0, 64, 36)
    const pixels = ctx.getImageData(0, 0, 64, 36).data
    const colors = new Set()
    for (let i = 0; i < pixels.length; i += 4) {
      colors.add((pixels[i] >> 4) * 256 + (pixels[i + 1] >> 4) * 16 + (pixels[i + 2] >> 4))
    }
    return colors.size
  }, png.toString('base64'))
}

await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const context = await browser.newContext({ viewport, recordVideo: bench?undefined:{ dir, size: viewport, fps: 30 } })
  const page = await context.newPage()
  const start = performance.now()
  const seconds = () => ((performance.now() - start) / 1000).toFixed(3)
  const video = page.video()
  page.setDefaultTimeout(12000)
  page.on('pageerror', error => fail(error.stack ?? error.message))
  page.on('console', msg => { if (msg.type() === 'error') fail(msg.location().url + ' ' + msg.text()) })
  page.on('crash', () => fail('Renderer crashed'))
  for (room = 0; room < 10; room++) {
    try {
      await seed(page, room)
      await page.locator('#continue').filter({ hasText: /continue/i }).click()
      await page.locator('body.playing #game canvas').first().waitFor({ state: 'visible' })
      await page.mouse.move(0, 0)
      if(bench)await wait(500)
      const from = seconds()
      const [sample, colors] = await Promise.all([measure(page), play(page)])
      results.push({room,...sample,colors})
      if (colors < 6) fail('Possibly blank image, only ' + colors + ' quantized colors')
      console.log('Room', room, sample.fps.toFixed(1), 'rAF fps,', sample.frames, 'frames in',
        Math.round(sample.elapsed), 'ms,', colors, 'colors')
      await wait(400)
      clips.push('between(t,' + from + ',' + seconds() + ')')
    } catch (error) {
      fail(error.stack ?? error.message)
      if (page.isClosed()) break
      await page.keyboard.up('d')
      await page.keyboard.up('Space')
    }
  }
  await context.close()
  if(video)await rename(await video.path(), dir + '/playthrough.webm')
  await writeFile(dir+'/samples.json',JSON.stringify({viewport,recordVideo:!!video,results},null,2))
} finally {
  await browser.close()
}

// Keep the original capture. Cut title/loading screens from the shareable copy.
if (clips.length&&!bench) {
  const result = spawnSync('ffmpeg', [
    '-v', 'error', '-y', '-i', dir + '/playthrough.webm',
    '-vf', "select='" + clips.join('+') + "',setpts=N/FRAME_RATE/TB",
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', dir + '/montage.mp4',
  ], { stdio: 'inherit', windowsHide: true })
  if (result.status !== 0) throw result.error ?? new Error('FFmpeg failed to assemble the montage')
}
