import type { Game } from './game'
import type { Input } from './input'

const tick = 1 / 60
// Subtracting frame timestamps can leave a complete tick just shy of 1/60.
// Allow one picosecond of rounding error at that boundary only.
const tolerance = 1e-12

export function advanceGame(game: Game, input: Input, seconds: number) {
  while (seconds >= tick - tolerance) {
    game.tick(input)
    seconds -= tick
    if (game.event) break
  }
  return Math.max(0, seconds)
}
