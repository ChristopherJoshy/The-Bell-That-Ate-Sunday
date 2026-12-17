import * as T from 'three'
import type { Game } from './game'
import { preferences } from './settings'

const { PI, sin, cos, min, max, ceil, round } = Math

// The house fronts are built in bas-relief. A light from the right catches
// each arch stone, while the full-depth backing keeps every pier solid.
function voussoir() {
  const half = PI / 26 - .005
  const path = new T.Shape()
  path.moveTo(-sin(half), cos(half))
  path.lineTo(-sin(half) * .81, cos(half) * .81)
  path.lineTo(sin(half) * .81, cos(half) * .81)
  path.lineTo(sin(half), cos(half))
  path.closePath()
  return new T.ExtrudeGeometry(path, {depth:.98,bevelSize:.004,bevelThickness:.01,bevelSegments:1})
    .translate(0,0,-.5)
}

// A repeating field of mineral flecks and broader patches of damp. Project in
// world space so a long lintel and a small brick share the same grain size.
function mineral() {
  const size = 256
  const pixels = new Uint8Array(size * size * 4)
  const field = new Float32Array(size * size)
  let seed = 1937
  for (const n of [4, 16, 32, 64, 128, 256]) {
    const noise = Float32Array.from({length:n*n}, () => {
      seed = seed * 16807 % 2147483647
      return seed / 2147483647 - .5
    })
    const at = (x:number,y:number) => noise[(y%n)*n+x%n]
    for (let i=0;i<field.length;i++) {
      const u=i%size*n/size, v=Math.floor(i/size)*n/size
      const x=Math.floor(u), y=Math.floor(v)
      const a=at(x,y)*(1-u+x)+at(x+1,y)*(u-x)
      const b=at(x,y+1)*(1-u+x)+at(x+1,y+1)*(u-x)
      field[i]+=(a*(1-v+y)+b*(v-y))*(n===4?1.45:1)
    }
  }
  for (let i=0;i<field.length;i++) {
    const f=field[i]
    pixels[i*4]=T.MathUtils.clamp(204+45*f,64,255)
    pixels[i*4+1]=T.MathUtils.clamp(211+34*f,64,255)
    pixels[i*4+2]=T.MathUtils.clamp(213+30*f,64,255)
    pixels[i*4+3]=255
  }
  const map=new T.DataTexture(pixels,size,size)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

export function roofs(scene:T.Scene,game:Game,art:Record<string,T.Texture>,deep:boolean){
  const {room,data}=game
  const workshop=room.scene==='boss'||data.room===5||data.room===9
  const garden=room.scene==='garden', market=room.scene==='market'
  const houses=data.room===0||market
  const cathedral=data.room===3
  const locks=data.room===4
  const palette=deep?[0x20394c,0x456479,0x6a8991,0x9cb8b6]:
    garden?[0x273337,0x475854,0x777f68,0xaca883]:
    workshop?[0x291f2b,0x483039,0x71514a,0xb88f6a]:
    houses?[0x28222d,0x51393b,0x785049,0xb88263]:
    [0x28323d,0x4c5359,0x716d67,0xa79c88]
  const [shade,brick,stone,oak]=palette
  const iron=deep?0x304957:0x3d3339
  const bronze=deep?0x65958c:0xbe7645
  const mortar=deep?0x0c2031:0x1e1726
  const paint=(color:number,factor=1)=>new T.Color(color).multiplyScalar(factor)
  const grain=mineral()
  const masonry=new T.MeshStandardMaterial({map:grain,roughness:deep?.44:.85,metalness:.04})
  const hardware=new T.MeshStandardMaterial({map:grain,metalness:.47,roughness:.41})
  for(const material of [masonry,hardware]) {
    material.onBeforeCompile=shader=>{
      shader.vertexShader = 'attribute float cornice; varying float fall;\n'+shader.vertexShader.replace('#include <uv_vertex>', `
        #include <uv_vertex>
        vec3 wall=(instanceMatrix*vec4(position,1.)).xyz;
        vMapUv=(wall.xy+wall.z*vec2(.61,.7))*.39;
        fall=cornice-wall.y;
      `)
      shader.fragmentShader = 'varying float fall;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
        #include <map_fragment>
        float damp=smoothstep(1.4,6.4,fall);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.18,.24,.36),damp);
      `)
    }
  }
  // Dusty panes catch the candle near the sill and darken at the leading.
  const glass=new T.MeshBasicMaterial({map:grain})
  const clock={value:0}
  glass.onBeforeRender=()=>{clock.value=preferences.motion?performance.now()*.001:0}
  glass.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock
    shader.vertexShader='varying vec2 windowId;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      windowId=vec2(instanceMatrix[3].x,instanceMatrix[1].y);
    `)
    shader.fragmentShader='uniform float clock; varying vec2 windowId;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 p=vMapUv-.5;
      float light=max(0.,1.-dot(p*vec2(1.4,1.14),p*vec2(1.4,1.14))*2.);
      diffuseColor.rgb *= .24+light*1.12;
      diffuseColor.rgb += vec3(.05,.028,.005)*pow(light,5.);
      if(diffuseColor.r>diffuseColor.b && clock>0.){
        float phase=windowId.x*13.713;
        diffuseColor.rgb*=.963+.027*sin(clock*5.+phase)+.01*cos(11.*clock-phase);
        if(windowId.y>1.23 && windowId.y<1.41){
          // A neighbour crossing behind the frosted glass once in a while.
          float walk=mod(clock+phase,17.)*.65-1.2;
          vec2 q=p-vec2(walk,-.048+.014*sin(20.*walk));
          float head=length(q*vec2(.83,1.))-.125;
          float shoulders=length((q+vec2(0.,.342))*vec2(1.25,.72))-.194;
          diffuseColor.rgb*=.18+.82*smoothstep(-.023,.042,min(head,shoulders));
        }
      }
    `)
  }
  const bloom=new T.MeshBasicMaterial({map:art.radial,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
  let top=0
  const batches:(()=>void)[]=[], clean:(()=>void)[]=[]
  function batch(geometry:T.BufferGeometry,material:T.Material,solid=true){
    const matrices:T.Matrix4[]=[],colors:T.Color[]=[],tops:number[]=[]
    const temp=new T.Object3D()
    batches.push(()=>{
      if(!matrices.length)return
      if(solid)geometry.setAttribute('cornice',new T.InstancedBufferAttribute(new Float32Array(tops),1))
      const mesh=new T.InstancedMesh(geometry,material,matrices.length)
      matrices.forEach((matrix,i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,colors[i])})
      mesh.castShadow=mesh.receiveShadow=solid
      scene.add(mesh)
      clean.push(()=>mesh.dispose())
    })
    clean.push(()=>geometry.dispose())
    return (x:number,y:number,z:number,w:number,h:number,d:number,color:T.Color|number,angle=0)=>{
      temp.position.set(x,y,z)
      temp.rotation.z=angle
      temp.scale.set(w,h,d)
      temp.updateMatrix()
      matrices.push(temp.matrix.clone())
      colors.push(typeof color==='number'?paint(color):color)
      tops.push(top)
    }
  }
  const block=batch(new T.BoxGeometry(),masonry)
  const band=batch(new T.BoxGeometry(),hardware)
  const roll=batch(new T.CylinderGeometry(.5,.5,1,14),masonry)
  const pipe=batch(new T.CylinderGeometry(.5,.5,1,12),hardware)
  const key=batch(voussoir(),masonry)
  const pane=batch(new T.BoxGeometry(),glass,false)
  const fan=batch(new T.CircleGeometry(.5,20,0,PI),glass,false)
  const glow=batch(new T.PlaneGeometry(),bloom,false)
  const leaf=batch(new T.IcosahedronGeometry(.5),masonry)

  // Keep the gameplay surface independent from the ornament below it.
  const paver=new T.BoxGeometry(1,.11,1.9)
  paver.applyMatrix4(new T.Matrix4().makeShear(0,0,0,0,0,-.152))
  const uv=paver.getAttribute('uv')
  const normal=paver.getAttribute('normal')
  const pos=paver.getAttribute('position')
  const stones=[ [112,172], [184,242], [258,311], [324,395], [41,99] ]
  for(let i=0;i<uv.count;i++){
    const upper=normal.getY(i)>.6
    uv.setXY(i,pos.getX(i)+.5,1-((upper?10:33)+(1-uv.getY(i))*(upper?22:29))/482)
  }
  const crops:number[]=[]
  const limestone=new T.MeshStandardMaterial({
    roughness:deep?.4:.83,metalness:workshop?.38:.08,map:art.wall,bumpMap:art.wall,bumpScale:.037,
  })
  limestone.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 tile;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vMapUv.x = mix(tile.x,tile.y,vMapUv.x);
      vBumpMapUv = vMapUv;
    `)
  }
  const tile=batch(paver,limestone)

  function pier(x:number,width:number,height:number){
    const h=height-.56
    block(x,top-.56-h/2,.04,width,h,.63,shade)
    const count=cathedral||garden?3:2
    const d=width/(count+.3)
    for(let j=0;j<count;j++){
      roll(x+(j-(count-1)/2)*d,top-.56-h/2,.37,d*.94,h,d*1.1,stone)
    }
    block(x,top-.49,.27,width*1.09,.26,.82,stone)
    block(x,top-.68,.28,width*.96,.12,.74,oak)
    for(let y=top-2.91;y>top-height;y-=3.24){
      block(x,y,.225,width,.16,.86,brick)
      block(x,y+.083,.255,width*.95,.054,.83,stone)
    }
  }

  function arcade(x:number,r:number,height:number,style:number){
    const spring=top-.55-r
    const shaft=height-.55-r
    // Recessed archivolt inside a ring of thirteen individual stones.
    for(let n=-6;n<=6;n++){
      const a=n*PI/13
      const keystone=n===0
      key(x,spring,.09,r*.856,r*.856,.48,brick,a)
      const c=paint(keystone?oak:stone,1+.175*sin(n*19+style))
      key(x,spring,keystone?.32:.255,r,r,keystone?.76:.65,c,a)
    }
    for(const side of [-1,1]){
      const offset=x+side*r*.905
      block(offset,spring-shaft/2,.09,r*.33,shaft,.61,brick)
      roll(offset,spring-shaft/2,.415,r*.19,shaft,r*.19,stone)
      block(offset,spring,.32,r*.31,.145,.72,stone)
      block(offset,spring-.113,.325,r*.265,.072,.6,oak)
    }
    block(x,top-.67,.52,r*.19,.365,.395,oak)
    block(x,top-.88,.525,r*.122,.09,.31,stone)
    return spring
  }

  function windowLight(x:number,y:number,w:number,h:number,cool:boolean,style:number){
    const dark=market?style%3===0:!cool&&style%4===3
    const a=dark?0x18303b:cool?0x357f9e:style%3?0xe9842a:0xb54c24
    const b=dark?0x325266:cool?0x66cad2:style%3?0xffbf5a:0xe48b36
    const bars=style%2?3:2
    const sill=y-h
    fan(x,y,.041,w,w,1,a)
    pane(x,y-h/2,.018,w,h,.039,b)
    for(let i=0;i<bars;i++){
      if(i)block(x+w*(i/bars-.5),y-h/2,.095,.039,h,.087,iron)
    }
    block(x,y,.101,w+.11,.067,.124,iron)
    block(x,sill+h*.43,.097,w,.045,.1,iron)
    for(const s of [-1,1]){
      const theta=s*PI*.196
      block(x-sin(theta)*w*.247,y+cos(theta)*w*.247,.095,.035,w*.5,.065,iron,theta)
      block(x+s*w*.5,y-h/2,.141,.075,h,.231,brick)
    }
    block(x,sill,.19,w+.26,.134,.52,stone)
    block(x,sill-.085,.185,w+.09,.04,.4,brick)
    if(!dark)glow(x,y-h*.49,.837,w*2.6,h*1.76,1,paint(cool?0x58c5e0:0xff771e,.31))
    if(!cool&&style%2){
      // Books, bottles and stacked spice tins on the inside sill.
      for(let i=0;i<3;i++){
        const u=x+w*(i*.152-.34),d=w*.102
        const rise=.105+.059*((i+style)%3)
        roll(u,sill+rise*.5,.145,d,rise,d*.7,shade)
        roll(u,sill+rise,.145,d*.5,.123,d*.4,iron)
      }
    }
  }

  function ivy(x:number,length:number,style:number){
    const warm=houses&&!market
    const colors=warm?[0x7d2523,0xc63b26,0x9d2118,0xe47026]:
      deep?[0x1e524f,0x278376,0x2b6960,0x5eaa82]:[0x324329,0x6e8735,0x486036,0xacaa40]
    for(let branch=-1;branch<=1;branch++){
      const h=length*(branch===0?1:.41+.22*sin(style+branch))
      for(let i=0;i<h/.092;i++){
        const y=top-.19-i*.092
        const u=x+branch*(.138+i*.021)+sin(i*.39+style)*.091
        const size=.143+.051*cos(i*173+branch*2+style)
        const sign=i%2?1:-1
        leaf(u+sign*.066,y,.739,size,size*1.52,.1,colors[(i+style+1+branch)%4],sign*.69+sin(i*51)*.52)
        if(garden&&i%6===1)leaf(u,y,.784,.082,.118,.067,0xffb7ad)
      }
    }
  }

  function lantern(x:number,length:number){
    const y=top-.41-length
    pipe(x,y+length/2,.64,.026,length,.026,iron)
    band(x,y-.035,.63,.267,.08,.24,bronze)
    pane(x,y-.23,.649,.183,.312,.178,0xffde72)
    for(const sign of [-1,1])band(x+sign*.102,y-.23,.727,.026,.32,.052,iron)
    band(x,y-.405,.646,.225,.073,.215,iron)
    glow(x,y-.205,.836,1.56,1.65,1,paint(0xff7e19,.61))
  }

  function drain(x:number,height:number){
    const length=height-.39
    pipe(x,top-.39-length/2,.638,.18,length,.18,bronze)
    for(let y=top-.54;y>top-height;y-=1.68){
      pipe(x,y,.638,.235,.145,.235,iron)
      pipe(x,y+.074,.638,.241,.031,.241,bronze)
    }
  }

  function brace(x:number,y:number,span:number,rise:number,metal:boolean){
    const beam=metal?band:block
    const a=Math.atan2(rise,span)
    const length=Math.hypot(span,rise)
    beam(x,y,.284,length,.157,.592,metal?iron:0x643a32,a)
    beam(x,y+.046,.576,length,.036,.021,metal?bronze:oak,a)
  }

  function organ(x:number,w:number,h:number,style:number){
    const count=2*round(w/.76)+1
    const diameter=w/count
    for(let i=0;i<count;i++){
      const stop=x+diameter*(i-(count-1)/2)
      const offset=.305+Math.abs(i-(count-1)*.5)*.21
      const y=top-.51-offset
      const length=h-.51-offset
      pipe(stop,y-length/2,.177,diameter*.9,length,diameter*.9,style%2?bronze:stone)
      pipe(stop,y,.177,diameter,.085,diameter,iron)
      band(stop,y-.276,.359,diameter*.61,.089,.029,mortar)
    }
    band(x,top-2.79,.4,w,.089,.12,iron)
  }

  function lattice(x:number,w:number,height:number,style:number){
    const y=top-.48
    const posts=round(w/.34)
    if(workshop){
      // A bank of boilers in the Sugarworks, escapement drums in the tower.
      const fires=style%2===0&&(data.room===9||room.scene==='boss')
      for(const s of [-1,1]){
        pipe(x+s*w*.245,y-height*.5,.002,w*.23,height,w*.09,style%2?iron:bronze)
      }
      if(fires){
        const throat=min(1.5,w*.6)
        pane(x,y-.825,.207,throat,.9,.09,0x974019)
        for(let n=0;n<=4;n++)band(x,y-.38-.22*n,.29,throat+.19,.112,.15,iron)
        glow(x,y-.79,.834,throat*2.2,2.1,1,paint(0xff680b,.204))
      }
      band(x,y-1.57,.37,w,.176,.297,iron)
      for(const s of [-1,1])brace(x+s*w*.24,y-2.37,w*.48,s*1.6,true)
    }else{
      for(let i=0;i<=posts;i++){
        const u=x+w*(i/posts-.5)
        pipe(u,y-height/2,.131,.119,height,.119,iron)
      }
      band(x,y-.68,.254,w,.159,.224,bronze)
      band(x,y-2.41,.254,w,.176,.258,iron)
    }
  }

  for(const [i,s] of room.platforms.entries()){
    const left=i===0?-6:s.x
    const width=s.x+s.w-left, center=left+width/2
    top=s.y
    const n=ceil(width/.81)
    const colors=deep?[0x92ddff,0x87ddfa,0xaaffff]:workshop?[0xb09288,0xb6a89e,0x97827b]:[0xf4ddce,0xefd7c4,0xffe3db]
    for(let j=0;j<n;j++){
      const [a,b]=stones[(j*3+i+Math.floor(j*.63))%stones.length]
      crops.push(a/554,b/554)
      tile(left+(j+.5)*width/n,top-.023,-.21,width/n-.012,1,1,colors[(j*7+i+Math.floor(j*.7))%3])
    }
    block(center,top-.11-s.h/2,-.69,width,s.h,.985,mortar)
    // Stagger the joints, including the small half-blocks against a corner.
    const course=houses?.375:locks?.625:.5
    for(let row=0;row*course<s.h-.41;row++){
      const y=top-.42-(row+.5)*course
      const count=max(2,round(width/(course*2.31)))
      const length=width/count
      for(let j=0;j<count+row%2;j++){
        const a=max(0,j-row%2*.5)*length
        const b=min(count,j+1-row%2*.5)*length
        const chip=sin((row+2)*51.431+j*72.87+i*14.19)
        block(left+(a+b)*.5,y,-.173+chip*.025,b-a-.015,course-.017,.21,paint(brick,.79+.18*chip))
      }
    }
    block(center,top-.275,-.199,width,.287,1.689,brick)
    block(center,top-.339,.591,width,.107,.271,stone)
    if(houses||locks)pipe(center,top-.423,.623,.122,width,.122,iron,PI/2)

    // The old terraces have wider arcades than the cramped market stalls.
    // Cut the opening houses at authored joints so the bedroom light falls
    // directly under the player's first steps, beside the sealed letter.
    const count=max(1,round((width-.6)/(market?3.57:houses?4.09:workshop?4.21:5.43)))
    const walls=houses&&i===0?(market?[-5.56,-1.2,2.7,5.46,10.99]:[-5.57,-1.4,1.41,5.59,10.31]):
      Array.from({length:count+1},(_,j)=>left+.32+j*(width-.64)/count)
    const post=min(.55,width*.159)
    for(const x of walls)pier(x,post,s.h)
    for(let j=0;j<walls.length-1;j++){
      const span=walls[j+1]-walls[j], x=walls[j]+span*.5
      const w=span-post
      const style=j+data.room*7+i*3
      const r=min(2.58,span*.488)
      const inset=span*.68
      if(workshop||locks){
        lattice(x,w,s.h-.38,style)
      }else if(market){
        block(x,top-.649,.25,w,.24,.71,0x603833)
        const light=min(1.46,w*.51), gap=(w-light)*.5
        for(const sign of [-1,1]){
          block(x+sign*(w-gap)*.5,top-.63-(s.h-.63)/2,.235,.126,s.h-.63,.608,0x603833)
          brace(x+sign*(w-gap/2)*.5,top-1.15,gap*.5,sign*.91,false)
        }
        windowLight(x,top-1.59,light,1.39,false,style)
        if(w>2.3&&style%2===0)lantern(x-w*.43,1.17)
      }else if(cathedral&&i>=2&&i<=5){
        organ(x,w,s.h,style)
      }else if(houses&&style%4===1){
        for(const sign of [-1,1])brace(x+sign*w*.25,top-.98,w*.5,sign*1.04,false)
        lantern(x,.864)
      }else{
        const spring=arcade(x,r,s.h,style)
        if(houses||cathedral){
          const twin=inset>2.32&&style%2===0
          const y=max(spring,top-1.785)
          const glassWidth=min(1.145,twin?inset*.314:inset*.512)
          for(const side of twin?[-1,1]:[0])windowLight(x+side*glassWidth*.648,y,glassWidth,cathedral?2.46:1.3,cathedral,style+side)
        }else if(!garden){
          for(const sign of [-1,1]){
            pipe(x+sign*r*.492,spring-1.25,.135,.13,2.82,.13,iron)
          }
          band(x,spring-.29,.185,r*1.35,.145,.14,iron)
        }
      }
    }
    if((houses||locks||workshop)&&width>3)drain(walls[(i+2)%walls.length],s.h)
    if(!workshop&&!locks){
      for(let k=0;k<walls.length;k++){
        const seed=i*7+k+data.room
        if(seed%3===0||garden||cathedral&&seed%2){
          const x=T.MathUtils.clamp(walls[k],left+.54,left+width-.54)
          ivy(x,(garden?1.6:1)+sin(seed*15)*.48,seed)
        }
      }
    }
  }
  paver.setAttribute('tile',new T.InstancedBufferAttribute(new Float32Array(crops),2))
  batches.forEach(build=>build())
  return ()=>{
    clean.forEach(fn=>fn())
    grain.dispose()
    for(const m of [masonry,hardware,glass,bloom,limestone])m.dispose()
  }
}
