import { readFileSync } from 'node:fs'
import { expect, it, onTestFinished } from 'vitest'
import { Box3, Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createPip, stepDistance } from '../src/pip'
import { character } from '../src/cast'
import { crow } from '../src/crow'
import { warden } from '../src/warden'
import { Enemy } from '../src/encounter'

const bytes = readFileSync(new URL('../public/models/pip.glb', import.meta.url))
const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer, '')
function hero() {
  const pip = createPip(scene.clone())
  onTestFinished(pip.dispose)
  return pip
}

it.each([-1, 1])('locks a planted boot to the roof while travelling in direction %i', facing => {
  const pip = hero()
  const boot = pip.root.getObjectByName('BootNear')
  const toe = new Vector3()
  function run(x, time) {
    pip.root.position.x = facing * x
    pip.pose(time, facing * 6, 0, true, 0, facing)
    return boot.localToWorld(toe.set(.042, -.265, 0))
  }
  const start = run(0, 0).x
  for (const x of [.1, .2, .3, .4]) {
    run(x, x / 6)
    expect(toe.x).toBeCloseTo(start, 5)
    expect(toe.y).toBeCloseTo(0, 5)
  }
  const frozen = boot.position.clone()
  run(.4, .1)
  expect(boot.position.equals(frozen)).toBe(true)
  for (let x = .5; x < 2 * stepDistance; x += .1) run(x, x / 6)
  expect(run(2 * stepDistance, .5).x).toBeCloseTo(start + facing * 2 * stepDistance, 5)
})

it('keeps the eyes facing forward during idle and holds one pose while steering in midair', () => {
  const pip = hero()
  const part = name => pip.root.getObjectByName(name)
  const eye = part('Eyes'), head = part('Hood'), arm = part('SleeveNear')
  let gesture = 0
  for (let i = 0; i < 480; i++) {
    const facing = i < 240 ? 1 : -1
    pip.pose(i / 60, 0, 0, true, 0, facing)
    expect(head.rotation.y).toBe(0)
    expect(eye.getWorldPosition(new Vector3()).x * facing).toBeGreaterThan(0)
    gesture = Math.max(gesture, arm.rotation.z)
  }
  expect(gesture).toBeGreaterThan(1)
  const poses = []
  for (let i = 0; i < 54; i++) {
    pip.pose(8 + i / 60, i % 2 ? 6 : -6, 14 - i * .525, false, 0, 1)
    if (i > 6) poses.push(arm.rotation.z)
  }
  expect(Math.max(...poses) - Math.min(...poses)).toBeLessThan(.2)
})

it('tracks all eight overhead headings, plants the foot in XZ and holds direction at rest', () => {
  const pip = hero()
  const boot = pip.root.getObjectByName('BootNear')
  const face = pip.root.getObjectByName('Hood')
  const forward = new Vector3(.6, 0, .8)
  let tick = 0
  for (let n = 0; n < 8; n++) {
    const angle = n * Math.PI / 4
    const dir = new Vector3(Math.sin(angle), 0, Math.cos(angle))
    const pose = speed => pip.pose(tick++ / 60, speed, 0, true, 0, -1, 0, 0, false, angle)
    pose(6)
    const start = boot.localToWorld(new Vector3(.042, -.265, 0))
    for (let i = 1; i <= 32; i++) {
      pip.root.position.addScaledVector(dir, 2 * stepDistance / 32)
      pose(6)
      if (i <= 6) expect(boot.localToWorld(new Vector3(.042, -.265, 0)).distanceTo(start)).toBeLessThan(.001)
    }
    pose(0)
    pip.root.updateMatrixWorld(true)
    expect(forward.clone().transformDirection(face.matrixWorld).dot(dir)).toBeGreaterThan(.999)
    expect(boot.castShadow && boot.receiveShadow).toBe(true)
  }
})

it('folds the Warden behind his shield to match the two-unit charge clearance', () => {
  const boss = new Enemy('warden', 15, 0)
  const rig = warden()
  onTestFinished(rig.dispose)
  rig.update(0, boss, true)
  const box = new Box3()
  expect(box.setFromObject(rig.root, true).max.y).toBeGreaterThan(3.8)
  for (let tick = 1; tick <= 120 && boss.state !== 'strike'; tick++) {
    boss.tick({ x: 2, y: 0 }, null)
    rig.update(tick / 60, boss, true)
  }
  expect(boss.state).toBe('strike')
  expect(box.setFromObject(rig.root, true).max.y).toBeLessThan(2.05)
})

it('lets the Warden settle on the ground after the last hit', () => {
  const boss = new Enemy('warden', 15, 0)
  const rig = warden()
  onTestFinished(rig.dispose)
  boss.hp = 1
  let tick = 0
  while (!boss.exposed && ++tick < 600) {
    boss.tick({ x: 7, y: 0 }, null)
    rig.update(tick / 60, boss, true)
  }
  expect(boss.hit(boss.x - 1, 0, 1)).toBe(true)
  for (let i = 0; i < 60; i++) rig.update(++tick / 60, boss, true)
  const box = new Box3().setFromObject(rig.root, true)
  expect(box.max.y).toBeLessThan(2.4)
  expect(box.min.y).toBeCloseTo(0, 1)
  expect(rig.root.visible).toBe(true)
  rig.update(tick / 60 + 1, boss, true)
  expect(new Box3().setFromObject(rig.root, true)).toEqual(box)
})

it('disposes each locally built character mesh and material on room exit', () => {
  for (const actor of [character('owl'), character('nell'), crow(), warden()]) {
    const owned = new Set()
    actor.root.traverse(node => {
      if (!node.isMesh) return
      owned.add(node.geometry)
      owned.add(node.material)
    })
    expect(owned.size).toBeGreaterThan(1)
    for (const resource of owned) resource.addEventListener('dispose', () => owned.delete(resource))
    actor.dispose()
    expect(owned.size).toBe(0)
  }
})
