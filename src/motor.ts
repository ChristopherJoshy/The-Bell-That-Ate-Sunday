import RAPIER from '@dimforge/rapier2d-compat'

export type Platform = { x: number; y: number; w: number; h: number; oneWay?: boolean }
type Input = { axis: number; jump: boolean; held: boolean; dash: boolean; down: boolean }

const dt = 1 / 60
const halfWidth = 0.35
const halfHeight = 0.78 // includes the animated bell and its loop
const footReach = 0.11
const climbTicks = 27
const skin = 0.01
const dashTicks = 9
let ready: Promise<void> | undefined

function smooth(x: number) {
  const t = Math.max(0, Math.min(x, 1))
  return t * t * (3 - 2 * t)
}

// Positive y is up. The player origin is between the feet, platform origins are top left.
export async function createMotor(platforms: Platform[], x: number, y: number) {
  await (ready ??= RAPIER.init())
  const world = new RAPIER.World({ x: 0, y: 0 })
  const surfaces = new Map<number, Platform>()
  for (const p of platforms) {
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(p.w / 2, p.h / 2).setTranslation(p.x + p.w / 2, p.y - p.h / 2)
    )
    surfaces.set(collider.handle, p)
  }
  const player = new RAPIER.Cuboid(halfWidth - skin, halfHeight - skin)
  // Only the static scenery participates in queries. Build its spatial index once.
  world.step()

  let grace = 0
  let buffer = 0
  let stun = 0
  let boost = 0
  let canDash = true
  let jumping = false
  let release = 0
  let grip: { x: number; y: number; fromY: number; dir: number; age: number } | undefined

  // Sweep each axis independently, extending just that axis by the inset.
  // This keeps horizontal motion free of snagging at platform seams.
  function sweep(dx: number, dy: number): Platform | undefined {
    const contact = world.castShape(
      { x: motor.x, y: motor.y + halfHeight }, 0,
      { x: dx + Math.sign(dx) * skin, y: dy + Math.sign(dy) * skin }, player, 0, 1, false,
    )
    return contact ? surfaces.get(contact.collider.handle) : undefined
  }

  // Check the entire two-part path before committing. Lift outside the
  // facade, then move horizontally onto the roof once both boots clear it.
  function grab(p: Platform, dir: number) {
    const rise = p.y - motor.y
    if (rise < -skin || rise > 1 || p.w < 1) return false
    const lip = dir > 0 ? p.x : p.x + p.w
    const x = lip - dir * halfWidth
    const toX = lip + dir * .48
    const blocked = platforms.some(other => {
      if (other === p || other.y - other.h >= p.y + 2 * halfHeight) return false
      const above = other.y > p.y
      const margin = above ? halfWidth : halfWidth - skin
      const left = above ? Math.min(x, toX) : x
      const right = above ? Math.max(x, toX) : x
      return other.y > Math.min(motor.y, p.y - .75) &&
        other.x < right + margin && other.x + other.w > left - margin
    })
    if (blocked) return false
    grip = { x, y: p.y, fromY: motor.y, dir, age: 1 }
    motor.x = x
    motor.facing = dir
    motor.climb = 1 / climbTicks
    motor.vx = motor.vy = motor.dash = grace = buffer = boost = 0
    motor.grounded = jumping = false
    return true
  }

  const motor = {
    x, y, vx: 0, vy: 0, grounded: false, facing: 1, dash: 0, climb: 0,
    teleport(x: number, y: number) {
      this.x = x
      this.y = y
      this.vx = this.vy = this.dash = 0
      grip = undefined
      this.climb = release = grace = buffer = stun = boost = 0
      jumping = false
      canDash = true
      const support = sweep(0, -skin)
      this.grounded = !!support
      if (support) this.y = support.y
    },
    hit(vx: number, vy: number) {
      this.vx = vx
      this.vy = vy
      this.grounded = jumping = false
      grip = undefined
      this.climb = this.dash = boost = grace = buffer = 0
      release = 15
      stun = 8
    },
    step(input: Input) {
      if (release) release--
      if (grip) {
        const { x, y, fromY, dir } = grip
        const t = ++grip.age / climbTicks
        this.climb = t
        const catchY = fromY + (y - .75 - fromY) * smooth(t / .2)
        this.y = catchY + (y - catchY) * smooth((t - .26) / .4)
        this.x = x + dir * (halfWidth + .48) * smooth((t - .66) / .34)
        if (input.down || t >= 1) {
          this.grounded = t >= 1
          this.climb = 0
          if (input.down) release = 18
          grip = undefined
        }
        return
      }
      if (this.grounded) {
        grace = 6
        canDash = true
      }
      if (input.jump && !stun) {
        buffer = 7
      }
      if (!stun && !boost) {
        if (input.axis) this.facing = Math.sign(input.axis)
        // Twelve ticks to reach a run. A release or reversal brakes quickly
        // so the extra weight doesn't cost precision at a ledge.
        const accel = !this.grounded ? 1.25 : !input.axis || this.vx * input.axis < 0 ? 2 : .5
        this.vx += Math.max(-accel, Math.min(accel, input.axis * 6 - this.vx))
        if (buffer && grace) {
          this.vy = 14.5
          jumping = true
          grace = buffer = 0
        } else if (input.dash && canDash) {
          boost = dashTicks
          canDash = jumping = false
          this.vy = 0
        }
      }
      if (boost) {
        this.vx = this.facing * 3.5 / (dt * dashTicks)
      } else {
        if (jumping && !input.held) {
          this.vy = Math.min(this.vy, 6)
          jumping = false
        }
        this.vy = Math.max(-22, this.vy - 31.5 * dt)
      }

      const dy = this.vy * dt
      const dx = this.vx * dt
      const reaching = !this.grounded && !release && !stun && !input.down && !boost && dy < 0
      const wall = dx && sweep(dx, 0)
      if (wall) {
        this.x = dx > 0 ? wall.x - halfWidth : wall.x + wall.w + halfWidth
        if (reaching && input.axis * dx > 0 && grab(wall, Math.sign(dx))) return
        boost = 0
        this.vx = 0
      } else {
        this.x += dx
      }
      let vertical = sweep(0, dy || -0.0001)
      // A helmet-width box brushing the corner doesn't put either boot
      // on top. Look for a neighbouring floor before sliding off the lip.
      if (vertical && dy <= 0) {
        const edge = this.x < vertical.x ? vertical.x : vertical.x + vertical.w
        const inward = this.x < vertical.x ? 1 : -1
        if ((edge - this.x) * inward > footReach &&
            !platforms.some(s => s.y === vertical!.y && s.x <= this.x && this.x <= s.x + s.w)) {
          if (reaching && input.axis * inward > 0 && grab(vertical, inward)) return
          const outside = edge - inward * halfWidth
          if (!sweep(outside - this.x, 0)) {
            this.x = outside
            vertical = sweep(0, dy || -0.0001)
          }
        }
      }
      this.grounded = !!vertical && dy <= 0
      if (vertical) {
        this.y = dy <= 0 ? vertical.y : vertical.y - vertical.h - halfHeight * 2
        this.vy = 0
        jumping = false
      } else {
        this.y += dy
      }
      if (boost && --boost === 0) this.vx = input.axis * 6
      this.dash = boost * dt
      if (stun) stun--
      if (grace) grace--
      if (buffer) buffer--
    },
    dispose() { world.free() },
  }
  motor.teleport(x, y)
  return motor
}
