import { expect, it, onTestFinished, vi } from 'vitest'
import { Game } from '../src/game'
import { fresh } from '../src/save'
import { Sound } from '../src/sound'

async function enter(sound: Sound, room: number, defeated: string[] = []) {
  const game = await Game.create({ ...fresh(), room, defeated }, sound)
  onTestFinished(() => game.dispose())
  return game
}

it('follows nearby threats, low health and unfinished echo gates', async () => {
  const sound = new Sound()
  const game = await enter(sound, 2)
  const music = vi.spyOn(sound, 'situation')
  sound.follow(game)
  expect(music).toHaveBeenLastCalledWith('danger', 1, false)
  game.player.teleport(38, 0)
  game.data.hp = 1
  sound.follow(game)
  expect(music).toHaveBeenLastCalledWith('puzzle', 1, true)
  game.data.gates.push(2)
  sound.follow(game)
  expect(music).toHaveBeenLastCalledWith('explore', 1, true)
})

it('tracks each Warden windup and scores the victory once, even on Continue', async () => {
  const sound = new Sound()
  const game = await enter(sound, 6)
  const warden = game.enemies[0]
  const music = vi.spyOn(sound, 'situation')
  const calls: string[] = []
  for (let frame = 0; frame < 1600 && warden.hp; frame++) {
    const { warn } = warden.tick(game.player, null)
    sound.follow(game)
    if (warn) {
      const [mode, phase] = music.mock.lastCall!
      calls.push(phase + ' ' + mode)
    }
    if (warden.exposed) {
      expect(music).toHaveBeenLastCalledWith('exposed', warden.phase, false)
      warden.hit(warden.x + 1, 0, -1)
    }
  }
  expect(calls).toEqual(['1 charge', '2 wave', '3 charge', '3 wave'])
  sound.scene('garden', 'brass')
  sound.follow(game)
  sound.follow(game)
  sound.follow(await enter(sound, 6, ['6:0']))
  expect(music.mock.calls.filter(([mode]) => mode === 'victory')).toHaveLength(1)
})

it('starts the boss score again when retrying in the same room', async () => {
  const sound = new Sound()
  await enter(sound, 6)
  sound.situation('defeat')
  const music = vi.spyOn(sound, 'situation')
  await enter(sound, 6)
  expect(music).toHaveBeenCalledWith('guard')
})
