import { expect, it, vi } from 'vitest'
import { Game } from '../src/game'
import type { Action, Input } from '../src/input'
import { fresh } from '../src/save'
import { Sound } from '../src/sound'
import { advanceGame } from '../src/timing'

// The three displays share a frame boundary every sixth of a second.
// Run to the first roof, jump to the next, dash to the door, then replay it.
const controls: Record<number, Action[]> = {
  0: ['right'], 7: ['right', 'jump'], 11: ['right'],
  12: ['right', 'jump'], 14: ['right', 'dash'], 15: [],
  18: ['echo', 'attack'], 19: [],
}

async function run(hz: number) {
  const game = await Game.create(fresh(), new Sound())
  const ticks = vi.spyOn(game, 'tick')
  const pending = new Set<Action>()
  let held: Action[] = []
  const input = {
    down: (key: Action) => held.includes(key),
    take: (key: Action) => pending.delete(key),
    code: (key: Action) => key,
  } as Input
  const frames = []
  const interval = hz / 6
  let last = 0, rem = 0
  try {
    for (let i = 0; i < hz * 6; i++) {
      const change = controls[i / interval]
      if (change) {
        for (const key of change) if (!held.includes(key)) pending.add(key)
        held = change
      }
      const now = (i + 1) * 1000 / hz
      rem = advanceGame(game, input, rem + (now - last) / 1000)
      last = now
      if ((i + 1) % interval === 0) {
        expect(ticks.mock.calls.length, `${hz} Hz at ${now} ms`).toBe((i + 1) / interval * 10)
        frames.push({ pose: game.trail.at(-1), echo: game.echo })
      }
    }
    expect(game.player).toMatchObject({ y: game.room.door![1], grounded: true })
    expect(Math.abs(game.player.x - game.room.door![0])).toBeLessThan(1.5)
    expect(frames.some(f => f.echo && f.echo.vy > 0)).toBe(true)
    expect(game.data.hp).toBe(5)
    return frames
  } finally {
    game.dispose()
  }
}

it('matches movement and echo playback at 30, 60 and 144 Hz', async () => {
  const baseline = await run(60)
  expect(await run(30)).toEqual(baseline)
  expect(await run(144)).toEqual(baseline)
})
