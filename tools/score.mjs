// node tools/score.mjs [preview.wav] — isolated Web Audio test, no dev server needed.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { chromium } from '@playwright/test'
import ts from 'typescript'

const source = await readFile(new URL('../src/sound.ts', import.meta.url), 'utf8')
const code = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
})
const page = await browser.newPage()
try {
  await page.route('https://score.test/**', route => route.fulfill(
    route.request().url().endsWith('.js') ? { contentType: 'text/javascript', body: code }
      : { contentType: 'text/html', body: '<!doctype html><title>Score test</title>' }))
  await page.goto('https://score.test/')
  const { pcm, levels, peak, repeated } = await page.evaluate(async () => {
    const { Sound } = await import('/sound.js')
    const rate = 48000
    const scenes = [
      ['opening', 'title'], ['explore', 'city'], ['puzzle', 'city'], ['dialogue', 'city'], ['danger', 'city'],
      ['water', 'depths', 'explore'], ['clockwork', 'depths', 'explore', 1, 'brass'],
      ['ambush', 'boss', 'guard'], ['defeat', 'boss'],
      ['first', 'boss', 'guard', 1], ['second', 'boss', 'guard', 2], ['third', 'boss', 'guard', 3],
      ['victory', 'garden'], ['garden', 'garden', 'explore'], ['ending', 'ending', 'explore'],
    ]
    const audio = new OfflineAudioContext(2, scenes.length * 4 * rate, rate)
    const sound = new Sound()
    const Context = window.AudioContext, interval = window.setInterval
    let t = 0, seed = 544
    Math.random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296)
    Object.defineProperties(audio, {
      currentTime: { configurable: true, get: () => t },
      state: { configurable: true, value: 'running' },
    })
    try {
      window.AudioContext = function () { return audio }
      window.setInterval = () => 0
      sound.mix(.65, .8)
      sound.unlock()
    } finally {
      window.AudioContext = Context
      window.setInterval = interval
    }
    let events = 0, repeated = 0
    const create = audio.createOscillator.bind(audio)
    audio.createOscillator = () => { events++; return create() }
    for (let tick = 0; tick < scenes.length * 240; tick++) {
      t = tick / 60
      const slot = Math.floor(tick / 240), sub = tick % 240
      const [name, region, situation = name, phase = 1, surface] = scenes[slot]
      const boss = situation === 'guard'
      if (!sub) sound.scene(region, surface)
      const charge = phase !== 2
      const mode = boss ? sub < 84 ? 'guard' : sub < 126 ? charge ? 'charge' : 'wave'
        : sub < 159 ? 'guard' : 'exposed' : situation
      sound.situation(mode, phase, phase === 3)
      const before = events
      sound.situation(mode, phase, phase === 3)
      repeated += events - before
      if (boss && sub === 84) sound.play(charge ? 'warn' : 'wave', -.44)
      if (boss && sub === 158) sound.play('hit', -.35)
      if (!sub && name === 'victory') sound.play('bell')
      if (!sub && name === 'ending') sound.play('victory')
      if (!sub && name === 'defeat') sound.play('hurt')
      if (name === 'explore' && sub % 15 === 0) sound.play('step')
      if (name === 'danger' && sub === 48) sound.play('crow', .52)
      if (name === 'puzzle' && sub === 48) sound.play('echo')
      const voices = events
      sound.schedule()
      if (name === 'defeat' && events !== voices) throw Error('Battle continued after defeat')
    }
    delete audio.currentTime
    delete audio.state
    const rendered = await audio.startRendering()
    const bytes = new Int16Array(rendered.length * 2)
    const energy = scenes.map(() => 0)
    let peak = 0
    for (let side = 0; side < 2; side++) {
      const data = rendered.getChannelData(side)
      for (let i = 0; i < data.length; i++) {
        energy[Math.floor(i / (4 * rate))] += data[i] ** 2
        peak = Math.max(peak, Math.abs(data[i]))
        bytes[2 * i + side] = Math.round(32767 * data[i])
      }
    }
    const levels = Object.fromEntries(scenes.map(([s], i) => [s, +(10 * Math.log10(energy[i] / (8 * rate))).toFixed(2)]))
    return { levels, peak, repeated, pcm: new Uint8Array(bytes.buffer).toBase64() }
  })
  console.log('RMS dBFS', levels, 'peak', peak)
  assert.equal(repeated, 0, 'Duplicate situation retriggered a voice')
  assert.ok(peak < .89, 'Insufficient headroom')
  assert.ok(Object.values(levels).every(v => v > -60), 'Silent section')
  assert.ok(levels.dialogue < levels.explore && levels.third > levels.dialogue)
  const result = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-f', 's16le', '-ar', '48000', '-ac', '2',
    '-i', 'pipe:0', '-af', 'ebur128=peak=true', ...(process.argv[2] ? ['-n', process.argv[2]] : ['-f', 'null', '-'])],
    { input: Buffer.from(pcm, 'base64'), windowsHide: true })
  if (result.status !== 0) throw result.error ?? Error(result.stderr.toString().slice(-800))
  console.log(result.stderr.toString().split('Summary:').at(-1))
} finally {
  await browser.close()
}
