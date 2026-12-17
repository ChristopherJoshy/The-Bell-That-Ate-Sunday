import { expect, it, onTestFinished } from 'vitest'
import { createMotor, type Platform } from '../src/motor'

const floor = { x: -10, y: 0, w: 30, h: 1 }
const rest = { axis: 0, jump: false, held: false, dash: false, down: false }

async function setup(platforms: Platform[] = [floor], y = 0) {
  const m = await createMotor(platforms, 0, y)
  onTestFinished(() => m.dispose())
  const tick = (input: Partial<typeof rest> = {}, count = 1) => {
    for (let i = 0; i < count; i++) m.step({ ...rest, ...input })
  }
  return { m, tick }
}

it('builds to a run, crosses seams at 6 units/sec and brakes in three ticks', async () => {
  const { m, tick } = await setup([{ ...floor, w: 12 }, { ...floor, x: 2 }])
  tick({ axis: 1 }, 6)
  expect(m.vx).toBeCloseTo(3)
  tick({ axis: 1 }, 6)
  expect(m.vx).toBe(6)
  const start=m.x
  tick({axis:1},60)
  expect(m.x-start).toBeCloseTo(6)
  tick({},3)
  expect(m.vx).toBe(0)
  expect(m.facing).toBe(1)
  expect(m.y).toBe(0)
  expect(m.grounded).toBe(true)
})

it('supports a full running jump and a distinct short hop', async () => {
  const { m, tick } = await setup()
  tick({ axis: 1 }, 12)
  const origin = m.x
  tick({ axis: 1, jump: true, held: true })
  tick({ axis: 1, held: true }, 26)
  expect(m.y).toBeCloseTo(3.25, 1)
  tick({ axis: 1 }, 28)
  expect(m.grounded).toBe(true)
  expect(m.x - origin).toBeCloseTo(5.5)
  tick({ jump: true })
  tick({}, 10)
  expect(m.y).toBeGreaterThan(0.4)
  expect(m.y).toBeLessThan(1)
})

it('clears the helmet below solid ledges and never drops through them', async () => {
  const { m, tick } = await setup([floor, { ...floor, y: 3, h: .45, oneWay: true }])
  tick({ jump: true, held: true })
  for (let i = 0; i < 60; i++) {
    tick({ held: true })
    expect(m.y + 1.56).toBeLessThanOrEqual(2.55)
  }
  expect(m.y).toBe(0)
  m.teleport(0, 3)
  tick({ down: true, jump: true })
  tick({}, 55)
  expect(m.y).toBe(3)
})

it.each([1,-1])('grabs a missed lip and pulls up in direction %i', async axis => {
  const { m, tick } = await setup([{ x: axis > 0 ? 1 : -4, y: 0, w: 3, h: 5 }], -.25)
  tick({ axis }, 9)
  expect(m.climb).toBeGreaterThan(0)
  expect(m.grounded).toBe(false)
  for(let i = 0; i < 40 && m.climb; i++) {
    tick()
    // All vertical lift is completed outside the wall before crossing its edge.
    if(m.y < 0) expect(axis * m.x).toBeLessThanOrEqual(.65)
  }
  expect(m.grounded).toBe(true)
  expect(m.y).toBe(0)
  expect(m.climb).toBe(0)
  expect(m.x*axis).toBeGreaterThan(1.35)
})

it('does not let a tiny sliver of a boot support idle Pip over a gap', async () => {
  const { m, tick } = await setup([{ x: .32, y: 0, w: 4, h: 4 }], .1)
  tick({}, 30)
  expect(m.y).toBeLessThan(-1)
})

it('lets go on down or damage without instantly reattaching', async () => {
  const { m, tick } = await setup([{ x: 1, y: 0, w: 3, h: 5 }], -.25)
  tick({ axis: 1 }, 9)
  tick({ down: true })
  expect(m.climb).toBe(0)
  tick({ axis: 1 }, 16)
  expect(m.y).toBeLessThan(-1)
  m.teleport(0, -.25)
  tick({ axis: 1 }, 9)
  expect(m.climb).toBeGreaterThan(0)
  m.hit(-7, 5)
  tick()
  expect(m.climb).toBe(0)
  expect(m.vx).toBe(-7)
})

it('rejects high walls and low headroom and skips a clean jump', async () => {
  const { m, tick } = await setup([
    { x: 1, y: 0, w: 3, h: 5 }, { x: 1, y: 2, w: 3, h: 1 },
    { x: -5, y: 1, w: 4, h: 5 }, { x: 7, y: 0, w: 3, h: 5 },
  ], -.25)
  tick({ axis: 1 }, 20)
  expect(m.climb).toBe(0)
  expect(m.y).toBeLessThan(-1)
  m.teleport(0, -.25)
  tick({ axis: -1 }, 20)
  expect(m.climb).toBe(0)
  expect(m.y).toBeLessThan(-1)
  m.teleport(7.5, 0)
  tick({ axis: 1, jump: true, held: true })
  tick({ axis: 1, held: true }, 20)
  expect(m.climb).toBe(0)
  expect(m.y).toBeGreaterThan(2.5)
})

it('grants one midair dash, stops at thin walls, and resets on teleport', async () => {
  const { m, tick } = await setup([floor, { x: 5, y: 6, w: 0.03, h: 6 }], 3)
  tick({ dash: true })
  tick({}, 8)
  expect(m.x).toBeCloseTo(3.5)
  tick({ dash: true })
  expect(m.dash).toBe(0)
  m.teleport(4, 0)
  tick({ dash: true })
  tick()
  expect(m.x).toBeCloseTo(4.65)
  expect(m.dash).toBe(0)
})

it('accepts a late jump off an edge and a buffered jump just before landing', async () => {
  const { m, tick } = await setup([{ ...floor, w: 10 }])
  tick({ axis: 1 }, 7)
  expect(m.grounded).toBe(false)
  tick({ jump: true, held: true })
  expect(m.vy).toBeGreaterThan(12)
  m.teleport(-1, 0.08)
  tick({ jump: true, held: true })
  tick({ held: true }, 5)
  expect(m.vy).toBeGreaterThan(12)
})

it('cancels a dash on hit and keeps knockback independent of jump release', async () => {
  const { m, tick } = await setup()
  tick({ dash: true })
  m.hit(-7, 10)
  tick({ axis: 1 }, 6)
  expect(m.dash).toBe(0)
  expect(m.x).toBeLessThan(0)
  expect(m.vy).toBeGreaterThan(6)
})
