import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const {clamp,lerp,damp,smoothstep}=THREE.MathUtils
const {sin,cos,PI,abs}=Math
export const stepDistance=1.28
const strideLength=2*stepDistance, contact=.2, reachPerStep=contact*stepDistance
// Blender's front() aims the face three-fifths right and four-fifths out.
const frontYaw=Math.atan2(.6,.8), gaitYaw=frontYaw-PI/2
const lateral=new THREE.Vector3(-.8,0,.6)

// The bell turns with the hood. Follow the radius of its fluted bronze dome
// so the chasing catches light along the profile as well as from the front.
function chasing() {
  const curves: THREE.BufferGeometry[]=[]
  function line(width:number,points:[number,number][]) {
    const path=points.map(([a,h])=>{
      const r=.342-.257*(h-.95)-1.3*Math.max(h-1.061,0)**2
      return new THREE.Vector3(r*sin(a)-.055*(h-.79),h-.735,r*cos(a))
    })
    curves.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path),15,width,5))
  }
  for(const mid of [-.37,.94]){
    line(.008,[[mid,.971],[mid,1.048],[mid-.042,1.142],[mid+.036,1.214]])
    for(const d of [-1,1]){
      line(.006,[[mid,1.018],[mid+.125*d,1.054],[mid+.248*d,1.036],[mid+.211*d,1.006],[mid+.156*d,1.023]])
      line(.007,[[mid-.023,1.105],[mid+.062*d,1.154],[mid+.152*d,1.171],[mid+.164*d,1.15]])
    }
  }
  const geometry=mergeGeometries(curves)
  curves.forEach(g=>g.dispose())
  return geometry
}

// An amber rim and a tiny pale reflection give each eye the glow of a wick.
function candleEye(){
  const lens=new THREE.SphereGeometry(1,18,12)
  const n=lens.attributes.normal
  const colors=new THREE.BufferAttribute(new Float32Array(n.count*3),3)
  const tint=new THREE.Color()
  for(let i=0;i<n.count;i++){
    const light=smoothstep(n.getZ(i)-.075*n.getY(i),.1,.91)
    tint.setRGB(1,.37+.495*light,.046+.392*light)
    colors.setXYZ(i,tint.r,tint.g,tint.b)
  }
  lens.setAttribute('color',colors)
  lens.scale(.044,.06,.034)
  const reflection=new THREE.SphereGeometry(.012,8,6).translate(-.012,.023,.029)
  reflection.setAttribute('color',new THREE.BufferAttribute(new Float32Array(reflection.attributes.position.count*3).fill(1),3))
  const geometry=mergeGeometries([lens,reflection])
  lens.dispose()
  reflection.dispose()
  return geometry
}

// The Blender boot includes a short length of trouser above its cuff.
// Weight only those rings to the hip, keeping the leather sole completely rigid.
function fitLeg(boot: THREE.Mesh) {
  boot.geometry=boot.geometry.clone()
  const p=boot.geometry.getAttribute('position')
  if (p instanceof THREE.BufferAttribute) p.setUsage(THREE.DynamicDrawUsage)
  const rings:{i:number,x:number,y:number,z:number,weight:number}[]=[]
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i)
    const weight=smoothstep(y,-.139,.015)
    if(weight)rings.push({i,x,y,z:p.getZ(i),weight})
  }
  return (hipX:number,hipY:number,hipZ:number)=>{
    const dx=hipX-boot.position.x, dy=hipY-boot.position.y, dz=hipZ-boot.position.z
    const across=dx*cos(boot.rotation.y)-dz*sin(boot.rotation.y)
    const localZ=dx*sin(boot.rotation.y)+dz*cos(boot.rotation.y)
    const c=cos(boot.rotation.z), s=sin(boot.rotation.z)
    const localX=across*c+dy*s, localY=dy*c-across*s
    for(const {i,x,y,z,weight} of rings){
      p.setXYZ(i,x+weight*localX,y+weight*localY,z+weight*localZ)
    }
    p.needsUpdate=true
  }
}

// Keep the knot fixed. Each fold responds later and more strongly toward the tip.
function ribbon(mesh: THREE.Mesh, delay: number) {
  mesh.geometry = mesh.geometry.clone()
  const p = mesh.geometry.getAttribute('position')
  const rest = p.clone()
  if (p instanceof THREE.BufferAttribute) p.setUsage(THREE.DynamicDrawUsage)
  return (wind: number, run: number, fall: number) => {
    for (let i = 0; i < p.count; i++) {
      const d = Math.max(0, -rest.getX(i))
      const wave = Math.sin(wind - 7 * d + delay)
      const lift = (run - 1) * .30 + fall * .24 + (.075 + .05 * run) * wave
      p.setY(i, rest.getY(i) + lift * d)
    }
    p.needsUpdate = true
  }
}

export function createPip(model: THREE.Group) {
  const root = new THREE.Group()
  root.add(model)
  // Keep damage colour local to this actor. Lift the warm side of a form
  // and draw a dark contour along grazing edges in the orthographic camera.
  const paints=new Map<THREE.MeshStandardMaterial,THREE.MeshStandardMaterial>()
  model.traverse(node=>{
    if(!(node instanceof THREE.Mesh)||!(node.material instanceof THREE.MeshStandardMaterial)||!node.material.vertexColors)return
    const source=node.material
    if(!paints.has(source)){
      const paint=source.clone()
      paint.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
          float edge = smoothstep(.08, .37, abs(normal.z));
          float light = dot(totalDiffuse,vec3(.3,.6,.1)) / (.002+dot(diffuseColor.rgb,vec3(.3,.6,.1)));
          vec3 wash = diffuseColor.rgb*mix(vec3(.47,.38,.51),vec3(1.28,1.09,.88),smoothstep(.53,.76,light));
          outgoingLight = mix(outgoingLight, wash+totalSpecular+totalEmissiveRadiance, .34);
          outgoingLight = mix(vec3(.016,.007,.021),outgoingLight,.26+.74*edge);
          #include <opaque_fragment>
        `)
      }
      paints.set(source,paint)
    }
    node.material=paints.get(source)!
  })
  const part = (name: string) => {
    const obj = model.getObjectByName(name)
    if (!(obj instanceof THREE.Mesh)) throw new Error(`Missing Pip mesh ${name}`)
    return obj
  }
  const coat = part('Coat'), hood = part('Hood'), knot = part('Knot')
  const eyeShape=candleEye()
  const candle=new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const eyes=[part('Eyes'),new THREE.Mesh(eyeShape,candle)]
  eyes[0].geometry=eyeShape
  eyes[0].material=candle
  eyes[1].name='Far eye'
  hood.add(eyes[1])
  const scroll=chasing()
  const gilt=new THREE.MeshStandardMaterial({color:0xffbd48,metalness:.42,roughness:.28})
  const inlay=new THREE.Mesh(scroll,gilt)
  inlay.name='Bell engraving'
  part('Bell').add(inlay)
  const arms = [part('SleeveNear'), part('SleeveFar')]
  const shoulders = arms.map(arm => arm.position.x)
  const boots = [part('BootNear'), part('BootFar')]
  const fit=boots.map(fitLeg)
  const top=part('ScarfTop'), tip=part('ScarfTip')
  const upper = ribbon(top, 0), lower = ribbon(tip, .8)
  let lastTime = 0, lastX = 0, lastZ = 0, stride = 0, wind = 0, lastVY=0, landing=0
  let idleTime=0, scarfLift=0, dash=0, step=0, tug=0, weight=0
  let overhead=false

  function pose(time: number, speed: number, vy: number, grounded: boolean, attack: number, facing: number, climb = 0, hurt=0, motion=true, heading?:number) {
    if(overhead!==(heading!==undefined)){
      overhead=heading!==undefined
      if(overhead)model.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=o.receiveShadow=true})
    }
    model.rotation.y=heading===undefined?0:heading-frontYaw
    model.scale.x=overhead||facing>=0?1:-1
    const dt = clamp(time - lastTime, 0, .1)
    const dx=overhead?Math.hypot(root.position.x-lastX,root.position.z-lastZ):(root.position.x-lastX)*facing
    lastX = root.position.x
    lastZ = root.position.z
    lastTime = time
    const run = smoothstep(abs(speed),0,6)
    const rushing = abs(speed)>7
    const braking = !overhead&&!rushing&&grounded&&speed*facing<0
    dash = rushing?1:damp(dash,0,19,dt)
    // The boots advance from displacement, even when several physics ticks
    // land in one draw. Dash, knockback and replay teleports aren't steps.
    const walking = grounded&&!rushing&&!braking&&speed!==0
    if(walking&&dx>0&&dx<.75)stride=(stride+dx/strideLength)%1
    step=walking?smoothstep(abs(speed),0,1.9):grounded&&!rushing?damp(step,0,30,dt):0
    // A single arc from lift-off through the apex to touchdown. Steering
    // in midair mustn't restart a run cycle or pump the shoulders.
    const fall = grounded ? 0 : 2*smoothstep(-vy,-13,13)-1
    const lean = grounded?(braking?.2:-.16)*run:climb?0:-.08
    const swing = sin(PI * attack)
    const breath = motion&&grounded?sin(time*2.89)+.21*sin(time*5.78-.61):0
    if(grounded && lastVY < -3)landing=clamp(-lastVY/15,.16,1)
    else landing=damp(landing,0,14,dt)
    lastVY=vy
    const recoil=clamp(hurt,0,1)**1.6
    // Pip tugs the knot, then lets it settle against his coat. The gaze
    // stays pinned to the last direction the player chose throughout.
    const idle=motion&&grounded&&!speed&&!attack&&!hurt
    idleTime=idle?idleTime+dt:0
    const beat=idleTime%7.6
    tug=damp(tug,smoothstep(beat,2.45,2.93)*(1-smoothstep(beat,3.32,3.81)),21,dt)
    const lift=tug*(.95+.05*cos(beat*19))
    weight=damp(weight,smoothstep(beat,4.4,5.2)*(1-smoothstep(beat,6.6,7.4)),22,dt)
    // Follow the motor's grip, vertical pull, then weight transfer onto the ledge.
    const reach = THREE.MathUtils.smoothstep(climb, 0, .17) * (1 - THREE.MathUtils.smoothstep(climb, .72, 1))
    const pull = THREE.MathUtils.smoothstep(climb, .26, .66)
    const vault = reach * pull
    const bounce=step*cos(4*PI*(stride-.102))
    scarfLift=damp(scarfLift,lerp(grounded?run:.5,1.18,dash),10,dt)
    if(motion)wind += dt * (grounded?4.5 + scarfLift * 7:3.4)
    coat.position.x = -.036*weight+.022*tug
    coat.position.y = .29 + breath*.016 + .023*step - .043*bounce - .08*vault - .068*landing - .036*recoil - .047*dash
    const pitch=lean - .21*dash - .14*swing - .028*fall - .08*reach - .29*vault + .24*recoil - .105*landing + .05*weight
    if(overhead)coat.quaternion.setFromAxisAngle(lateral,pitch)
    else coat.rotation.set(0,0,pitch)
    hood.rotation.z = .023*breath - .46*lean - .035*fall + .023*bounce + .2*reach - .055*lift + .087*landing + .105*recoil + .108*dash
    hood.rotation.x = .064*tug + .164*recoil
    knot.rotation.z=(motion&&grounded?.028*sin(time*4.3):0)+.13*landing+.21*recoil-.096*lift
    knot.rotation.y=overhead?gaitYaw:0
    knot.position.y=.38+.032*lift
    // A longer first blink and an occasional short second one. The lenses
    // pucker independently on impact, without hiding the rest of his face.
    const cycleTime=time%8.31
    const blink=smoothstep(Math.min(abs(cycleTime-2.71),abs(cycleTime-6.54),abs(cycleTime-6.82)*1.4),.017,.101)

    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1
      const eye=eyes[i]
      const a=.644+side*.36
      eye.position.set(.284*sin(a),.128,.284*cos(a))
      eye.rotation.set(0,a,-side*(.42*recoil+.18*swing),'YXZ')
      eye.scale.y=.067+blink*Math.max(.04,.96-.88*recoil-.17*swing-.28*dash)
      // Stance moves backwards by exactly the distance travelled. During
      // recovery, lift and roll around the sole before the next heel strike.
      const phase=(stride+i*.5)%1
      const u=clamp((phase-contact)/(1-contact),0,1)
      const travel=phase<contact ? strideLength*(contact*.5-phase) : -reachPerStep*cos(PI*u)-.056*sin(2*PI*u)
      const knee=sin(PI*u)*step
      const boot = boots[i]
      if(grounded){
        const roll=knee*(-.235-.57*sin(PI*2*u))-dash*(i?.18:.77)
        const sole=side*lerp(.096,.021,step)+.042+travel*step-(i?.12:.32)*dash
        boot.rotation.z=roll
        boot.position.x=sole-.042*cos(roll)-.265*sin(roll)
        boot.position.y=.265*cos(roll)-.042*sin(roll)+.147*knee+.102*abs(sin(roll))
      }else{
        boot.position.x=side*.108+(i?.08:-.07)*reach-.091*dash
        boot.position.y=.265+(i?.088:.056)*(1-smoothstep(fall,0,1))+(i?.1:.02)*reach
        boot.rotation.z=(side*.33-.17)*(1-climb)+side*.47*reach-.26*recoil-.59*dash
      }
      // Keep the two feet on separate tracks even when walking straight
      // towards the camera. The soles and scarf share the same forward axis.
      const forward=boot.position.x-side*.096
      boot.position.x=side*.096+forward*(overhead?.6:1)
      boot.position.z=-side*.072+(overhead?.8*forward:0)
      boot.rotation.set(0,overhead?gaitYaw:0,boot.rotation.z,'YZX')
      fit[i](coat.position.x+side*.091,Math.max(coat.position.y,boot.position.y),-side*.072)
      const walk = -.83*step*cos(2*PI*(phase+.127))+.058*breath-side*.16*landing+(i?-.16:2.16)*lift
      const jump = .13 + side * (.49 + .08 * fall)
      const swingArm = lerp(lerp(grounded ? walk : jump,i?-.62:-1.23,dash),i?1.94:-.89,swing)
      arms[i].position.x = THREE.MathUtils.lerp(shoulders[i], i ? .125 : .065, reach)
      if(!i)arms[i].position.z=.114+.123*lift
      const target=lerp(swingArm + (i?.45:1.23)*recoil, (i ? 2.02 : 2.4) - 1.57 * pull, reach)
      const hopping=!grounded&&!climb&&!attack&&!hurt&&!rushing
      const swingAngle=hopping?damp(arms[i].rotation.z,target,24,dt):target
      if(overhead)arms[i].quaternion.setFromAxisAngle(lateral,swingAngle)
      else arms[i].rotation.set(0,0,swingAngle)
    }
    upper(wind, scarfLift, .5*fall)
    lower(wind, scarfLift, .5*fall)
  }
  function dispose(){
    root.removeFromParent()
    for(const paint of paints.values())paint.dispose()
    for(const g of [top.geometry,tip.geometry,boots[0].geometry,boots[1].geometry,eyeShape,scroll])g.dispose()
    candle.dispose()
    gilt.dispose()
  }
  return { root, pose, dispose }
}
