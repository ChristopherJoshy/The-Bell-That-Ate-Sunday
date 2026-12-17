type Point = { x: number; y: number }
type State = 'idle' | 'warn' | 'strike' | 'recover' | 'dead'
type Intent = 'dive' | 'charge' | 'wave'
const width = 21 + 1 / 3
const waveSpacing = 66 // a full jump takes 55 ticks
const ringHealth = 4

export class Enemy {
  x: number
  y: number
  hp: number
  readonly maxHp: number
  facing = -1
  state: State = 'idle'
  intent: Intent
  memory: number
  waves: (Point & { vx: number })[] = []

  private origin: Point
  private age = 0
  private duration = 42
  private startX = 0
  private endX = 0
  private baited = false
  private nextIntent: 'charge' | 'wave' = 'charge'
  private openPhase = 0
  private stagger = 0

  constructor(readonly kind: 'crow' | 'warden', x: number, y: number, memory = 0) {
    this.origin = { x, y }
    this.x = x
    this.y = y + (kind === 'crow' ? 1 : 0)
    this.hp = this.maxHp = kind === 'crow' ? 4 : 3 * ringHealth
    this.intent = kind === 'crow' ? 'dive' : 'charge'
    this.memory = Math.min(2, Math.max(0, memory))
  }

  get phase() {
    return this.kind === 'crow' ? 1 : this.hp > 2 * ringHealth ? 1 : this.hp > ringHealth ? 2 : 3
  }

  get progress() {
    return Math.min(1, this.age / this.duration)
  }

  get exposed() {
    return this.kind==='crow' || (this.state==='recover' && this.phase===this.openPhase)
  }

  get destination() { return this.endX }

  private enter(state: State, duration: number) {
    this.state = state
    this.duration = duration
    this.age = 0
  }

  hit(x: number, y: number, facing: number): boolean {
    const boss = this.kind === 'warden'
    if (!this.hp || !this.exposed) return false
    const dx = (this.x - x) * facing
    if (dx < -0.35 || dx > (boss ? 2.65 : 1.85)) return false
    if (y + 1.5 < this.y || y > this.y + (boss ? 4 : 1)) return false
    if (--this.hp === 0) {
      this.enter('dead', 1)
      this.waves.length = 0
    } else if (!boss) {
      // The first blows stop a dive briefly. An injured crow recovers sooner,
      // so even the workshop spring cannot hold it in place indefinitely.
      this.stagger = 3 + this.hp
    } else if (this.openPhase!==this.phase) {
      // The broken ring closes the shield. A replayed swing in the same tick
      // cannot bypass the next lesson, even with the faster workshop spring.
      this.nextIntent=this.phase===2?'wave':'charge'
      this.enter('idle',36)
    }
    return true
  }

  tick(player: Point, echo: Point | null) {
    const event = { damage: false, warn: false, impact: false }
    if (this.state === 'dead') return event
    if (this.stagger > 0) {
      this.stagger--
      return event
    }
    const crow = this.kind === 'crow'
    const wounds = this.maxHp - this.hp
    this.age++
    if (this.state === 'idle') {
      const near = (p: Point) => Math.abs(p.x - this.origin.x) <= 5 + wounds * .5 && Math.abs(p.y - this.origin.y) < 3.5
      const target = crow && echo && this.memory < 2 && near(echo) ? echo : player
      if (!crow || near(target)) {
        this.facing = Math.sign(target.x - this.x) || this.facing
        if (this.age >= this.duration) {
          // Lock the target when the cue begins. Dodging never redirects a strike.
          this.baited = target === echo
          this.startX = this.x
          if (crow) {
            this.endX = Math.max(this.origin.x - 3, Math.min(this.origin.x + 3, target.x))
          } else {
            this.intent = this.nextIntent
            this.nextIntent = this.intent==='charge'?'wave':'charge'
            this.endX = Math.max(2, Math.min(width - 2, target.x + this.facing * 2))
          }
          this.enter('warn', crow ? 38 - 4 * wounds : 60 - 6 * this.phase)
          event.warn = true
        }
      }
    } else if (this.state === 'warn') {
      if (this.age >= this.duration) {
        const chargeTime = Math.ceil(Math.abs(this.endX - this.startX) * 60 / (11 + 2 * this.phase))
        this.enter('strike', crow ? 22 - 2 * wounds : this.intent === 'wave' ? 18 + waveSpacing * (this.phase - 1) : Math.max(12, chargeTime))
      }
    } else if (this.state === 'strike') {
      if (this.intent === 'wave') {
        if ((this.age - 1) % waveSpacing === 0) {
          event.impact = true
          for (const sign of [-1, 1]) {
            this.waves.push({ x: this.x, y: this.y, vx: sign * (6 + this.phase) / 60 })
          }
        }
      } else {
        event.impact = this.age === 1
        this.x = this.startX + (this.endX - this.startX) * this.progress
        if (crow) this.y = this.origin.y + 1 - 0.85 * this.progress
        // Only the moving front of the folded shield can hit Pip. The
        // Warden's body and trailing edge are safe, including on landing.
        const front=(player.x-this.x)*this.facing
        const contact=crow?Math.abs(front)<.72:
          front>.42&&front<1.17&&Math.abs(this.endX-this.startX)>.1
        event.damage = contact && player.y + 1.35 > this.y && player.y < this.y + (crow ? .85 : .94)
        if (event.damage) this.baited = false
      }
      if (this.age >= this.duration) {
        if (crow && this.baited) this.memory++
        // The last ring winds straight from a charge into a full wave cue.
        // Give the previous jump time to land before the first pulse arrives.
        if(!crow&&this.phase===3&&this.intent==='charge'){
          this.enter('idle',24)
        }else{
          this.openPhase=this.phase
          this.enter('recover', crow ? 72 - 12 * wounds : 96 - 6 * this.phase)
        }
      }
    } else if (this.state === 'recover') {
      if (crow) {
        const back = Math.max(0, this.progress * 3 - 2)
        this.x = this.endX + (this.origin.x - this.endX) * back
        this.y = this.origin.y + 0.15 + 0.85 * back
      }
      if (this.age >= this.duration) this.enter('idle', crow ? 30 - 5 * wounds : 24)
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i]
      wave.x += wave.vx
      if (wave.x < 0 || wave.x > width) this.waves.splice(i, 1)
      else if (Math.abs(wave.x - player.x) < 0.65 && player.y < wave.y + 0.85 && player.y + 1.35 > wave.y) {
        event.damage = true
      }
    }
    return event
  }
}
