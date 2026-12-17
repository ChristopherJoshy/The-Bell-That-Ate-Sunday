import * as T from 'three'
import type { Game } from './game'

// The city below the playable roofs. Geometry shares one draw per mould,
// including the dial's brass inlay and the stepped courses of each spire.
export function belfries(scene: T.Scene, game: Game, art: Record<string,T.Texture>) {
  const { room, data } = game
  if (room.scene === 'boss') {
    return { update() {}, dispose() {} }
  }
  const deep=room.scene==='below'||room.scene==='springs'
  const town = new T.Group()
  const stone = new T.MeshStandardMaterial({roughness:.53,metalness:.25})
  const glass = new T.MeshBasicMaterial()
  const time={value:0}
  // Project chipped masonry in town space. Parallax moves the architecture
  // and its material together, even on the tiny instanced trims and shafts.
  for(const mat of [stone,glass]){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.uPatina={value:art['deep-wall']}
      shader.uniforms.uTime=time
      shader.vertexShader='varying vec3 vTown;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vTown=(instanceMatrix * vec4(position,1.)).xyz;
      `)
      shader.fragmentShader='varying vec3 vTown; uniform sampler2D uPatina; uniform float uTime;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec2 tile=abs(fract(vTown.xy*vec2(.137,.24))*2.-1.);
        vec3 patina=texture2D(uPatina,vec2(.07,.045)+tile*vec2(.86,.91)).rgb;
        float grain=clamp(dot(patina,vec3(2.,3.,1.6)),0.,1.);
        vec3 mist=${deep?'vec3(.052,.34,.42)':'vec3(.22,.48,.54)'};
        ${mat===stone?`
          // Weather the large planes with running bonds. Soften the mortar
          // below a pixel so the lines stay quiet during camera travel.
          vec2 bond=vTown.xy*vec2(3.64,7.28);
          bond.x+=.5*mod(floor(bond.y),2.);
          vec2 joint=min(fract(bond),1.-fract(bond));
          vec2 aa=max(fwidth(bond),vec2(.006));
          vec2 course=smoothstep(vec2(0.),aa+vec2(.033,.059),joint);
          float stone=fract(52.982*fract(dot(floor(bond),vec2(.06711,.0058388))));
          float relief=.86+.14*course.x*course.y+.125*(stone-.5);
          outgoingLight*=.46+grain*.85;
          outgoingLight*=mix(1.,relief,smoothstep(.31,.6,diffuseColor.b/(diffuseColor.r+.013)));
          outgoingLight+=patina*.065;
          float shaft=sin(vTown.x*2.2+vTown.y*1.45+uTime*.23)*.5+.5;
          outgoingLight*=.85+.26*shaft;
        `:`
          float pulse=.5+.5*sin(floor(vTown.x*3.)*26.3+uTime*1.25);
          outgoingLight*=.75+.29*grain+.22*pulse;
        `}
        float depth=smoothstep(6.2,10.,-vTown.z);
        outgoingLight=mix(outgoingLight,mist,.072+depth*.24);
        #include <opaque_fragment>
      `)
    }
    mat.customProgramCacheKey=()=>mat.type+(deep?'Nave':'Town')
  }
  const lancet = new T.Shape()
  lancet.moveTo(-.5,-.5)
  lancet.lineTo(-.5,.1)
  lancet.quadraticCurveTo(-.48,.33,0,.5)
  lancet.quadraticCurveTo(.48,.33,.5,.1)
  lancet.lineTo(.5,-.5)
  lancet.closePath()
  // The tall lancets are open at the base so the nave is visible through each rib.
  const arch=new T.Shape()
  arch.moveTo(-.5,0)
  arch.quadraticCurveTo(-.5,.66,0,1)
  arch.quadraticCurveTo(.5,.66,.5,0)
  arch.lineTo(.465,0)
  arch.quadraticCurveTo(.465,.6,0,.93)
  arch.quadraticCurveTo(-.465,.6,-.465,0)
  arch.closePath()
  const moulds = {
    brick: new T.BoxGeometry(),
    shaft: new T.CylinderGeometry(.5,.5,1,18),
    pyramid: new T.CylinderGeometry(0,.7071,1,4,1,false,Math.PI/4),
    spire: new T.CylinderGeometry(0,.5,1,20),
    dome: new T.SphereGeometry(.5,24,12,0,2*Math.PI,0,Math.PI/2),
    bead: new T.SphereGeometry(.5,8,6),
    casing: new T.ShapeGeometry(lancet,4),
    pane: new T.ShapeGeometry(lancet,4),
    dial: new T.CircleGeometry(.5,96),
    rim: new T.TorusGeometry(.49,.012,8,72),
    rib: new T.ExtrudeGeometry(arch,{depth:1,bevelEnabled:false,curveSegments:12}),
  }
  type Mould = keyof typeof moulds
  const batches = new Map<Mould,{matrix:T.Matrix4, color:T.Color}[]>()
  function assemble(parent:T.Group) {
    for(const [name,batch] of batches) {
      const mesh=new T.InstancedMesh(moulds[name],name==='pane'||name==='dial'?glass:stone,batch.length)
      batch.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
      parent.add(mesh)
    }
    batches.clear()
  }
  const stamp = new T.Object3D()
  function put(name:Mould,x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0) {
    stamp.position.set(x,y,z)
    stamp.scale.set(w,h,d)
    stamp.rotation.z=angle
    stamp.updateMatrix()
    if(!batches.has(name)) batches.set(name, [])
    batches.get(name)!.push({matrix:stamp.matrix.clone(),color:new T.Color(color)})
  }
  const dark=0x182f39, slate=0x304d56, copper=0x328183, patina=0x24616a
  const brass=0xe3a95d, trim=0xba8956, warm=0xffd688
  function rail(x:number,y:number,u:number,v:number,z:number,w:number,c:number) {
    put('brick',(x+u)*.5,(y+v)*.5,z,Math.hypot(u-x,v-y)+w*.34,w,w,c,Math.atan2(v-y,u-x))
  }
  function window(x:number,y:number,z:number,w:number,h:number,lit:boolean) {
    put('casing',x,y,z,w,h,1,dark)
    put('pane',x,y,z+.01,w*.68,h*.85,1,lit?warm:0x203640)
    put('brick',x,y-h*.5,z+.03,w*1.4,.044,.072,trim)
    if(lit) put('brick',x,y,z+.02,.018,h*.78,.018,slate)
  }
  function roof(x:number,y:number,z:number,w:number,h:number,round:boolean,red=false) {
    const n=Math.ceil(h*7)
    for(let i=0;i<n;i++){
      const side=w*(1-i/n)
      // Set each course back under the next eave so the slates never
      // share a coplanar surface. Only the top cone reaches the finial.
      const rise=h*(1-i/n)*(i===n-1?1:.81)
      const color=red?(i%2?0x8f442f:0xb65235):(i%2?copper:patina)
      put(round?'spire':'pyramid',x,y+h*i/n+rise*.5,z,side,rise,side,color)
      put(round?'shaft':'brick',x,y+h*i/n,z,side+.025,.024,side+.025,i?dark:trim)
    }
    put('shaft',x,y+h,z,.03,.55,.03,dark)
    put('bead',x,y+h+.18,z,.095,.095,.095,brass)
  }
  function turret(x:number,y:number,z:number,w:number,bulb:boolean) {
    put('shaft',x,(y-6)/2,z,w,y+6,w,slate)
    for(const a of [-1,0,1]){
      window(x+a*w*.27,y-w*.49,z+w*.52,w*.19,w*.58,a===0)
    }
    for(const dy of [0,-w*.87]){
      put('shaft',x,y+dy,z,w*1.14,.085,w*1.14,trim)
      put('shaft',x,y+dy-.075,z,w*1.09,.07,w*1.09,dark)
    }
    if(bulb) {
      put('dome',x,y,z,w*1.21,w*1.35,w*1.21,copper)
      // Meridian ribs trace the dome, each gilded tip under the lantern.
      for(let i=-2;i<=2;i++){
        const theta=i*Math.PI/5.2
        const a=Math.sin(theta)*w*.606, b=Math.cos(theta)*w*.606
        for(let j=0;j<7;j++){
          const phi=(j+.5)*Math.PI/14
          const dx=-a*Math.sin(phi), dy=w*.676*Math.cos(phi)
          put('brick',x+a*Math.cos(phi),y+w*.676*Math.sin(phi),z+b*Math.cos(phi),
            .029*w,Math.hypot(dx,dy)*.247,.031*w,trim,-Math.atan2(dx,dy))
        }
      }
      put('shaft',x,y+w*.72,z,w*.25,w*.26,w*.25,dark)
      put('shaft',x,y+w*.659,z,w*.326,.069,w*.326,brass)
      roof(x,y+w*.83,z,w*.4,w*.57,true)
    } else {
      roof(x,y,z,w*1.28,w*2.15,true)
    }
  }
  function house(x:number,y:number,z:number,w:number,index:number){
    const h=w*(.45+.09*(index%4))
    put('brick',x,(y-6)*.5,z,w,y+6,w*.7,index%3?0x455961:0x967054)
    put('brick',x+w*.44,(y-6)*.5,z+w*.35,w*.1,y+6,.11,0xbf9162)
    put('brick',x-w*.43,y+.12,z,.21,h*.94,.24,slate)
    put('brick',x-w*.43,y+h*.47+.12,z,.28,.09,.32,trim)
    roof(x,y,z,w*1.13,h,false,index%3!==1)
    const front=z+w*.36
    for(let i=0;i<3;i++){
      const level=y-.38-.83*i
      for(let j=-1;j<=1;j++)window(x+j*w*.255,level,front,w*.155,.49,(i+index+j)%3===0)
      put('brick',x,level-.36,front,w*1.01,.076,.13,dark)
    }
    if(index%2) {
      for(const dy of [-.77,-.47]) put('brick',x,y+dy,front+.18,w*.8,.045,.15,trim)
      for(let j=-3;j<=3;j++)put('brick',x+j*w*.115,y-.62,front+.22,.039,.29,.045,dark)
    }
  }

  let removeHands:(()=>void)|undefined
  function skyline() {
    // Keep the market square and the orchard's treetops clear.
    const low=room.scene==='market'?2.65:room.scene==='garden'?2:0
    const extent=22+(room.width-64/3)*.42
    for(let i=0,x=-1;x<extent+2;i++) {
      const w=1.13+.21*((i+data.room)%4)
      const y=-.75+.86*Math.sin(i*1.42+data.room)-low
      house(x,y,-9.25+(i%3)*.11,w,i)
      x+=w+.17
    }
    turret(1.15,1.8-low,-8,1.36,true)
    turret(6.2,-.08-low,-8.2,.63,false)
    turret(19.4,.74-low,-8.15,1.18,true)
    if(extent>24) turret(24.1,1.22-low,-8.1,.88,false)
    if(extent>29) turret(29.5,.75-low,-8,1.51,true)

    const x=data.room===0?10.55:room.scene==='market'?20:10
    const y=3.36-low, z=-7.55
    put('brick',x,(y-5.13)/2,z,1.68,y+6.87,1.04,0x385260)
    put('brick',x,y+1.014,z,1.654,.319,1.137,slate)
    for(const dir of [-1,1]){
      turret(x+dir*.97,y+.42,z,.46,false)
      put('brick',x+dir*.76,(y-5.15)/2,z+.58,.093,y+6.85,.12,trim)
      for(const dx of [.688,.822]){
        put('brick',x+dir*dx,y-.821,z+.633,.036,3.89,.078,dx<.7?dark:brass)
      }
      const u=x+dir*.974
      for(const h of [-1.78,-.865,.447]){
        put('shaft',u,y+h,z+.16,.513,.081,.512,dark)
        put('shaft',u,y+h+.05,z+.16,.531,.037,.534,brass)
      }
      for(const a of [-1,0,1])window(u+a*.112,y-.411,z+.243,.093,.535,a===0)
    }
    for(const dy of [.86,-.88,-2.32]) {
      put('brick',x,y+dy,z,2.04,.076,1.38,brass)
      put('brick',x,y+dy-.099,z,1.87,.12,1.24,dark)
    }
    for(let i=-2;i<=2;i++){
      window(x+i*.285,y-1.66,z+.53,.217,1.02,Math.abs(i)===1)
      put('rib',x+i*.285,y-1.526,z+.544,.258,.416,.041,trim)
      for(let j=0;j<3;j++)put('brick',x+i*.285,y-1.48-.229*j,z+.579,.172,.021,.034,slate)
      put('casing',x+i*.34,y+1.026,z+.67,.18,.29,1,trim)
      put('pane',x+i*.34,y+1.026,z+.69,.115,.21,1,i%2?warm:dark)
    }
    roof(x,y+1.18,z,1.78,1.29,false)
    put('brick',x,y+1.181,z+.766,1.953,.087,.38,trim)
    for(let i=-6;i<=6;i++)put('brick',x+i*.144,y+1.142,z+.785,.055,.087,.158,brass)
    // Dormer window and copper seams interrupt the repeated slate courses.
    put('brick',x,y+1.48,z+.721,.367,.454,.228,slate)
    put('pyramid',x,y+1.839,z+.699,.483,.351,.479,patina)
    window(x,y+1.485,z+.845,.236,.396,true)
    for(const side of [-1,1]){
      rail(x+side*.26,y+1.681,x,y+1.996,z+.893,.039,brass)
      rail(x+side*.763,y+1.25,x+side*.045,y+2.411,z+.237,.045,trim)
      rail(x+side*.884,y+1.193,x,y+2.477,z+.301,.033,brass)
    }
    for(const side of [-1,1]){
      for(const dy of [-2.25,-.86,.86,1.18]){
        put('bead',x+side*.76,y+dy,z+.73,.136,.136,.14,brass)
      }
      for(const dy of [-.61,.61]){
        put('brick',x+side*.612,y+dy,z+.643,.108,.108,.037,brass,Math.PI/4)
      }
    }
    for(const [r,d,c] of [[1.533,.54,dark],[1.449,.552,0xffda83],[.961,.563,0x703822],[.849,.574,0xbd6930],[.366,.586,0xffbf5c]]){
      put('dial',x,y,z+d,r,r,1,c)
    }
    for(const size of [1.555,1.471,1.329,.977,.883,.611,.367])put('rim',x,y,z+.619,size,size,1,brass)
    for(let i=0;i<60;i++){
      const a=i*Math.PI/30
      const dx=Math.sin(a),dy=Math.cos(a)
      put('brick',x+.686*dx,y+.686*dy,z+.593,.013,i%5?.043:.079,.028,dark,-a)
      if(i%5===0){
        put('brick',x+.289*dx,y+.289*dy,z+.603,.042,.264,.021,brass,-a)
        put('bead',x+.405*dx,y+.405*dy,z+.626,.059,.059,.046,warm)
        const hour=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][i/5]
        const stroke=(u:number,v:number,h:number,k:number)=>rail(
          x+dy*u+dx*v,y-dx*u+dy*v,x+dy*h+dx*k,y-dx*h+dy*k,z+.612,.014,dark)
        for(let j=0;j<hour.length;j++){
          const mid=(j-(hour.length-1)*.5)*.049
          const glyph=hour[j]
          if(glyph==='I')stroke(mid,.519,mid,.634)
          else{
            const bottom=glyph==='X'?.022:0
            for(const sign of [-1,1])stroke(mid-sign*bottom,.519,mid+sign*.021,.634)
          }
        }
      }
    }
    put('bead',x,y,z+.83,.139,.139,.144,brass)
    put('bead',x,y,z+.899,.074,.074,.054,warm)

    assemble(town)
    const handMaterial = new T.MeshLambertMaterial({color:dark})
    const hands=[.39,.61].map((length,index)=>{
      const arm=new T.Shape()
      arm.moveTo(0,-.153)
      for(const side of [-1,1]){
        const points=[[.047,-.102],[.026,-.054],[.021,length*.539],[.055,length*.746],[.026,length*.859]]
        for(const [u,v] of (side<0?points:points.reverse()))arm.lineTo(side*u,v)
        if(side<0)arm.lineTo(0,length)
      }
      arm.closePath()
      const mesh=new T.Mesh(new T.ShapeGeometry(arm),handMaterial)
      mesh.position.set(x,y,z+.71+.04*index)
      town.add(mesh)
      return mesh
    })
    removeHands=()=>{
      hands.forEach(h=>h.geometry.dispose())
      handMaterial.dispose()
    }
    return (t:number)=>{
      hands[0].rotation.z=1.03-t*Math.PI/360
      hands[1].rotation.z=-.89-t*Math.PI/30
    }
  }

  const bronze=0xa67448, verdigris=0x26606a, iron=0x163044, cyan=0x5abfc6
  function pipes(x:number,top:number,width:number,count:number,step:number){
    for(let i=-count;i<=count;i++){
      const u=x+i*width, y=top-step*Math.abs(i), z=-8.2-.13*Math.abs(i)
      const w=width*(i===0?.96:.82)
      put('shaft',u,(y-6)*.5,z,w,y+6,w,i%2?0x315666:verdigris)
      // The raised flutes run down the front face between the pipe collars.
    for(const side of [-1,1]) {
        put('shaft',u+side*.34*w,(y-6)*.5,z+w*.355,.045,y+5.88,.045,slate)
      }
      for(const dy of [0,-2*w,-3.85]) {
        put('shaft',u,y+dy,z,w*1.14,.105,w*1.14,bronze)
        put('shaft',u,y+dy-.11,z,w*1.08,.08,w*1.08,iron)
      }
      put('casing',u,y-w,z+w*.51,w*.58,w*1.16,1,iron)
      put('pane',u,y-w,z+w*.52,w*.39,w*.95,1,i===0?cyan:0x092738)
      put('brick',u,y-1.52*w,z+w*.51,w*.59,.053,.063,bronze)
    }
  }
  function vault(x:number,y:number,w:number) {
    const z=-10.8
    put('rib',x,y,z,w,w*.8,.62,0x264958)
    put('rib',x,y,z+.64,w*.99,w*.78,.05,0x44848c)
    put('rib',x,y,z,w*.88,w*.68,.41,verdigris)
    // Brass keys follow the outer quadratic arch and catch the window light.
    for(const side of [-1,1])for(let i=1;i<13;i++){
      const t=i/13
      const dx=.48*(1-t*t), dy=1.3*t-.34*t*t
      const angle=side*Math.atan2(.96*t, .8*(1.3-.68*t))
      put('brick',x+side*w*dx,y+dy*w*.8,z+.71,.32,i%3?.035:.09,.075,bronze,angle)
      if(!(i%3))put('bead',x+side*w*dx,y+dy*w*.8,z+.8,.14,.14,.125,cyan)
    }
    for(const dir of [-1,1]){
      const u=x+dir*w*.47
      put('shaft',u,(y-6)/2,z+.3,.71,y+6,.71,slate)
      put('shaft',u,y,z+.3,.92,.23,.92,bronze)
      put('shaft',u,y-.21,z+.3,.81,.18,.81,iron)
      for(let i=-1;i<=1;i++) {
        const dx=u+i*.183
        put('casing',dx,y-1.45,z+.67,.166,i?1.61:1.95,1,iron)
        put('pane',dx,y-1.45,z+.68,.093,i?1.46:1.8,1,i?0x30849b:cyan)
      }
    }
    put('brick',x,y+w*.745,z+.55,.4,.4,.34,bronze,Math.PI/4)
    put('pane',x,y+w*.695,z+.76,.21,.57,1,cyan)
  }
  function nave(){
    // Banks of bass pipes flank the choir. Leave an uninterrupted sightline
    // over the spillway, pendulum and the bakery's highest landing.
    switch(data.room){
      case 3:
        vault(6,3.9,8.5); vault(25,4.8,9.7)
        pipes(2,5.9,.78,2,1.16); pipes(12.3,3.8,.49,2,.65)
        pipes(20,6.8,.66,3,1.04); pipes(31,4.5,.64,2,.82)
        break
      case 4:
        vault(8.1,2.1,8.9); vault(30,2.75,10.7)
        pipes(2,4.5,.93,1,1.32); pipes(12.6,2.5,.77,1,.76)
        pipes(24,3.2,.64,2,.67); pipes(35,5.1,.92,1,1.37)
        break
      case 5:
        vault(6,4,9); vault(28,4.5,10)
        pipes(2,5.8,.67,2,1); pipes(10,3.4,.52,1,1.13)
        pipes(24,4.8,.66,2,.95); pipes(33,6.2,.71,2,1)
        break
      default:
        vault(10.8,3.8,9.5); vault(26,3,8.2)
        pipes(4.4,4.9,.62,2,.83); pipes(15.3,3.5,.69,1,.7)
        pipes(23.4,5.7,.87,2,1.5)
    }
    assemble(town)
    if(data.room!==5)return

    // A single pivot drives the rod, counterweight and openwork wheel.
    const pivot=new T.Group()
    pivot.position.set(17,11.6,-7.15)
    town.add(pivot)
    const length=9.5
    for(const side of [-1,1]) put('shaft',side*.12,-length/2,0,.092,length,.092,bronze)
    for(let i=1;i<=5;i++) put('shaft',0,-i*1.49,0,.415,.14,.41,bronze)
    put('shaft',0,-length/2,-.02,.21,length,.17,iron)
    for(const diameter of [2.96,2.82,2.26,.98]) {
      put('rim',0,-length,.1,diameter,diameter,5,diameter===2.82?verdigris:bronze)
    }
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, dx=Math.sin(a), dy=Math.cos(a)
      put('brick',.88*dx,.88*dy-length,0,.09,1.06,.1,verdigris,-a)
      put('bead',1.26*dx,1.26*dy-length,.09,.16,.16,.16,bronze)
    }
    put('bead',0,-length,.08,.93,.93,.32,0x35737c)
    put('bead',0,-length,.18,.51,.51,.39,bronze)
    assemble(pivot)
    const frequency=Math.sqrt(9.81/length)
    return (t:number)=>{pivot.rotation.z=.29*Math.sin(t*frequency)}
  }

  const animate=deep?nave():skyline()
  scene.add(town)
  function update(t:number,cx:number,cy:number,motion=true){
    town.position.set((cx-32/3)*.58,(cy-2.55)*.74,0)
    time.value=motion?t:0
    animate?.(time.value)
  }
  function dispose(){
    scene.remove(town)
    town.traverse(o=>{if(o instanceof T.InstancedMesh) o.dispose()})
    removeHands?.()
    Object.values(moulds).forEach(g=>g.dispose())
    stone.dispose()
    glass.dispose()
  }
  return {update,dispose}
}
