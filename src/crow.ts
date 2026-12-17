import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Enemy } from './encounter'

const { cos, sin, PI } = Math
const { lerp, smoothstep } = T.MathUtils
const ink = 0x111122, steel = 0x30334c, slate = 0x454d68, dusk = 0x25263b
const brass = 0xe29938, gold = 0xffce69, bronze = 0x99532e

export function crow() {
  const root = new T.Group()
  root.name = 'Clockwork crow'
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: .41, metalness: .26 })
  const parts = new Map<T.Group, T.BufferGeometry[]>()
  function joint(parent: T.Group, name: string, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    g.name = name
    g.position.set(x, y, z)
    parent.add(g)
    return g
  }
  function add(parent: T.Group, shape: T.BufferGeometry, color: number) {
    const count = shape.getAttribute('position').count
    const tint = new T.Color(color)
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) tint.toArray(colors, 3 * i)
    shape.setAttribute('color', new T.BufferAttribute(colors, 3))
    shape.deleteAttribute('uv')
    if (!parts.has(parent)) parts.set(parent, [])
    parts.get(parent)!.push(shape)
  }
  function oval(p: T.Group, c: number, x: number, y: number, z: number,
                w: number, h = w, depth = w, tilt = 0) {
    const geo = new T.SphereGeometry(1, w < .1 ? 8 : 18, w < .1 ? 6 : 12)
    add(p, geo.scale(w, h, depth).rotateZ(tilt).translate(x, y, z), c)
  }
  // Taper an oval cross section along a bowed shaft. Used for the feather
  // vanes, hook of the beak, and the curved tips of each toe.
  function quill(p: T.Group, c: number, x: number, y: number, z: number,
                 dx: number, dy: number, width: number, depth: number, bow = 0) {
    const length = Math.hypot(dx, dy)
    const shape = new T.LatheGeometry([
      [0, 0], [.7, .079], [1, .298], [.88, .584], [.48, .864], [0, 1],
    ].map(([radius, u]) => new T.Vector2(width * radius, length * u)), 8)
    shape.rotateZ(-PI / 2).scale(1, 1, depth / width)
    const vertices = shape.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) {
      const u = vertices.getX(i) / length
      vertices.setY(i, vertices.getY(i) + bow * 4 * u * (1 - u))
    }
    shape.computeVertexNormals()
    add(p, shape.rotateZ(Math.atan2(dy, dx)).translate(x, y, z), c)
  }
  function gear(p: T.Group, x: number, y: number, radius: number) {
    const g = joint(p, 'Flywheel', x, y, .101)
    g.scale.setScalar(radius)
    oval(g, ink, 0, 0, -.06, 1.04, 1.04, .21)
    add(g, new T.TorusGeometry(.807, .137, 6, 24).translate(0, 0, .144), brass)
    for (let i = 0; i < 12; i++) {
      const a = i * PI / 6
      const tooth = new T.BoxGeometry(.153, .236, .202)
      add(g, tooth.rotateZ(a).translate(-.945 * sin(a), .945 * cos(a), .13), gold)
      if (i % 2 === 0) {
        add(g, new T.BoxGeometry(.093, .713, .08).rotateZ(a)
          .translate(-.434 * sin(a), .434 * cos(a), .143), brass)
      }
    }
    oval(g, gold, 0, 0, .204, .31)
    oval(g, bronze, 0, 0, .37, .163)
    return g
  }

  const body = joint(root, 'Breast')
  oval(body, ink, 0, 0, 0, .316, .162, .154, -.37)
  oval(body, dusk, -.142, .04, .015, .205, .144, .147, -.24)
  for (let i = 0; i < 5; i++) {
    quill(body, i % 2 ? steel : dusk, -.246 + i * .058, .043 - i * .036,
      .086, .152, -.121, .051, .039, -.018)
  }
  const tail = joint(body, 'Tail fan', .165, -.046)
  for (let i = 0; i < 5; i++) {
    quill(tail, [slate, ink, steel, ink, dusk][i], 0, 0, -.042 + i * .029,
      .463 + sin(PI * i / 4) * .145, -.126 - i * .065, .058, .026, .018)
  }
  quill(tail, brass, .008, .012, .027, .42, -.142, .007, .006)

  const head = joint(body, 'Head', -.312, .117)
  oval(head, ink, 0, 0, 0, .184, .15, .139, .08)
  for (let i = 0; i < 6; i++) {
    quill(head, [slate, steel, dusk][i % 3], -.09, .096 - i * .033, .051 + i * .009,
      .254 + .033 * sin(PI * i / 5), .129 - i * .042, .047, .033, .018)
  }
  const beak = joint(head, 'Lower bill', -.124, -.072)
  quill(beak, brass, 0, 0, 0, -.203, -.031, .033, .054, .012)
  quill(head, brass, -.095, -.027, 0, -.274, -.093, .049, .076, -.043)
  quill(head, gold, -.126, .014, .048, -.216, -.091, .011, .014, -.034)
  oval(head, ink, -.202, -.002, .062, .018, .012, .009)
  const lens = joint(head, 'Ruby lens', -.082, .022, .129)
  oval(lens, bronze, 0, 0, 0, .068, .066, .033)
  const eye = new T.Mesh(new T.SphereGeometry(.053, 12, 9),
    new T.MeshStandardMaterial({ color: 0x911320, emissive: 0xff1504 }))
  eye.position.z = .024
  lens.add(eye)
  const spark = new T.Mesh(new T.SphereGeometry(.025, 9, 7),
    new T.MeshStandardMaterial({ emissive: 0xfff4b8, emissiveIntensity: 1.84 }))
  spark.position.set(-.012, .007, .071)
  lens.add(spark)
  quill(head, slate, -.161, .05, .128, .217, .127, .025, .018, .008)

  // Stagger the two shoulders so both stroke silhouettes read from the side.
  const wings = [-1, 1].map(side => {
    const near = side === 1
    const arm = joint(body, 'Wing hinge', near ? -.046 : -.139, .084, side * .119)
    const hand = joint(arm, 'Pinion', .163, .301)
    const fan = joint(hand, 'Outer vanes')
    const pin = gear(arm, 0, 0, .086)
    const cog = gear(hand, 0, 0, .089)
    oval(arm, ink, .054, .166, 0, .132, .244, .062, -.384)
    quill(arm, steel, -.043, .097, .019, .281, .439, .061, .036, .04)
    quill(arm, dusk, -.034, .086, .039, .218, .339, .06, .024, .038)
    for (let i = 0; i < 5; i++) {
      quill(arm, i % 2 ? steel : dusk, .029 + .026 * i, .029 + .048 * i, .011,
        .173 + i * .044, -.073 - .015 * i, .061, .026, .025)
    }
    for (let i = 0; i < 8; i++) {
      const a = .57 - i * .174
      const length = [.622, .752, .805, .734, .65, .553, .475, .395][i]
      const dx = cos(a) * length, dy = sin(a) * length
      const z = -.049 + .009 * i
      quill(fan, [dusk, slate, steel, dusk][i % 4], -.008, -.017 * i,
        z, dx, dy, .078, .032, .037)
      quill(fan, i < 3 ? brass : slate, .057, .022 - .017 * i,
        z + .033, dx * .81, dy * .81, .006, .005, .016)
      quill(hand, i % 2 ? dusk : steel, -.072, -.052 - .026 * i,
        .046 + i * .004, dx * .521, dy * .54, .048, .024, .012)
    }
    add(arm, new T.CylinderGeometry(.029, .023, .341, 8)
      .rotateZ(-.496).translate(.081, .15, .077), brass)
    const pivot = joint(arm, 'Wing elbow', .062, .119, .081)
    oval(pivot, bronze, 0, 0, 0, .038)
    oval(pivot, gold, 0, 0, .029, .021)
    return { arm, hand, fan, pin, cog, side }
  })

  const feet = [-1, 1].map(side => {
    const ankle = joint(body, 'Hock', .043 + side * .054, -.084, side * .1)
    const shin = joint(ankle, 'Shin', .072, -.134)
    const toes = joint(shin, 'Talons', -.18, -.076)
    oval(ankle, bronze, 0, 0, 0, .071)
    oval(ankle, gold, 0, 0, .052, .032)
    add(ankle, new T.CylinderGeometry(.038, .025, .155, 8)
      .rotateZ(.492).translate(.036, -.067, 0), bronze)
    oval(shin, brass, 0, 0, 0, .045)
    oval(shin, ink, 0, 0, .033, .022)
    add(shin, new T.CylinderGeometry(.021, .019, .198, 8)
      .rotateZ(-1.171).translate(-.09, -.038, 0), brass)
    oval(toes, bronze, 0, 0, 0, .073, .031, .052)
    for (const i of [-1, 0, 1]) {
      const x = i * .052
      const dx = i > 0 ? .035 : -.041
      quill(toes, brass, x, .017, i * .026, dx, -.129, .023, .017, dx)
    }
    return { ankle, shin, toes, side }
  })
  for (const [g, items] of parts) {
    g.add(new T.Mesh(mergeGeometries(items), material))
    for (const shape of items) shape.dispose()
  }
  parts.clear()
  root.traverse(o => { if (o instanceof T.Mesh) o.castShadow = o.receiveShadow = true })

  let lastHp = 0, hitAt = -1
  function update(t: number, e: Enemy, motion: boolean) {
    if (lastHp > e.hp) hitAt = t
    lastHp = e.hp
    const p = e.progress
    const flinch = (motion ? 1 : .35) * (1 - smoothstep(t - hitAt, .04, .253))
    const collapse = e.hp ? 0 : smoothstep(t - hitAt, 0, .5)
    const toss = motion ? collapse : 0
    const strike = e.state === 'strike'
    const warn = e.state === 'warn' ? smoothstep(p, 0, .59) : strike ? 1 - smoothstep(p, 0, .23) : 0
    const rest = e.state === 'recover' ? 1 - smoothstep(p, .61, .81) : strike ? smoothstep(p, .77, 1) : 0
    const dive = strike ? 1 - warn - rest : 0
    const launch = e.state === 'recover' ? sin(PI * smoothstep(p, .59, 1)) : 0
    const flight = 1 - warn - dive - rest
    const phase = t * 15.6
    const turn = motion ? t : 0
    root.scale.x = -e.facing
    body.scale.setScalar(1 - .999 * smoothstep(collapse, .38, 1))
    body.position.set(.053 * warn + .205 * flinch - .035 * dive + .78 * toss,
      .415 + (motion ? .039 * sin(phase - .69) * flight : 0) + .051 * warn + .128 * flinch - .13 * rest
      + 2.4 * toss * (1 - toss) - .33 * toss, 0)
    body.rotation.z = .33 * dive - .11 * warn + .135 * rest - .135 * launch - .42 * flinch - 3.6 * toss
    head.rotation.z = .228 * warn + .167 * rest - .219 * flinch + .059 * cos(turn * 4.1)
    tail.rotation.z = .16 * dive + .15 * rest + .26 * warn + .17 * flinch + .108 * sin(turn * 7.8) * flight
    tail.scale.y = 1 + .31 * warn - .54 * dive
    beak.rotation.z = .064 + .77 * warn + .255 * dive + .086 * flinch
    lens.scale.y = 1 + .29 * warn - .48 * rest - .43 * flinch
    eye.material.emissive.setHex(flinch > .4 ? 0xffde76 : warn ? 0xff4814 : 0xff1205)
    eye.material.emissiveIntensity = .94 + 1.6 * warn + dive
    for (const { arm, hand, fan, pin, cog, side } of wings) {
      const down = .5 + sin(phase + side * .21) * (motion ? .5 : .18)
      const stroke = down * flight
      arm.rotation.set(side * (.096 + .397 * stroke), side < 0 ? .26 : -.16 * stroke,
        .042 + (side < 0 ? .327 : 0) - .886 * stroke - .503 * dive - .65 * rest + .156 * warn, 'ZXY')
      hand.rotation.x = side * .175 * stroke
      hand.rotation.z = .128 - .437 * stroke - .384 * dive - .205 * rest + .37 * flinch + toss * side
      fan.rotation.z = .133 * cos(phase - .56) * flight - .142 * rest
      fan.scale.y = lerp(1.06 + .21 * warn, .46, dive + rest)
      pin.rotation.z = -turn * 3.45 + .79 * stroke
      cog.rotation.z = -pin.rotation.z
    }
    for (const { ankle, shin, toes, side } of feet) {
      ankle.rotation.z = -.18 + side * .247 - .644 * dive + .293 * warn + .526 * rest
      shin.rotation.z = -.258 * warn + .451 * dive - .13 * rest + side * .064 * sin(turn * 7.8)
      toes.rotation.z = -.11 - side * .18 + .204 * dive + .15 * warn
    }
  }
  function dispose() {
    root.removeFromParent()
    root.traverse(o => { if (o instanceof T.Mesh) o.geometry.dispose() })
    material.dispose()
    eye.material.dispose()
    spark.material.dispose()
  }
  return { root, update, dispose }
}
