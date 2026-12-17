import * as THREE from 'three'
import type { Game } from './game'

const { sin, cos, PI } = Math
const wrap = (v: number, span: number) => v - span * Math.floor(v / span) - span / 2
const layers = [-9, -2.5, 1.6]
const hex = Array.from({ length: 7 }, (_, i) => [cos(i * PI / 3), sin(i * PI / 3)])
const ovalRing = Array.from({ length: 11 }, (_, i) => [cos(i * PI / 5), sin(i * PI / 5)])
// Clear stretches of coping between chimneys, letters, doorways and pressure plates.
// Heights are taken from the actual roofs so the birds always have a foothold.
const roosts: Record<number, number[]> = {
  0: [5.6, 9.6, 14.55, 25.75, 33],
  1: [5.4, 10.4, 16.55, 22.55, 40.7],
  2: [13.5, 21.52, 32.75, 36, 46.4],
  7: [5.7, 10.72, 18.55],
  8: [4.35, 10.4, 17.56, 22.53, 28.7, 36.22],
}
const root = new THREE.Color(0x191925)
const mantle = new THREE.Color(0x234566)
const sheen = new THREE.Color(0x689bb4)
const throat = new THREE.Color(0xe47236)
const speck = new THREE.Color(0xffffff)
const sea = new THREE.Color(0x3bc7c8)
const mint = new THREE.Color(0xb5ffe4)

export function atmosphere(scene: THREE.Scene, game: Game) {
  const kind = game.room.scene
  const deep = kind === 'below' || kind === 'springs'
  const garden = kind === 'garden'
  const glow = new THREE.Color(deep ? 0x97fff8 : 0xffdf87)
  const ivory = new THREE.Color(0xfff9d9)
  const ink = new THREE.Color(0x233450)
  const leaf = new THREE.Color(garden ? 0xee608c : 0xd35926)

  // One translucent batch, painted back to front. Opaque props still occlude
  // individual particles because every vertex carries its own world depth.
  const geometry = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(6144 * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const color = new THREE.BufferAttribute(new Float32Array(6144 * 4), 4).setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', position)
  geometry.setAttribute('color', color)
  geometry.setDrawRange(0, 0)
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, depthTest: true,
    side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
  })
  const air = new THREE.Mesh(geometry, material)
  air.name = 'Atmosphere'
  air.frustumCulled = false
  air.renderOrder = 4
  scene.add(air)

  let count = 0
  function point(x: number, y: number, z: number, c: THREE.Color, alpha: number) {
    position.setXYZ(count, x, y, z)
    color.setXYZW(count++, c.r, c.g, c.b, alpha)
  }

  function haze(x: number, y: number, z: number, radius: number, c: THREE.Color, alpha: number) {
    for (let i = 0; i < 6; i++) {
      point(x, y, z, c, alpha)
      point(x + hex[i][0]*radius, y + hex[i][1]*radius, z, c, 0)
      point(x + hex[i+1][0]*radius, y + hex[i+1][1]*radius, z, c, 0)
    }
  }

  function sunlight(t: number, cx: number, cy: number) {
    const side = deep ? -1 : 1
    const sun = deep ? glow : ivory
    for (const offset of [-2.1, -.45, 0, 1.5]) {
      const x = cx + side * (6.7 + offset + .38 * sin(.17*t + offset))
      const width = offset === 0 ? 1.25 : .38
      const power = (.075 + .06 * sin(.28*t + offset)) * (deep ? .75 : 1)
      for (const edge of [-1, 1]) {
        point(x, cy + 7, -13, sun, power)
        point(x + edge*width, cy + 7, -13, sun, 0)
        point(x - side*7 + edge*width*2.5, cy - 4, -13, sun, 0)
        point(x, cy + 7, -13, sun, power)
        point(x - side*7 + edge*width*2.5, cy - 4, -13, sun, 0)
        point(x - side*7, cy - 4, -13, sun, 0)
      }
    }
  }

  // A single group crosses the skyline, alternating short wingbeats with glides.
  function flock(t: number, cx: number, cy: number) {
    const lead = cx + wrap(13 + t*(deep ? .95 : 1.48) - cx*.16, 36)
    for (let i = 0; i < 6; i++) {
      const phase = .83*t - i*.41
      const x = lead - i*.79 + sin(phase)*.31
      const y = cy*.86 + (deep ? 2 : 3.75) + sin(phase)*.49 + .74*cos(i*1.8)
      const r = (deep ? .27 : .21) + .05*cos(i*4)
      const z = -15
      if (deep) {
        const tail = .28*r*sin(6*t + i)
        haze(x, y, z, 1.8*r, glow, .37)
        for (const side of [-1, 1]) {
          point(x+r, y, z, ivory, .94)
          point(x+.12*r, y+side*.30*r, z, glow, .8)
          point(x-r, y+tail, z, glow, .68)
          point(x-.7*r, y+tail, z, ivory, .74)
          point(x-1.6*r, y+tail+side*.44*r, z, glow, .63)
          point(x-1.23*r, y+tail, z, glow, .14)
        }
      } else {
        const beat = .32 + .52 * sin(12*t+i) * Math.max(0, sin(2*phase))
        for (const side of [-1, 1]) {
          const elbow = x + side*.48*r
          point(x, y, z, ink, .91)
          point(elbow, y+r*(beat+.2), z, ink, .91)
          point(elbow, y+r*beat, z, ink, .77)
          point(elbow, y+r*(beat+.2), z, ink, .91)
          point(x+side*r, y+r*(1.25*beat-.05), z, ink, .55)
          point(elbow, y+r*beat, z, ink, .77)
        }
      }
    }
  }

  // The forked white feathers are the field mark in Nell's aqueduct note.
  // A local coordinate frame keeps the wing joints attached during dives.
  function swallow(x:number, y:number, scale:number, dir:number, t:number, flight:number, pitch:number) {
    const z = -.52
    const c = cos(pitch), s = sin(pitch)
    const nod = .085 * Math.max(0, sin(3.4*t))**18 * (1-flight)
    const flick = .016 * sin(t*5.2) - flight*.042
    const beat = sin(t*24) * (.2 + .8*Math.max(0,cos(t*5.7)))
    const body = y + .186*scale
    function v(u:number, h:number, color:THREE.Color, alpha=1) {
      point(x+scale*dir*(u*c-h*s), body+scale*(h*c+u*s), z, color, alpha)
    }
    function oval(u:number,h:number,rx:number,ry:number,center:THREE.Color,edge:THREE.Color,fade=1) {
      for(let i=0;i<10;i++){
        v(u,h,center)
        v(u+ovalRing[i][0]*rx,h+ovalRing[i][1]*ry,edge,fade)
        v(u+ovalRing[i+1][0]*rx,h+ovalRing[i+1][1]*ry,edge,fade)
      }
    }
    if(flight < .03) {
      oval(0,-.184,.28,.044,root,root,0)
      for(const leg of [-.048,.05]){
        v(leg,-.073,root);v(leg-.012,-.19,root);v(leg+.019,-.19,root)
      }
    }
    for(const side of [-1,1]){
      const tip = flick + side*(.064+.06*flight)
      v(-.08,.044,mantle);v(-.45,tip,root);v(-.12,-.05,root)
      v(-.27,tip*.53+side*.028,ivory);v(-.468,tip,speck);v(-.31,tip*.59-side*.019,speck)
    }
    const reach = .12 + .19*beat
    if(flight>.02){
      v(.09,.02,mantle);v(.12-.32*flight,reach*flight,root);v(-.13,.02,root)
    }
    oval(0,0,.2,.15,mantle,root)
    oval(.051,-.043,.136,.09,speck,ivory)
    oval(.14,.033-nod,.082,.081,throat,throat)
    oval(.12,.119-nod,.119,.116,mantle,root)
    v(.2,.145-nod,throat);v(.307,.113-nod,ivory);v(.2,.099-nod,root)
    if(sin(2.08*t)<.995) oval(.159,.142-nod,.019,.023,speck,ivory)
    // The long outer primaries fold back over the tail between flights.
    const elbow = .079 + .22*beat*flight
    const tip = .014 + flight*(.16+.33*beat)
    v(.068,.061,mantle);v(-.074,elbow,sheen);v(-.35,tip,mantle)
    v(.068,.061,mantle);v(-.35,tip,mantle);v(-.089,-.061,root)
    v(.05,.037,sheen);v(-.29,tip*.91,mantle);v(-.124,.008,mantle)
    v(.01,.009,sheen);v(-.213,tip*.66-.004,mantle);v(-.084,-.021,mantle)
  }

  const perches = (roosts[game.data.room] ?? []).flatMap(x=>{
    const roof = game.room.platforms.find(s=>s.x+.6<x && x<s.x+s.w-.6)
    return roof ? [{x,y:roof.y+.122}] : []
  })
  const families = perches.length<2 ? [] : (perches.length<4 ? [0] : [0,perches.length-2]).map(index=>({
    from:perches[index], to:perches[index], age:0, duration:0, lift:0,
    size:index===0?3:2,
  }))
  function swallows(t:number, dt:number, cx:number, impact:boolean) {
    const p = game.player
    for(const family of families) {
      family.age += dt
      const nest = family.to
      const near = Math.hypot(p.x-nest.x, p.y-nest.y)
      if(family.age >= family.duration && near < (impact ? 5.1 : 2.21)){
        let best = Infinity
        for(const seat of perches){
          if(seat===nest || families.some(f=>f.to===seat)) continue
          const distance = Math.hypot(seat.x-p.x,seat.y-p.y)
          if(distance<2.45) continue
          const toward = (seat.x-nest.x)*(p.x-nest.x)>0
          const cost = Math.abs(seat.x-nest.x)+(toward?7:0)
          if(cost < best){ best=cost; family.to=seat }
        }
        if(family.to!==nest){
          family.from=nest
          family.age=0
          const span = Math.abs(family.to.x-nest.x)
          family.duration=.66+span/8
          family.lift=1.48+Math.min(2.2,span*.095)+.42*Math.abs(family.to.y-nest.y)
        }
      }
      const {from,to} = family
      for(let i=0;i<family.size;i++){
        const chick = i===1
        // The bird furthest along the escape route takes off first.
        const lag = to.x>from.x ? family.size-i-1 : i
        const u = family.duration ? THREE.MathUtils.clamp((family.age-lag*.092)/(family.duration-.21),0,1) : 1
        const arc = Math.sin(PI*u)
        const flight = Math.min(1,arc*4.2)
        const x = from.x+(to.x-from.x)*u+(i-(family.size-1)*.5)*.645
        const y = from.y+(to.y-from.y)*u+arc*(family.lift+i*.26+.088*sin(11*t+i))
        const dir = u>0 && u<1 ? Math.sign(to.x-from.x) : i===0 ? 1 : -1
        if(Math.abs(x-cx)<11.6)
          swallow(x,y,chick?.76:1,dir,t+i*1.87+to.x,flight,flight*.33*cos(PI*u))
      }
    }
  }

  const crystals = deep ? game.room.platforms.flatMap((s,i)=>
    i%2===0 && s.w>3.9 && (!game.room.door || Math.abs(game.room.door[0]-s.x-.8)>2)
      ? [{x:s.x+(i?.84:.72),y:s.y+1.42}] : []
  ) : []
  const moths = crystals.length ? [0,1,2].map(i=>({
    x:crystals[0].x+.5*cos(i*2.4),y:crystals[0].y+.32*sin(i*2.4), home:crystals[0], follow:0, rest:0, phase:i*2.4,
  })) : []
  function lanternMoths(t:number,dt:number){
    const p=game.player
    for(const m of moths){
      m.rest-=dt
      const phase=m.phase
      const dist=Math.hypot(p.x-m.x,p.y+1-m.y)
      if(m.rest<=0 && dist<2.8){
        m.follow=2.3+phase*.16
        m.rest=m.follow+4.2
      }
      const follows=m.follow>0
      if(follows){
        m.follow-=dt
        if(m.follow<=0){
          for(const c of crystals) if(Math.abs(c.x-m.x)<Math.abs(m.home.x-m.x)) m.home=c
        }
      }
      const tx=follows?p.x-p.facing*(.63+.11*phase):m.home.x
      const ty=follows?p.y+1.43:m.home.y
      const angle=t*2.8+phase
      const x=m.x=THREE.MathUtils.damp(m.x,tx+.58*cos(angle),4+phase,dt)
      const y=m.y=THREE.MathUtils.damp(m.y,ty+.43*sin(angle*1.65)+.21*sin(angle*4),5.3,dt)
      const z=-.44
      const beat=.66+.34*sin(t*28+phase)
      haze(x,y,z,.42,sea,.39)
      haze(x,y,z,.18,mint,.57)
      for(const dir of [-1,1]){
        const edge=x+dir*beat*.16, tip=y+.116+.048*cos(t*22+phase)
        point(x,y,z,ivory,1);point(edge,tip,z,mint,1);point(edge,y+.025,z,sea,.95)
        point(x,y,z,ivory,1);point(edge,tip,z,mint,.97);point(x+dir*beat*.062,tip-.033,z,speck,.89)
        point(x,y,z,ivory,1);point(edge,y+.025,z,mint,.93);point(x+dir*.068,y-.12,z,sea,.58)
        point(x,y,z,ivory,1);point(x+dir*.068,y-.12,z,sea,.8);point(x+dir*.019,y-.076,z,mint,.68)
        point(x,y+.035,z,speck,1);point(x+dir*.05,y+.1,z,mint,.6);point(x,y,z,mint,.96)
      }
      haze(x,y,z,.079,ivory,.99)
    }
  }

  function dust(t: number, cx: number, cy: number) {
    for (let i = 0; i < 72; i++) {
      const layer = Math.floor(i/24)
      const parallax = .27 + .35*layer
      const speed = .14 + .08*sin(i*72.9)
      const x = cx + wrap(i*9.271 - cx*parallax + speed*t + .39*sin(t*.72+i), 24)
      const y = cy + wrap(i*5.893 - cy*parallax + speed*t*(deep ? 2 : .76) + .2*cos(t+i), 14)
      const z = layers[layer]
      const radius = .028 + layer*.012 + .013*cos(i)
      const light = .62 + .33*sin(i*8.7 + t*(.85 + speed))
      haze(x, y, z, radius*3.8, glow, light*.33)
      haze(x, y, z, radius, ivory, light)
    }
    if (deep || kind === 'boss') return
    for (let i = 0; i < (garden ? 16 : 5); i++) {
      const phase = 1.9*t + i*3
      const x = cx + wrap(i*8.59 - cx*.73 + t*.47 + .6*sin(phase), 24)
      const y = cy + wrap(i*6.33 - cy*.73 - t*(.65+.18*sin(i)) + .18*cos(phase), 14)
      const dx = .102*cos(phase*.65), dy = .095*sin(phase*.65)
      const fold = .5*cos(phase*1.4)
      for (const side of [-1, 1]) {
        point(x-dx, y-dy, 1.8, leaf, .72)
        point(x+dx, y+dy, 1.8, leaf, .85)
        point(x-side*dy*fold, y+side*dx*fold, 1.8, side > 0 ? ivory : leaf, .86)
      }
    }
  }

  const sparks = Array.from({ length: 48 }, () => ({ x: 0, y: 0, vx: 0, vy: 0, age: 1 }))
  let next = 0
  function burst(x: number, y: number, landing: boolean) {
    for (let i = 0; i < (landing ? 8 : 12); i++) {
      const angle = i*2.4
      const speed = 1 + 1.6 * Math.abs(cos(i*4))
      const p = sparks[next++ % sparks.length]
      p.age = 0
      p.x = x
      p.y = y
      p.vx = cos(angle)*speed
      p.vy = landing ? 1.5*Math.abs(sin(angle)) : 1.4+sin(angle)*speed
    }
  }

  let collected = game.data.collected.length, effect = game.effect, vy = game.player.vy
  function update(t: number, dt: number, cx: number, cy: number, reduce: boolean, flash: boolean) {
    const player = game.player
    count = 0
    if (!reduce) {
      if (kind !== 'boss' && kind !== 'market') flock(t, cx, cy)
      if (kind !== 'boss') sunlight(t, cx, cy)
      if (deep) lanternMoths(t,dt)
      else if (families.length) swallows(t,dt,cx, game.effect>effect || player.grounded && vy < -7)
      dust(t, cx, cy)
      while (collected < game.data.collected.length) {
        const id = game.data.collected[collected++]
        const coin = game.room.coins[Number(id.split(':')[1])]
        if (coin) burst(coin[0], coin[1], false)
      }
      if (player.grounded && vy < -4) burst(player.x, player.y+.07, true)
      else if (game.effect > effect) burst(player.x + (game.attack ? player.facing : 0), player.y+.8, false)
    }
    vy = player.vy
    effect = game.effect
    collected = game.data.collected.length
    for (const p of sparks) {
      if (reduce) p.age = 1
      if (p.age >= .46) continue
      const u = p.age
      const x = p.x + p.vx*u, y = p.y + p.vy*u - 3*u*u
      const fade = 1 - u/.46
      if (flash) haze(x, y, 2, .17, glow, .42*fade)
      haze(x, y, 2, .042 + .038*fade, ivory, fade)
      p.age += dt
    }
    geometry.setDrawRange(0, count)
    air.visible = count > 0
    for (const buffer of [position, color]) {
      buffer.clearUpdateRanges()
      buffer.addUpdateRange(0, count * buffer.itemSize)
      buffer.needsUpdate = true
    }
  }

  function dispose() {
    scene.remove(air)
    material.dispose()
    geometry.dispose()
  }
  return { update, dispose }
}
