import { expect, it } from 'vitest'
import { Enemy } from '../src/encounter'
import { createMotor } from '../src/motor'

const left = { x: 2, y: 0 }
const right = { x: 18, y: 0 }

it('allows contact with the Warden and jumping over the moving shield',()=>{
  for(const [offset,y,damage] of [[0,0,false],[-.8,0,false],[.8,1,false],[.8,0,true]] as const){
    const boss=new Enemy('warden',15,0)
    for(let i=0;i<96;i++)expect(boss.tick(left,null).damage).toBe(false)
    expect(boss.state).toBe('strike')
    expect(boss.tick({x:boss.x+boss.facing*(offset+.21),y},null).damage).toBe(damage)
  }
})

it('crows stay in territory and stop taking bait after two missed dives', () => {
  const crow = new Enemy('crow', 10, 0)
  for (let frame = 0; frame < 80; frame++) crow.tick(left, null)
  expect(crow.state).toBe('idle')
  const cues = []
  let hits = 0
  let min = crow.x
  let max = crow.x
  for (let frame = 0; frame < 430; frame++) {
    const e = crow.tick({ x: 13, y: 0 }, { x: 6, y: 0 })
    if (e.warn) cues.push(crow.facing)
    if (e.damage) hits++
    min = Math.min(crow.x, min)
    max = Math.max(crow.x, max)
  }
  expect([min, max]).toEqual([7, 13])
  expect(cues).toEqual([-1, -1, 1])
  expect(crow.memory).toBe(2)
  expect(hits).toBeGreaterThan(0)
})

it('telegraphs a committed charge, rejects attacks on guard, then exposes a counter', () => {
  const boss = new Enemy('warden', 15, 0)
  for (let i = 0; i < 42; i++) expect(boss.tick(left, null).damage).toBe(false)
  expect(boss.state).toBe('warn')
  expect(boss.hit(13, 0, 1)).toBe(false)
  for (let i = 0; i < 120; i++) expect(boss.tick(right, null).damage).toBe(false)
  expect(boss.x).toBe(2)
  expect(boss.state).toBe('recover')
  expect(boss.hit(4.5, 0, 1)).toBe(false)
  expect(boss.hit(4.5, 0, -1)).toBe(true)
  expect(boss.hp).toBe(11)
})

it('staggers a diving crow and makes the next attack quicker as health falls', () => {
  const crow = new Enemy('crow', 10, 0)
  for (let i=0;i<82;i++) crow.tick(left, null)
  const target = {x: 7, y: 0}
  for (let i=0;i<41;i++) crow.tick(target, null)
  expect(crow.state).toBe('strike')
  const x = crow.x
  expect(crow.hit(x-1, 0, 1)).toBe(true)
  expect(crow.hp).toBe(3)
  for (let i=0;i<6;i++) {
    expect(crow.tick(target,null).damage).toBe(false)
    expect(crow.x).toBe(x)
  }
  crow.tick(target,null)
  expect(crow.x).toBeLessThan(x)

  const cycle = (hp: number) => {
    const enemy = new Enemy('crow',10,0)
    enemy.hp = hp
    const ticks = { idle: 0, warn: 0, strike: 0, recover: 0 }
    let cues = 0
    for(let i=0;i<300 && cues<2;i++) {
      if(enemy.state!=='dead')ticks[enemy.state]++
      if(enemy.tick(target,null).warn)cues++
    }
    expect(cues).toBe(2)
    return ticks
  }
  const healthy = cycle(4), injured = cycle(1)
  for(const state of ['idle','warn','strike','recover'] as const) {
    expect(injured[state]).toBeLessThan(healthy[state])
  }
  expect(injured.warn).toBeGreaterThanOrEqual(24)
})

it('clears every phase of waves with real jump timing and removes hazards on defeat', async () => {
  const hero = await createMotor([{ x: 0, y: 0, w: 22, h: 1 }], 6, 0)
  try {
    for (const phase of [1, 2, 3]) {
      const boss = new Enemy('warden', 15, 0)
      boss.hp = 16 - phase * 4
      let waves = 0
      let damage = 0
      for (let i = 0; i < 600; i++) {
        const e = boss.tick(boss.intent === 'charge' ? left : hero, null)
        if (boss.intent !== 'wave') continue
        if (e.impact) waves++
        if (e.damage) damage++
        hero.step({ axis: 0, jump: e.impact, held: true, down: false, dash: false })
        if (boss.state === 'recover' && boss.progress > 0.5) break
      }
      expect(waves).toBe(phase)
      expect(damage).toBe(0)
      expect(boss.waves.length).toBeGreaterThan(0)
      for (let i = 0; i < 4; i++) expect(boss.hit(4, 0, -1)).toBe(true)
      expect(boss.hit(4, 0, -1)).toBe(false)
      expect(boss.hp).toBe(12-phase*4)
      if(phase===3){
        expect(boss.waves).toHaveLength(0)
        expect(boss.state).toBe('dead')
        expect(boss.tick(left, null)).toEqual({ damage: false, warn: false, impact: false })
      }else{
        expect(boss.state).toBe('idle')
      }
    }
  } finally {
    hero.dispose()
  }
})

it('keeps all three rings meaningful even if every strike and echo connects',()=>{
  const boss=new Enemy('warden',15,0)
  const tells:string[]=[]
  for(let i=0;i<1600&&boss.hp;i++){
    if(boss.tick(left,null).warn)tells.push(boss.phase+' '+boss.intent)
    for(let j=0;j<2;j++)boss.hit(boss.x+1,0,-1)
  }
  expect(tells).toEqual(['1 charge','2 wave','3 charge','3 wave'])
  expect(boss.hp).toBe(0)
})
