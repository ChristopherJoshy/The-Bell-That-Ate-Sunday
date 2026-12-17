import { expect, it, onTestFinished } from 'vitest'
import { Game } from '../src/game'
import type { Action, Input } from '../src/input'
import { rooms } from '../src/rooms'
import { fresh } from '../src/save'
import { Sound } from '../src/sound'
import {bridgeEdge, bridgeExit, district, districtNames, marketId, post, walkable, type StreetPosition} from '../src/district'

async function setup(room: number, x = 2.5, bought: number[] = [], defeated: string[] = [], street?:StreetPosition) {
  const data = { ...fresh(), room, x, bought, defeated, street }
  const game = await Game.create(data, new Sound())
  onTestFinished(() => game.dispose())
  function tick(count = 1, ...held: Action[]) {
    const pending = new Set(held)
    const input = {
      down: (a: Action) => held.includes(a),
      take: (a: Action) => pending.delete(a),
      code: (a: Action) => a === 'use' ? 'F' : a,
    } as Input
    for (let i = 0; i < count; i++) game.tick(input)
  }
  return { data, game, tick }
}

for (const room of [2, 4]) {
  it('opens the gate in ' + rooms[room].name + ' with a three-second replay', async () => {
    const [a, b, gate] = rooms[room].gate!
    const { data, game, tick } = await setup(room, a)
    tick(120, 'right')
    expect(game.player.x).toBeLessThan(gate)
    expect(data.gates).toEqual([])
    game.player.teleport(a, 0)
    tick(180)
    tick(60, 'echo', 'right')
    expect(game.plates).toEqual([true, true])
    expect(game.player.x).toBeCloseTo(b - 0.55)
    expect(game.echo?.x).toBe(a)
    expect(data.gates).toEqual([room])
    tick(120)
    expect(game.echo).not.toBeNull()
    tick()
    expect(game.echo).toBeNull()
    expect(game.trail.length).toBe(5)
    tick(130, 'right')
    expect(game.event).toEqual({ type: 'room', room: room + 1, x: 2.5 })
    expect(data.gates).toEqual([room])
  })
}

it('pads early replays without duplicating attacks and restores defeated enemies', async () => {
  const { data, game, tick } = await setup(1, 27.5)
  game.player.facing = 1
  tick(1, 'attack', 'echo')
  const crow = game.enemies[0]
  expect(crow.hp).toBe(3)
  expect(game.echo?.attack).toBe(0)
  tick(178)
  expect(crow.hp).toBe(3)
  tick()
  expect(game.echo?.attack).toBe(1)
  expect(crow.hp).toBe(2)
  expect(data.defeated).toEqual([])
  game.player.teleport(crow.x - 1, 0)
  tick(25, 'attack')
  expect(data.defeated).toEqual(['1:0'])
  const restored = await Game.create(data, new Sound())
  onTestFinished(() => restored.dispose())
  expect(restored.enemies[0].state).toBe('dead')
})

it('returns to a safe ledge without corrupting the room-entry checkpoint and stops on death', async () => {
  const { game, data, tick } = await setup(0)
  game.player.teleport(14, 2)
  tick()
  game.player.teleport(12, -4)
  tick()
  expect(game.player).toMatchObject({ x: 14, y: 2, grounded: true })
  expect(data.hp).toBe(4)
  expect(data.x).toBe(2.5)
  data.hp = 1
  game.player.teleport(12, -4)
  tick(5, 'right')
  expect(game.event?.type).toBe('death')
  expect(data.hp).toBe(0)
  expect(game.player.x).toBe(14)
})

it('applies pickup upgrades and never awards the same cog twice', async () => {
  const basic = await setup(0)
  basic.tick()
  expect(basic.data.coins).toBe(10)
  basic.game.player.teleport(4, 0)
  basic.tick(10)
  expect(basic.data.coins).toBe(15)
  const upgraded = await setup(0, 2.5, [1, 4])
  upgraded.tick(10)
  expect(upgraded.data.collected).toEqual(['0:0'])
  expect(upgraded.data.coins).toBe(20)
})

it('uses remapped prompts, optional doors and both secret exits', async () => {
  for (const index of [0, 3]) {
    const { game, tick } = await setup(index)
    const [x, y, target] = game.room.door!
    game.player.teleport(x, y)
    tick(1, 'use')
    expect(game.prompt).toContain('F')
    expect(game.event).toEqual({ type: 'room', room: target, x: 2.5 })
    for (const dir of ['left', 'right'] as const) {
      const secret = await setup(target, dir === 'left' ? 2.5 : rooms[target].width - 2.5)
      secret.tick(60, dir)
      expect(secret.game.event).toMatchObject({ type: 'room', room: index })
    }
  }
})

it('emits a note and ending at the story landmarks', async () => {
  const row = await setup(0, 7.5)
  row.tick(1, 'use')
  expect(row.game.event).toEqual({ type: 'note', text: rooms[0].notes[0][2] })
  const garden = await setup(7, 14)
  garden.tick(1, 'use')
  expect(garden.game.event?.type).toBe('ending')
  expect(garden.data.ended).toBe(true)
})

const towns=Object.keys(districtNames).map(Number)
function inTown(id:number,x:number,z=11){
  return setup(id,2.85,[],[],{x,z,heading:0})
}

it('has one merchant, one market and no rooftop shop', async () => {
  const names=[...rooms.map(room=>room.name),...Object.values(districtNames)]
  expect(new Set(names).size).toBe(names.length)
  expect(names.filter(name=>/market|bazaar/i.test(name))).toEqual(['Lantern Market'])
  for (const id of towns) {
    const {game,tick}=await inTown(id,7.5)
    tick(1,'use')
    if(id===marketId){
      expect(game.event).toEqual({type:'shop',text:'Lantern Market'})
      expect(game.prompt).toContain('F · Trade')
    }else{
      expect(game.town?.owl).toBeUndefined()
      expect(game.town?.blocks.some(b=>b.kind==='stall')).toBe(false)
      expect(game.event).toBeNull()
    }
  }
  const roof=await setup(marketId,8)
  roof.tick(1,'use')
  expect(roof.game.event).toBeNull()
  expect(roof.game.prompt).not.toMatch(/shop|trade/i)
})

it.each(towns)('walks both bridges in district %i and only exits offscreen', async id=>{
  const town=district(id)
  for(const sign of [-1,1]){
    const edge=sign<0?0:town.width
    const dir=sign<0?'left':'right'
    const {game,data,tick}=await inTown(id,edge-sign)
    const progress=()=>sign*(data.street!.x-edge)
    tick(1,'use')
    expect(game.event).toBeNull()
    tick(32,dir)
    expect(progress()).toBeGreaterThan(1)
    tick(60,'up')
    expect(data.street!.z).toBeGreaterThanOrEqual(9.6)
    tick(70,'down')
    expect(data.street!.z).toBeLessThanOrEqual(12.4)
    tick(32,sign<0?'right':'left')
    expect(progress()).toBeLessThan(0)
    for(let i=0;i<125 && !game.event;i++){
      if(progress()>bridgeEdge)tick()
      else tick(1,dir)
      if(progress()<bridgeExit)expect(game.event).toBeNull()
    }
    expect(progress()).toBeGreaterThanOrEqual(bridgeExit)
    expect(game.event).toEqual({type:'stairs'})
    expect(data.hp).toBe(5)
    for(const z of [9.6,12.4])expect(walkable(town,edge+sign*3,z)).toBe(true)
    for(const z of [9.59,12.41])expect(walkable(town,edge+sign*3,z)).toBe(false)
  }
})

it('restores old positions near newly solid props and preserves bridge saves',async()=>{
  const town=district(marketId)
  for(const {x,z} of [town.owl!,post]){
    expect(walkable(town,x,z)).toBe(false)
    const {data,tick}=await inTown(marketId,x,z)
    expect(walkable(town,x,data.street!.z)).toBe(true)
    tick(90,'up')
    expect(data.street!.z).toBeGreaterThan(z)
  }
  const bridge=await inTown(marketId,-2.4)
  bridge.tick(30)
  expect(bridge.data.street?.x).toBe(-2.4)
  expect(bridge.game.event).toBeNull()
})

it.each(['left', 'right'] as const)('keeps the roof under Pip until the scarf clears the %s edge', async dir => {
  const room=rooms[1]
  const { game, tick, data }=await setup(1,dir==='left'?2.5:room.width-2.5)
  const outside=()=>dir==='left'?-game.player.x:game.player.x-room.width
  for(let i=0;i<70&&!game.event;i++){
    if(outside()>.2)tick()
    else tick(1,dir)
    expect(game.player.grounded).toBe(true)
    if(outside()<1.5)expect(game.event).toBeNull()
  }
  expect(outside()).toBeGreaterThanOrEqual(1.5)
  expect(outside()).toBeLessThan(1.8)
  expect(data.hp).toBe(5)
  expect(game.event).toEqual({type:'room', room:dir==='left'?0:2, x:dir==='left'?rooms[0].width-2.5:2.5})
})

it('lets Pip turn back before disappearing off the edge', async () => {
  const {game,tick}=await setup(1)
  game.player.teleport(-.45,0)
  tick(18,'right')
  expect(game.event).toBeNull()
  expect(game.player.x).toBeGreaterThan(0)
  expect(game.player.grounded).toBe(true)
})

it('locks both ends of the arena until the Warden falls, then allows both exits', async () => {
  const locked = await setup(6, 20)
  locked.tick(40, 'right')
  expect(locked.game.event).toBeNull()
  expect(locked.game.player.x).toBeCloseTo(rooms[6].width - .4)
  const left = await setup(6)
  left.tick(50, 'left')
  expect(left.game.event).toBeNull()
  expect(left.game.player.x).toBeCloseTo(.4)

  const { game, data, tick } = await setup(6)
  const boss = game.enemies[0]
  for (let frame = 0; frame < 1800 && boss.hp && !game.event; frame++) {
    const actions: Action[] = ['attack']
    const dx = boss.x - game.player.x
    if (Math.abs(dx) > 1.6 || dx * game.player.facing < 0) actions.push(dx < 0 ? 'left' : 'right')
    if (boss.state === 'warn' && boss.progress > 0.8 || game.player.vy > 0) actions.push('jump')
    if (frame && frame % 180 === 0) actions.push('echo')
    tick(1, ...actions)
  }
  expect(data.defeated).toEqual(['6:0'])
  tick(250, 'right')
  expect(game.event).toEqual({ type: 'room', room: 7, x: 2.5 })
  const back = await setup(6, 2.5, [], ['6:0'])
  back.tick(60, 'left')
  expect(back.game.event).toEqual({ type: 'room', room: 5, x: rooms[5].width - 2.5 })
})
