import { expect, it } from 'vitest'
import { createMotor } from '../src/motor'
import { rooms, type Room } from '../src/rooms'

// Use the actual fixed-step player. Walk all the way to each take-off point,
// clear the break in the street, brake, and walk across the next roof.
async function traverse(room: Room, direction: 1 | -1) {
  const start = direction === 1 ? 2.5 : room.width - 2.5
  const m = await createMotor(room.platforms, start, 0)
  const roofs = direction === 1 ? room.platforms : [...room.platforms].reverse()
  const visited = new Set<number>()
  function move(x: number, y: number, jumping: boolean, dash = false) {
    for (let t = 0; t < 240; t++) {
      const dx = x - m.x
      const axis = Math.abs(dx) < 0.16 ? 0 : Math.sign(dx)
      m.step({ axis, jump: jumping && t === 0, held: true, dash: dash && t === 27, down: false })
      room.coins.forEach(([cx, cy], i) => {
        if (Math.hypot(cx - m.x, cy - m.y - 0.85) <= 0.95) visited.add(i)
      })
      if (m.y < -3 || (m.grounded && !m.vx && t > 1)) break
    }
    const context = `${room.name} expected (${x}, ${y}), reached (${m.x}, ${m.y})`
    expect(m.grounded && m.y === y && Math.abs(m.x - x) < 0.2, context).toBe(true)
  }
  try {
    // The garden's second row is an optional pair of leaps above the lawn.
    if (room.nell && direction === -1) {
      move(12, 0, false)
      move(8, 0, true)
      move(4, 0, true)
    }
    for (let i = 1; i < roofs.length; i++) {
      const from = roofs[i - 1], to = roofs[i]
      const edge = direction === 1 ? from.x + from.w : from.x
      const next = direction === 1 ? to.x : to.x + to.w
      const gap = Math.abs(next - edge)
      move(edge - direction * 0.55, from.y, false)
      move(next + direction * 0.8, to.y, true, gap > 5)
    }
    move(room.width - start, 0, false)
    return visited
  } finally {
    m.dispose()
  }
}

for (const room of rooms) {
  it(`crosses ${room.name} both ways and reaches every gear`, async () => {
    const outward = await traverse(room, 1)
    const returning = await traverse(room, -1)
    expect(room.coins.filter((_, i) => !outward.has(i) && !returning.has(i))).toEqual([])
  })
}

it('never stacks roofs, suspends a ledge or places ground beneath a crossing', () => {
  for (const room of rooms) {
    for (const [i, roof] of room.platforms.entries()) {
      expect(roof.oneWay).toBeFalsy()
      expect(roof.y - roof.h).toBe(-5)
      expect(roof.w).toBeGreaterThanOrEqual(2)
      if (i) {
        const previous = room.platforms[i - 1]
        expect(roof.x - previous.x - previous.w).toBeGreaterThanOrEqual(1.5)
      }
    }
  }
})

it('keeps every saved gear index and every interaction on a reachable route', () => {
  expect(rooms.map(r => r.coins.length)).toEqual([16, 18, 17, 17, 17, 17, 0, 12, 18, 18])
  for (const room of rooms) {
    const floorAt = (x: number, y: number) => room.platforms.some(p => p.y === y && p.x + 0.5 <= x && p.x + p.w - 0.5 >= x)
    expect(floorAt(2.5, 0) && floorAt(room.width - 2.5, 0)).toBe(true)
    for (const [x, y, text] of room.notes) {
      expect(floorAt(x, y)).toBe(true)
      expect(text.length).toBeLessThanOrEqual(110)
    }
    for (const [x, y] of room.crows) expect(floorAt(x, y)).toBe(true)
    if (room.door) expect(floorAt(room.door[0], room.door[1])).toBe(true)
    if (room.owl) expect(floorAt(room.owl, 0)).toBe(true)
    if (room.nell) expect(floorAt(room.nell, 0)).toBe(true)
    if (room.gate) {
      const [a, b, gate] = room.gate
      expect(gate).toBe(room.width - 4)
      expect((b - a) / 6).toBeLessThan(3)
      for (const x of room.gate) expect(floorAt(x, 0)).toBe(true)
    }
    for (const [x, y] of room.coins) {
      expect(room.platforms.some(p => x >= p.x && x <= p.x + p.w && y <= p.y)).toBe(false)
    }
  }
})
