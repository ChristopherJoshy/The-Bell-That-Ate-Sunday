import { Enemy } from './encounter'
import type { Input } from './input'
import { createMotor } from './motor'
import { stepDistance } from './pip'
import { bridgeExit, district, districtNames, onDeck, post, stairs, walk, walkable, type District } from './district'
import { rooms, type Room } from './rooms'
import type { Save } from './save'
import type { Sound } from './sound'

export type Frame = {
  x: number; y: number; vx: number; vy: number
  facing: number; grounded: boolean; attack: number; climb: number
}
type Motor = Awaited<ReturnType<typeof createMotor>>
type GameEvent = { type: 'room'; room: number; x: number }
  | { type:'stairs' } | { type:'fountain' }
  | { type: 'note' | 'shop' | 'ending' | 'death'; text: string }

const replayTicks = 3 * 60
const swingTicks = 12
// The scarf trails 1.3 units behind Pip, with some extra travel as it billows.
const exitMargin = 1.65

export class Game {
  enemies: Enemy[]
  echo: Frame | null = null
  trail: Frame[] = []
  private swingTime = 0
  get attack() { return this.swingTime / swingTicks }
  invulnerable = 0
  effect = 0
  plates = [false, false]
  prompt = ''
  tip = ''
  checkpoint: { x: number; y: number }
  event: GameEvent | null = null
  private history: Frame[] = []
  private replay: Frame[] = []
  private cooldown = 0
  private stride = 0
  readonly town?:District
  walkingSpeed=0
  get name(){return this.town?.name??this.room.name}

  static async create(data: Save, audio: Sound): Promise<Game> {
    const room = rooms[data.room]
    const safe = room.platforms.some(p => p.y === 0 && data.x >= p.x + 0.5 && data.x <= p.x + p.w - 0.5)
    if (!safe || (room.gate && !data.gates.includes(data.room) && data.x >= room.gate[2])) data.x = 2.5
    // Continue the outer roofs beneath the offscreen steps without extending
    // playable checkpoints, spawn ranges or the rendered length of the room.
    const floor = room.platforms.map((roof, i, list) => {
      const left = i === 0 ? exitMargin + 1 : 0
      const right = i === list.length - 1 ? exitMargin + 1 : 0
      return { ...roof, x: roof.x - left, w: roof.w + left + right }
    })
    const player = await createMotor(floor, data.x, 0)
    player.facing = data.x > room.width / 2 ? -1 : 1
    return new Game(data, audio, room, player)
  }

  private constructor(public data: Save, private audio: Sound, public room: Room, public player: Motor) {
    if (!data.seen.includes(data.room)) data.seen.push(data.room)
    this.checkpoint = { x: player.x, y: player.y }
    this.history = Array(replayTicks).fill(this.frame())
    if(data.street){
      this.town=district(data.room)
      if(!walkable(this.town,data.street.x,data.street.z))data.street.z=11
    }
    this.enemies = this.town?[]:room.crows.map(([x, y], i) => new Enemy('crow', x, y, data.memory[this.id(i)]))
    if (room.scene === 'boss') this.enemies.push(new Enemy('warden', 15, 0))
    this.enemies.forEach((enemy, i) => {
      if (data.defeated.includes(this.id(i))) {
        enemy.hp = 0
        enemy.state = 'dead'
      }
    })
    const scene = room.scene
    const region = scene === 'market' ? 'city' : scene === 'below' || scene === 'springs' ? 'depths' : scene
    audio.scene(region === 'boss' && !this.enemies[0].hp ? 'garden' : region, [5,6,9].includes(data.room)?'brass':undefined)
  }

  private id(index: number) {
    return this.data.room + ':' + index
  }

  private frame(): Frame {
    const { x, y, vx, vy, facing, grounded, climb } = this.player
    return { x, y, vx, vy, facing, grounded, climb, attack: this.attack }
  }

  tick(input: Input) {
    if (this.event) return
    if(this.town)return this.explore(input,this.town)
    const p = this.player
    const grounded = p.grounded
    const dashing = p.dash > 0
    const vy = p.vy
    this.effect = Math.max(0, this.effect - 0.075)
    this.invulnerable = Math.max(0, this.invulnerable - 1 / 60)
    // Releasing the key outside the camera should finish the crossing.
    // A deliberate turn still takes precedence while the scarf is visible.
    const leaving = p.x < 0 ? -1 : p.x > this.room.width ? 1 : 0
    p.step({
      axis: (Number(input.down('right')) - Number(input.down('left'))) || leaving,
      jump: input.take('jump'), held: input.down('jump'),
      dash: input.take('dash'), down: input.down('down'),
    })
    if (p.dash && !dashing) this.audio.play('dash')
    if (p.vy > 0 && vy <= 0) this.audio.play('jump')
    if (p.grounded && !grounded && vy < -3) {
      this.audio.play('land')
      if (vy < -14) this.effect = 0.22
    }
    if (p.grounded && !p.dash && p.vx*p.facing>0) this.footsteps(Math.abs(p.vx))
    this.bounds()
    if (this.event) return
    if (p.y < -3) {
      this.audio.play('splash')
      p.teleport(this.checkpoint.x, this.checkpoint.y)
      this.hurt()
      this.swingTime = 0
      this.trail = []
      this.history.fill(this.frame())
      this.replay = []
      this.echo = null
      return
    }
    if (p.grounded) {
      const floor = this.room.platforms.find(s => s.y === p.y && p.x >= s.x + 0.7 && p.x <= s.x + s.w - 0.7)
      if (floor) this.checkpoint = { x: p.x, y: p.y }
    }
    this.cooldown = Math.max(0, this.cooldown - 1)
    if (this.swingTime) this.swingTime--
    if (p.climb) this.swingTime = 0
    if ((input.take('attack') || input.down('attack')) && !this.cooldown && !p.climb) {
      this.swingTime = swingTicks
      this.cooldown = this.data.bought.includes(2) ? 16 : 24
    }

    // Snapshot immutable poses so replay stays independent of the rolling recording.
    const pose = this.frame()
    this.history.shift()
    this.history.push(pose)
    this.trail.push(pose)
    if (this.trail.length > 5) this.trail.shift()
    if (input.take('echo') && !this.replay.length) {
      this.replay = this.history.slice()
      this.audio.play('echo')
    }
    this.echo = this.replay.shift() ?? null
    if (pose.attack === 1) this.swing(pose)
    if (this.echo?.attack === 1) this.swing(this.echo)
    this.combat()
    if (this.event) return
    this.collect()
    this.gate()
    this.interact(input)
  }

  private footsteps(speed:number){
    this.stride+=speed/60
    if(this.stride>=stepDistance){
      this.audio.play('step')
      this.stride-=stepDistance
    }
  }

  private explore(input:Input,town:District){
    const pos=this.data.street!
    this.walkingSpeed=walk(pos,town,input,Math.min(6,this.walkingSpeed+.5))
    this.footsteps(this.walkingSpeed)
    const {x,z}=pos
    const near=(u:number,v:number,r:number)=>Math.hypot(x-u,z-v)<r
    const use=input.take('use')
    this.tip='Walk across either bridge to reach '+this.room.name+'.'
    this.prompt=''
    const key=input.code('use')+' · '
    if(onDeck(town,z)&&(x<2.2||x>town.width-2.2)){
      this.prompt=x<2.2?'← '+this.room.name:this.room.name+' →'
      if(x<=-bridgeExit||x>=town.width+bridgeExit)this.event={type:'stairs'}
    }else if(near(16,11,3.95)){
      this.prompt=key+(this.data.fountains?.includes(town.id)?'Travel by fountain':'Wake the fountain')
      if(use)this.event={type:'fountain'}
    }else if(town.owl&&near(town.owl.x,town.owl.z,2.35)){
      this.prompt=key+'Trade with the owl'
      if(use)this.event={type:'shop',text:town.name}
    }else if(near(post.x,post.z,1.8)){
      this.prompt=key+'Read the post'
      if(use)this.event={type:'note',text:town.id===0?'The tower keeps swallowing Sundays. Wake two fountains to travel between them. — Nell':
        town.id===1?'Two floor plates guard the aqueduct. Leave an echo on one. Run to the other. — Nell':
        town.id===3?'Below the choir, follow the water to the old clock. The Warden sleeps between strikes. — Nell':
        'I saved the sugar bell for you. Come up to the garden. — Nell'}
    }
    if(this.event)this.audio.play('select')
  }

  private bounds() {
    const { room, player: p, data } = this
    const gate = room.gate
    const locked = room.scene === 'boss' && this.enemies[0].hp > 0
    const right = gate && !data.gates.includes(data.room) ? gate[2] - 0.6
      : locked || room.nell !== undefined ? room.width - 0.4 : Infinity
    if ((locked || data.room === 0) && p.x < 0.4) { p.x = 0.4; p.vx = 0 }
    if (p.x > right) { p.x = right; p.vx = 0 }
    if (p.x > -exitMargin && p.x < room.width + exitMargin) return
    const left = p.x < 0
    const secret = data.room >= 8
    const next = secret ? rooms.findIndex(r => r.door?.[2] === data.room) : data.room + (left ? -1 : 1)
    const x = (secret ? !left : left) ? rooms[next].width - 2.5 : 2.5
    this.event = { type: 'room', room: next, x }
  }

  private swing(frame: Frame) {
    this.audio.play('swing', (frame.x - this.player.x) / 10)
    this.enemies.forEach((enemy, i) => {
      if (!enemy.hit(frame.x, frame.y, frame.facing)) return
      this.effect = Math.max(this.effect, enemy.hp ? .45 : .75)
      this.audio.play('hit', (enemy.x - this.player.x) / 10)
      if (enemy.hp === 0) {
        this.data.defeated.push(this.id(i))
        if (enemy.kind === 'warden') {
          this.audio.play('bell')
          this.audio.scene('garden','brass')
          this.effect = 1
        }
      }
    })
  }

  private combat() {
    const p = this.player
    for (const [i, enemy] of this.enemies.entries()) {
      const e = enemy.tick(p, this.echo)
      if (enemy.memory) this.data.memory[this.id(i)] = enemy.memory
      const pan = (enemy.x - p.x) / 10
      if (e.warn) this.audio.play(enemy.kind === 'crow' ? 'crow' : enemy.intent === 'wave' ? 'wave' : 'warn', pan)
      if (e.impact) {
        this.audio.play(enemy.intent === 'wave' ? 'bell' : 'swing', pan)
        if (enemy.kind === 'warden') this.effect = Math.max(this.effect, .35)
      }
      if (e.damage && !this.invulnerable && !p.dash) {
        p.hit(p.x < enemy.x ? -6 : 6, 6)
        this.hurt()
      }
    }
  }

  private hurt() {
    this.data.hp = Math.max(0, this.data.hp - 1)
    this.audio.play('hurt')
    this.invulnerable = this.data.bought.includes(3) ? 1.8 : 1.1
    this.effect = 0.85
    if (this.data.hp === 0) this.event = { type: 'death', text: 'The Bell turns back one minute.' }
  }

  private collect() {
    const radius = this.data.bought.includes(1) ? 2.2 : 0.95
    this.room.coins.forEach(([x, y], i) => {
      const dx = x - this.player.x
      if (Math.hypot(dx, y - this.player.y - 0.85) > radius || this.data.collected.includes(this.id(i))) return
      this.data.collected.push(this.id(i))
      this.data.coins += this.data.bought.includes(4) ? 10 : 5
      this.audio.play('chime', dx / 4)
    })
  }

  private gate() {
    const gate = this.room.gate
    if (!gate || this.data.gates.includes(this.data.room)) return
    const on = (p: Frame | Motor | null, x: number) => !!p && p.grounded && p.y === 0 && Math.abs(p.x - x) <= 0.95
    for (let i = 0; i < 2; i++) {
      const pressed = on(this.player, gate[i]) || on(this.echo, gate[i])
      if (pressed && !this.plates[i]) this.audio.play('chime')
      this.plates[i] = pressed
    }
    if (this.plates[0] && this.plates[1]) {
      this.data.gates.push(this.data.room)
      this.audio.play('bell')
      this.effect = 0.55
    }
  }

  private interact(input: Input) {
    this.prompt = ''
    this.tip = this.hint(input)
    const use = input.take('use')
    const { x, y } = this.player
    const near = (px: number, py = 0) => Math.abs(px - x) < 1.5 && Math.abs(py - y) < 1.15
    const { door, nell, notes } = this.room
    const note = notes.find(([nx, ny]) => near(nx, ny))
    const key = input.code('use') + ' · '
    if (note) {
      this.prompt = key + (this.data.room===8?'Read the carving':'Read Nell’s letter')
      if (use) this.event = { type: 'note', text: note[2] }
    } else if (districtNames[this.data.room]&&near(stairs)&&this.player.grounded) {
      this.prompt = key + 'Descend to ' + districtNames[this.data.room] + '    ·    Rooftops →'
      if(use)this.event={type:'stairs'}
    } else if (door && near(door[0], door[1])) {
      this.prompt = key + 'Enter ' + rooms[door[2]].name
      if (use) this.event = { type: 'room', room: door[2], x: 2.5 }
    } else if (nell !== undefined && near(nell)) {
      this.prompt = key + 'Talk to Nell'
      if (use) {
        this.data.ended = true
        this.audio.scene('ending')
        this.audio.play('victory')
        this.event = { type: 'ending', text: '“Seven cakes,” said Nell. “I hope you’re hungry.”' }
      }
    }
    if (this.event && this.event.type !== 'ending') this.audio.play('select')
  }

  private hint(input: Input) {
    const { room, player: p, data } = this
    const gate = room.gate
    if (gate && p.x > gate[0] - 5 && !data.gates.includes(data.room)) {
      return this.echo ? 'Stand on the other plate while your echo returns.' :
        'Pause on one plate. Press ' + input.code('echo') + ' and run to the other.'
    }
    if (room.scene === 'boss') {
      const boss = this.enemies[0]
      if (!boss.hp) return 'Sunday is waiting beyond the Bell. Go right.'
      if (boss.exposed) return input.code('attack') + ' · Strike while the Warden rests!'
      if (boss.state === 'idle') return 'Watch the floor. The Warden is winding up.'
      return input.code('jump') + ' · Jump over ' + (boss.intent === 'wave' ? 'each wave.' : 'the charge.') + '     '+ input.code('dash') + ' · Dash through'
    }
    if (this.enemies.some(e => e.hp && Math.abs(e.x - p.x) < 7)) {
      return input.code('attack') + ' · Strike     ' + input.code('echo') + ' · Replay the last three seconds'
    }
    if (data.room === 0 && p.x < 12) {
      return input.code('left') + ' / ' + input.code('right') + ' · Move     Hold ' + input.code('jump') + ' to jump higher'
    }
    if ([2,4,5].includes(data.room) && p.x > 16 && p.x < 34) {
      return 'Hold ' + input.code('jump') + ', then dash at the top with ' + input.code('dash') + '.'
    }
    if (data.room === 7) return 'Find Nell beneath the trees.'
    if (data.room >= 8) return 'Both ends lead back. Look for a note at the top.'
    if (data.room === 0 && p.x < 17) return 'Hold toward a ledge to catch it and climb.'
    return ''
  }

  dispose() { this.player.dispose() }
}
