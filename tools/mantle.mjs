// Run with Vite on port 5173. No seeded saves, teleports or pose overrides.
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir = 'artifacts/mantle'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } })
const errors = []
page.on('pageerror', error => errors.push(String(error)))
page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
page.on('response', response => { if (response.status() >= 400) errors.push(response.url()) })
await page.routeWebSocket('**/*', () => {})
// Only replace the request for the next frame, in this test's Chrome context.
// Advance main's normal input, 60 Hz physics, animation and drawing together.
await page.route(/\/src\/main\.ts(?:\?.*)?$/, async route => {
  const response = await route.fetch()
  const source = await response.text()
  const body = source.replaceAll('requestAnimationFrame(frame);', '') + `
    window.mantle = {
      get mode() { return mode },
      get game() { return game },
      get view() { return view },
      step() { frame(last + 1000/60 + 1e-6) }
    }
  `
  await route.fulfill({ response, body })
})
await page.exposeFunction('captureMantle', name => page.screenshot({
  path: dir + '/' + name + '.png',
  // Fixed crop of the actual viewport preserves both the ascent and camera travel.
  clip: name === 'resonance' ? undefined : { x: 400, y: 260, width: 800, height: 480 },
}).then(() => {}))

async function play() {
  const clock = window.mantle
  const { player: pip, room } = clock.game
  const { scene, camera, renderer } = clock.view
  const [start, roof] = room.platforms
  let tick = 0
  function check(ok, reason) {
    if (!ok) throw Error(reason + ' on tick ' + tick + ' at (' + pip.x + ', ' + pip.y + ')')
  }
  function advance() {
    check(clock.mode === 'play' && clock.game.data.room === 0, 'Expected Belfry Row')
    clock.step()
    tick++
  }
  function until(condition, timeout, reason) {
    const end = tick + timeout
    while (!condition() && tick < end) advance()
    check(condition(), reason)
  }
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, cancelable: true }))
  const poses = []
  async function capture(name) {
    const { x, y, climb, grounded } = pip
    const sleeve = scene.getObjectByName('SleeveNear').rotation.z
    poses.push({ name, tick, x, y, climb, grounded, sleeve })
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
    await window.captureMantle(name)
  }

  // Project the same pieces of actual rendered scenery into viewport pixels.
  // Compare the rigid origins of the moving bridges, the hanging bell,
  // the instanced dial and the painted layers as the camera approaches the lip.
  const width = renderer.domElement.clientWidth
  const sample = mesh => {
    const point = camera.position.clone().set(0, 0, 0)
    if (mesh.isInstancedMesh) {
      const transform = mesh.matrixWorld.clone()
      mesh.getMatrixAt(0, transform)
      point.applyMatrix4(transform)
    }
    point.applyMatrix4(mesh.matrixWorld).project(camera)
    return point.x * width / 2
  }
  const layers = new Map()
  scene.traverseVisible(mesh => {
    const url = mesh.material?.map?.image?.src
    const dial = mesh.isInstancedMesh && mesh.geometry.type === 'CircleGeometry'
    const tier = mesh.name.startsWith('distance:') && mesh.children.length
    if (!dial && !tier && !(mesh.geometry?.type === 'PlaneGeometry' && url?.includes('/scene/'))) return
    const z = mesh.matrixWorld.elements[14]
    if (!dial && z >= 0 && z < 2) return
    const id = tier ? mesh.name : dial ? 'belfry' : url.split('/').pop().split('.')[0] + '@' + z
    const x = sample(mesh)
    if (Math.abs(x) <= width / 2 && (!layers.has(id) || Math.abs(x) < Math.abs(layers.get(id).x))) {
      layers.set(id, { mesh, x })
    }
  })
  const initial = camera.position.x
  const bell = scene.getObjectByName('SundayBell')
  const clapper = scene.getObjectByName('Clapper')
  check(bell?.isMesh && clapper?.isMesh, 'Missing bell casting or clapper')
  const startingAngle = clapper.rotation.z
  key('keydown', 'KeyK')
  advance()
  key('keyup', 'KeyK')
  check(clock.game.echo && bell.material.emissiveIntensity > .1, 'Echo did not resonate in the bell')
  for (let i = 0; i < 12; i++) advance()
  check(Math.abs(clapper.rotation.z - startingAngle) > .12, 'Clapper failed to swing')
  await window.captureMantle('resonance')
  key('keydown', 'KeyD')
  until(() => pip.x >= start.x + start.w - .55, 150, 'Missed takeoff')
  check(pip.grounded, 'Takeoff was not grounded')
  key('keydown', 'Space')
  for (let i = 0; i < 4; i++) advance()
  key('keyup', 'Space')
  until(() => pip.climb > 0, 30, 'Short jump did not catch the ledge')
  key('keyup', 'KeyD')
  until(() => pip.climb >= .2, 6, 'No hang')
  check(!pip.grounded && pip.x < roof.x && pip.y < roof.y, 'Grip outside the ledge expected')
  await capture('hanging')
  until(() => pip.climb >= .5, 10, 'No pull-up')
  check(pip.y > poses[0].y && pip.y < roof.y && !pip.grounded, 'Invalid pull-up')
  await capture('pulling')
  until(() => pip.grounded, 16, 'Did not land')
  check(!pip.climb && pip.y === roof.y && pip.x > roof.x && pip.x < roof.x + roof.w, 'Wrong landing')
  await capture('landed')
  const cameraPixels = (camera.position.x - initial) * width / (camera.right - camera.left)
  check(cameraPixels > 75, 'Camera did not follow the jump')
  const parallax = Array.from(layers, ([layer, { mesh, x }]) => {
    const leftPixels = x - sample(mesh)
    return { layer, leftPixels, rate: +(leftPixels / cameraPixels).toFixed(3) }
  }).sort((a, b) => a.rate - b.rate)
  return { poses, cameraPixels, parallax }
}

try {
  await page.goto(process.argv[2] || 'http://127.0.0.1:5173/')
  await page.locator('#new').click()
  await page.locator('#skip').click()
  await page.mouse.move(0, 0)
  await page.locator('body.playing').waitFor()
  await page.waitForFunction(() => getComputedStyle(document.getElementById('curtain')).opacity === '0')
  await page.evaluate(() => document.fonts.ready)
  const report = await page.evaluate(play)
  console.table(report.poses)
  console.table(report.parallax)
  const rates = report.parallax.map(p => p.rate)
  assert.ok(new Set(rates).size >= 7, 'Expected at least seven distinct scenery speeds')
  assert.ok(rates[0] > 0 && rates[0] < .2 && rates.at(-1) > 1, 'Expected distant and foreground movement')
  assert.ok(report.parallax.some(p => p.layer === 'belfry' && p.rate > .2 && p.rate < .7), 'Missing belfry parallax')
  const ordered = ['distance:high-road','distance:lower-arcade','belfry','distance:canal','distance:sunday']
  const depths = ordered.map(name => report.parallax.find(p => p.layer === name)?.rate)
  assert.ok(depths.every((rate,i) => rate > (i ? depths[i-1] : 0) && rate < 1), 'Missing or reversed scenery depth')
  assert.ok(report.poses[0].sleeve > 1.5 && report.poses[1].sleeve < report.poses[0].sleeve, 'Climb pose missing')
  assert.deepEqual(errors, [])
  await writeFile(dir + '/report.json', JSON.stringify(report, null, 2) + '\n')
} finally {
  await browser.close()
}
