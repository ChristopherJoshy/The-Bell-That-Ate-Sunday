import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Enemy } from './encounter'

const { sin, cos, PI, hypot } = Math
const { smoothstep, lerp, clamp } = T.MathUtils
const iron = 0x292430, black = 0x100e19, bronze = 0x99502b, brass = 0xe79843
const patina = 0x355055, edge = 0xffd67b, garnet = 0x72131c
const point = (x: number, y: number, z: number) => new T.Vector3(x, y, z)

// Two joined skins with a heavy stitched hem. The shoulder end stays pinned
// while the trailing edge tears into separate, wind-delayed folds.
function mantle(parent: T.Group) {
  const cloth = new T.BufferGeometry()
  const n = 28, w = 32, row = w + 1, size = (n + 1) * row
  const position = new T.BufferAttribute(new Float32Array(size * 6), 3).setUsage(T.DynamicDrawUsage)
  const colors: number[] = [], indices: number[] = []
  const join = (a: number, b: number) => indices.push(a, b, b + size, b + size, a + size, a)
  for (let side = 0; side < 2; side++) {
    for (let i = 0; i <= n; i++) for (let j = 0; j <= w; j++) {
      const k = size * side + i * row + j
      const stitch = j === 2 || j === w - 2
      const thread = new T.Color(stitch ? 0xff9552 : side ? 0x720f25 : 0xdf2025)
      thread.multiplyScalar(.72 + .28 * cos(j * .83 + i * .08))
      colors.push(...thread.toArray())
      if (i < n && j < w) {
        const a = k + row, b = k + 1, c = a + 1
        if (side) indices.push(k, a, b, b, a, c)
        else indices.push(k, b, a, b, c, a)
      }
      if (side) continue
      if (j < w && i === 0) join(k + 1, k)
      if (j < w && i === n) join(k, k + 1)
      if (i < n && j === 0) join(k, k + row)
      if (i < n && j === w) join(k + row, k)
    }
  }
  cloth.setIndex(indices)
  cloth.setAttribute('position', position)
  cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .9 })
  const cape = new T.Mesh(cloth, material)
  cape.castShadow = cape.receiveShadow = true
  cape.frustumCulled = false
  parent.add(cape)
  return (t: number, x: number, y: number, roll: number, tired: number, wind: number) => {
    for (let i = 0; i <= n; i++) {
      const u = i / n
      for (let j = 0; j <= w; j++) {
        const v = j / w, index = i * row + j
        const fray = u ** 6 * (.28 * Math.abs(sin(v * 14)) - (j % 7 === 3 ? .25 : 0))
        const trail = u * (2.12 - .85 * v - .34 * tired + .42 * roll) + fray
        const billow = sin(6 * u - t * 3.6 + 4 * v) * (.12 + .14 * wind) * u
        const fold = cos(27 * v + 2.2 * u + billow * 2)
        const px = x + trail + .15 * sin(v * 7 + t * 2) * u
        const drop = (u * (.79 + 1.08 * v) + .74 * v) * (1 - .19 * tired)
        const py = Math.max(.02, y - lerp(drop, .64 * v + .3 * u, roll) + billow + .046 * fold)
        const pz = -.38 + .18 * sin(v * 4) + .14 * fold - .14 * u
        position.setXYZ(index, px, py, pz)
        position.setXYZ(index + size, px, py, pz - .052)
      }
    }
    position.needsUpdate = true
    cloth.computeVertexNormals()
  }
}

export function warden() {
  const root = new T.Group()
  root.name = 'Bell Warden'
  const metal = new T.MeshStandardMaterial({ vertexColors: true, roughness: .36, metalness: .36 })
  const parts = new Map<T.Group, T.BufferGeometry[]>()
  function joint(name: string, parent = root) {
    const group = new T.Group()
    group.name = name
    parent.add(group)
    return group
  }
  // Each articulated piece gets one draw call, including its studs and inlay.
  function add(parent: T.Group, g: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tint = new T.Color(color)
    const vertices = g.getAttribute('position')
    if (!g.index) g.setIndex(Array.from({ length: vertices.count }, (_, i) => i))
    const colors = new Float32Array(vertices.count * 3)
    for (let i = 0; i < vertices.count; i++) tint.toArray(colors, i * 3)
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
    g.translate(x, y, z)
    if (!parts.has(parent)) parts.set(parent, [])
    parts.get(parent)!.push(g)
  }
  function orb(p: T.Group, c: number, x: number, y: number, z: number, a: number, b = a, d = a) {
    add(p, new T.SphereGeometry(1, 14, 10).scale(a, b, d), c, x, y, z)
  }
  function drum(p: T.Group, c: number, x: number, y: number, z: number, radius: number, length: number) {
    add(p, new T.CylinderGeometry(radius, radius, length, 32).rotateX(PI / 2), c, x, y, z)
  }
  function ring(p: T.Group, c: number, x: number, y: number, z: number, r: number, tube: number) {
    add(p, new T.TorusGeometry(r, tube, 6, 36), c, x, y, z)
  }
  function cast(p: T.Group, c: number, profile: number[][]) {
    add(p, new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), 32), c, 0, 0, 0)
  }
  function trim(p: T.Group, c: number, radius: number, y: number, thickness: number) {
    add(p, new T.TorusGeometry(radius, thickness, 6, 32).rotateX(PI / 2), c, 0, y, 0)
  }
  function bead(p: T.Group, c: number, r: number, z: number, count: number, size: number) {
    for (let i = 0; i < count; i++) {
      const a = 2 * PI * i / count
      add(p, new T.OctahedronGeometry(size), c, r * sin(a), r * cos(a), z)
    }
  }
  function pipe(p: T.Group, c: number, radius: number, ...path: T.Vector3[]) {
    add(p, new T.TubeGeometry(new T.CatmullRomCurve3(path), 12, radius, 6), c, 0, 0, 0)
  }
  function lamp(p: T.Group, x: number, y: number, z: number, r: number) {
    const obj = new T.Mesh(new T.SphereGeometry(r, 14, 10),
      new T.MeshStandardMaterial({ color: 0x35140b, emissive: 0xffbb36 }))
    obj.position.set(x, y, z)
    p.add(obj)
    return obj
  }
  function axle(p: T.Group, r: number) {
    drum(p, bronze, 0, 0, 0, r, .25)
    ring(p, brass, 0, 0, .12, r * .88, .025)
    drum(p, iron, 0, 0, .14, r * .57, .05)
    orb(p, edge, 0, 0, .17, r * .27)
  }

  const cape = mantle(root)
  const torso = joint('Escapement')
  orb(torso, iron, 0, .64, -.05, .55, .68, .39)
  drum(torso, patina, -.17, .72, .23, .49, .17)
  ring(torso, bronze, -.17, .72, .33, .47, .06)
  ring(torso, edge, -.17, .72, .39, .413, .019)
  const spring = joint('Mainspring', torso)
  spring.position.set(-.17, .72, .36)
  ring(spring, brass, 0, 0, 0, .305, .045)
  for (let i = 0; i < 12; i++) {
    const a = i * PI / 6
    add(spring, new T.BoxGeometry(.074, .11, .052).rotateZ(-a), brass, sin(a) * .33, cos(a) * .33, 0)
  }
  const core = lamp(spring, 0, 0, .046, .24)
  for (let j = 0; j < 3; j++) {
    orb(torso, j === 1 ? bronze : iron, 0, j * .13, 0, .43, .172, .28)
  }
  // A folded cowl sweeps behind the left cheek and over the near shoulder.
  pipe(torso, garnet, .18, point(-.78, .98, .08), point(-.36, 1.33, .18),
    point(.18, 1.33, .22), point(.61, 1.05, .1), point(.78, .72, -.29))
  pipe(torso, 0xcb2325, .134, point(-.61, 1.25, .1), point(-.08, 1.52, .14),
    point(.56, 1.32, .19), point(.86, 1.01, -.03), point(.98, .71, -.42))
  const head = joint('Cathedral bell')
  cast(head, bronze, [[.61, 0], [.6, .068], [.48, .19], [.35, .48], [.34, .68], [.29, .77], [.12, .84], [0, .84]])
  cast(head, patina, [[.46, .25], [.39, .41], [.36, .53], [.36, .69]])
  for (const [r, h, w] of [[.59, .026, .048], [.49, .192, .033], [.459, .24, .012],
    [.36, .67, .026], [.347, .727, .024], [.146, .84, .041]]) trim(head, brass, r, h, w)
  trim(head, edge, .6, .05, .017)
  ring(head, brass, 0, .985, 0, .165, .059)
  ring(head, edge, 0, .985, .04, .17, .013)
  for (let i = -2; i <= 2; i++) {
    const a = i * PI * .38
    const leaf = (offset: number, y: number, r: number) =>
      point(r * sin(a + offset), y, r * cos(a + offset))
    pipe(head, edge, .021, leaf(0, .27, .466), leaf(0, .445, .384), leaf(0, .6, .381))
    for (const side of [-1, 1]) {
      pipe(head, brass, .023, leaf(0, .33, .431), leaf(side * .19, .46, .384),
        leaf(side * .32, .42, .401), leaf(side * .26, .368, .414))
    }
  }
  orb(head, 0x080611, 0, -.028, 0, .544, .262, .54)
  trim(head, bronze, .43, -.18, .024)
  const eyes = [-1, 1].map(side => {
    const eye = lamp(head, side * .181, -.103, .478, .082)
    eye.rotation.z = side * .19
    return eye
  })

  // Components point down the local -Y axis. Nested pistons travel with the
  // limbs while the boots stay anchored at the origin of the gameplay plane.
  function piston(name: string, radius: number) {
    const p = joint(name)
    for (const [top, bottom, r, c] of [
      [0, 1, .63, bronze], [.09, .46, .94, patina], [.1, .17, 1.1, brass],
      [.41, .48, 1.05, edge], [.47, .87, .69, brass], [.76, .9, .95, iron], [.83, .93, 1.08, brass],
    ]) {
      add(p, new T.CylinderGeometry(radius * r, radius * r, bottom - top, 10), c, 0, -(top + bottom) / 2, 0)
    }
    return p
  }
  function connect(link: T.Group, x: number, y: number, z: number, toX: number, toY: number) {
    link.position.set(x, y, z)
    link.rotation.z = Math.atan2(toX - x, y - toY)
    link.scale.y = hypot(toX - x, toY - y)
  }
  const neck = piston('Collar', .2)
  const legs = [-1, 1].map(side => {
    const upper = piston('Thigh', .147), shin = piston('Greave', .126)
    const knee = joint('Knee'), boot = joint('Boot')
    axle(knee, .202)
    axle(boot, .158)
    orb(boot, iron, -.119, -.127, 0, .401, .103, .184)
    orb(boot, bronze, -.175, -.077, 0, .317, .127, .189)
    add(boot, new T.ConeGeometry(.124, .456, 8).rotateZ(PI / 2 + .23), brass, -.405, -.092, 0)
    return (hipX: number, hipY: number, roll: number) => {
      const z = side * .203 - .13
      const x = hipX + side * .213, y = hipY
      const ax = lerp(side * .661 + .13, side * .458 + .22, roll), ay = .23 + .144 * roll
      const dx = ax - x, dy = ay - y
      const length = lerp(.859, .48, roll), span = hypot(dx, dy)
      // Two equal links, knee always bending toward the front of the giant.
      const flex = Math.sqrt(Math.max(0, length ** 2 / span ** 2 - .25))
      // When the Warden kneels, the pistons retract after the knee hits the floor.
      const kx = x + dx * .5 + dy * flex, ky = Math.max(.203, y + dy * .5 - dx * flex)
      connect(upper, x, y, z, kx, ky)
      connect(shin, kx, ky, z, ax, ay)
      knee.position.set(kx, ky, z)
      boot.position.set(ax, ay, z)
      boot.rotation.z = .279 * roll
    }
  })

  const arms = [-1, 1].map(side => {
    const upper = piston('Upper arm', .142), lower = piston('Forearm', .115)
    const shoulder = joint('Pauldron'), elbow = joint('Elbow')
    orb(shoulder, patina, 0, 0, 0, .323, .31, .329)
    cast(shoulder, bronze, [[.39, -.256], [.346, .081], [.273, .21], [.153, .278], [0, .3]])
    trim(shoulder, brass, .388, -.25, .04)
    trim(shoulder, edge, .366, -.177, .014)
    for (let i = -2; i <= 2; i++) orb(shoulder, brass, .36 * sin(i * .465), -.073, .36 * cos(i * .465), .043)
    axle(elbow, .16)
    return (sx: number, sy: number, ex: number, ey: number, wx: number, wy: number) => {
      const z = side === 1 ? .059 - .121 * folded : -.45
      connect(upper, sx, sy, z, ex, ey)
      connect(lower, ex, ey, z, wx, wy)
      shoulder.position.set(sx, sy, z)
      shoulder.rotation.z = upper.rotation.z
      elbow.position.set(ex, ey, z)
    }
  })
  const hand = joint('Claw')
  axle(hand, .17)
  orb(hand, bronze, 0, -.124, 0, .238, .137, .172)
  const fingers = [-1, 0, 1].map(i => {
    const tip = joint('Talon', hand)
    tip.position.set(i * .152, -.17, .034)
    const curl = i === 1 ? -1 : 1
    orb(tip, brass, 0, 0, 0, .089)
    pipe(tip, bronze, .066, point(0, 0, 0), point(-.066 * curl, -.19, 0), point(0, -.37, 0))
    orb(tip, brass, -.063 * curl, -.21, 0, .083)
    add(tip, new T.ConeGeometry(.079, .267, 7).rotateZ(PI + curl * .64), edge, .071 * curl, -.45, 0)
    return tip
  })

  const shield = joint('Shield')
  drum(shield, bronze, 0, 0, -.342, .158, .515)
  drum(shield, iron, 0, 0, -.05, .946, .174)
  drum(shield, bronze, 0, 0, .032, .934, .072)
  drum(shield, patina, 0, 0, .067, .758, .05)
  ring(shield, brass, 0, 0, .04, .941, .054)
  ring(shield, edge, 0, 0, .081, .903, .014)
  ring(shield, brass, 0, 0, .096, .763, .043)
  ring(shield, bronze, 0, 0, .106, .651, .027)
  bead(shield, edge, .835, .083, 24, .043)
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2
    const q = (x: number, y: number) => point(x * cos(a) - y * sin(a), y * cos(a) + x * sin(a), .125)
    for (const side of [-1, 1]) {
      pipe(shield, brass, .039, q(0, .209), q(side * .235, .38),
        q(side * .235, .55), q(side * .11, .636), q(0, .551))
    }
    add(shield, new T.OctahedronGeometry(.135).scale(.53, 1.95, .36).rotateZ(a + PI / 4),
      edge, -.476 * sin(a + PI / 4), .476 * cos(a + PI / 4), .115)
  }
  drum(shield, bronze, 0, 0, .148, .244, .088)
  ring(shield, edge, 0, 0, .198, .21, .034)
  orb(shield, garnet, 0, 0, .181, .176, .176, .106)
  const seal = lamp(shield, 0, 0, .263, .095)

  for (const [parent, buffers] of parts) {
    parent.add(new T.Mesh(mergeGeometries(buffers), metal))
    for (const buffer of buffers) buffer.dispose()
  }
  parts.clear()
  root.traverse(obj => {
    if (obj instanceof T.Mesh) obj.castShadow = obj.receiveShadow = true
  })

  let angle = 0, lastX = 0, lastT = 0, folded = 0, fatigue = 0, lastWind = 0, lastSlam = 0
  let health = 0, hitAt = -1, settled = false
  function update(t: number, e: Enemy, motion: boolean) {
    if (settled) return
    if (e.hp < health) hitAt = t
    health = e.hp
    // The final hit unwinds the escapement. The boots stay planted while
    // the legs buckle, the head bows and the light in the mechanism goes out.
    const age = t - hitAt
    const recoil = motion ? 1 - smoothstep(age, 0, .23) : 0
    const kneel = e.hp ? 0 : motion ? smoothstep(age, .14, .86) : 1
    const power = e.hp ? 1 : 1 - smoothstep(age, .18, .78)
    settled = !e.hp && age >= .86
    const dt = clamp(t - lastT, 0, .15)
    const phase = e.phase, p = e.progress
    const warn = e.state === 'warn', strike = e.state === 'strike', charge = e.intent === 'charge'
    const wind = charge && warn ? smoothstep(p, .08, .98) : 0
    const rolling = charge && strike
    // Only the shield rolls. Feet and head retract behind its moving rim.
    if (rolling) angle += (e.x - lastX) * e.facing
    else if (charge && warn) angle -= (wind - lastWind) * 1.4
    lastWind = wind
    if (charge && (warn || strike)) folded = rolling ? 1 : wind
    else folded *= Math.exp(-dt * 20)
    fatigue = lerp(fatigue, e.exposed || !e.hp ? 1 : 0, 1 - Math.exp(-dt * 17))
    lastX = e.x
    lastT = t
    // Each wave lasts 18 ticks after its impact. The next blow arrives
    // 66 ticks later, so lift the claw and slam on each new pulse.
    let lift = 0, slam = 0
    if (!charge && warn) {
      slam = smoothstep(p, .81, 1)
      lift = smoothstep(p, 0, .67) * (1 - slam)
    } else if (!charge && strike) {
      const age = p * (18 + (phase - 1) * 66), beat = age % 66
      if (age < 66 * (phase - 1)) lift = smoothstep(beat, 10, 48) * (1 - smoothstep(beat, 55, 66))
      slam = 1 - lift
    } else if (e.exposed) slam = lastSlam * Math.exp(-dt * 21)
    lastSlam = slam
    const time = motion ? t : 0
    const breath = sin(time * 3.7) * .053 * (1 - folded) * power
    const hipX = .13 + folded * .12 + lift * .13 - slam * .095 + .15 * recoil
    const hipY = 1.622 + breath - .83 * folded - .31 * fatigue - .27 * slam + .074 * lift - .65 * kneel
    root.scale.x = -e.facing
    for (const pose of legs) pose(hipX, hipY, folded)
    torso.position.set(hipX, hipY, -.112)
    torso.rotation.z = .166 + .21 * fatigue + .18 * slam - .19 * lift - .33 * recoil + .24 * kneel
    torso.scale.y = 1 - .45 * folded
    spring.rotation.z = time * .25 - p * (warn ? 1.86 : .27) + recoil * .67 - kneel * 2 * PI
    const sy = hipY + 1.033 - .554 * folded
    const sx = hipX - .124 - .192 * fatigue + .14 * lift
    cape(time, sx + .065, sy + .419 - .252 * folded, folded, fatigue, rolling ? 1 : lift)
    const hx = sx - .86 - .267 * folded
    const hy = sy + .216 - .568 * folded - .24 * fatigue - .14 * slam + .087 * lift - .55 * kneel
    head.position.set(hx, hy, -.027)
    head.rotation.set(-.31 - .08 * lift, -.34, .15 + .38 * fatigue + .39 * folded - .19 * lift + breath - .41 * recoil + .56 * kneel, 'ZYX')
    connect(neck, sx, sy, -.153, hx, hy + .28)
    const glow = !e.hp ? 0xffde87 : e.exposed ? 0x63ffff : warn || strike ? (charge ? 0xff4511 : 0xffbd22) : 0xffad23
    for (const eye of eyes) {
      eye.scale.set(.92, 1.31 - .9 * fatigue, .8)
      eye.material.emissive.setHex(glow).multiplyScalar(2.26 * power)
    }
    core.material.emissive.setHex(glow).multiplyScalar(power * (!e.hp || e.exposed ? 2.62 : warn ? 1 : .22))
    core.scale.setScalar(.494 + .46 * fatigue + .27 * recoil)
    seal.material.emissive.setHex(glow).multiplyScalar(power * (warn ? 1 + p : e.exposed ? .045 : .53))

    const wx = -.142 * folded + .598 * (1 - folded) + .53 * fatigue - .35 * slam + .22 * kneel
    const wy = Math.max(1, lerp(1.704 + breath + lift * .456 - .69 * slam - .607 * fatigue, 1, folded))
    shield.position.set(wx, wy, .515)
    shield.rotation.set(0, -.302 * (1 - folded) + .082 * fatigue, angle - .22 * kneel, 'YXZ')
    arms[1](sx + .384, sy, wx + .479, wy + .459, wx, wy)
    const handX = lerp(-1.734 - .408 * lift + .34 * slam, -.812, folded)
    const handY = lerp(.957 + breath + lift * 2.088 - .135 * slam - .074 * fatigue - .095 * kneel, .837, folded)
    arms[0](sx - .392, sy - .133, handX + .329, handY + .784 - lift * 1.063, handX, handY)
    hand.position.set(handX, handY, -.45)
    hand.rotation.z = -.23 - lift * 2.38 + .36 * folded + .218 * slam + breath
    fingers.forEach((finger, i) => { finger.rotation.z = (i - 1) * (.27 + lift * .47 + breath) })
  }
  function dispose() {
    root.removeFromParent()
    root.traverse(o => {
      if (o instanceof T.Mesh) {
        o.geometry.dispose()
        if (o.material !== metal) o.material.dispose()
      }
    })
    metal.dispose()
  }
  return { root, update, dispose }
}
