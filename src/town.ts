import * as T from 'three'
import type { District } from './district'

const { PI, sin, cos, min, max, hypot, ceil } = Math
const tau = PI * 2

// Warm paving in the lanes, bordered with a double course of small dark stones.
// Project in metres so even a large plaza uses one draw call and receives shadows.
function pavement({id,width,depth,blocks}:District) {
  const material = new T.MeshLambertMaterial({color:id===3?0x7496a8:id===7?0xc3b696:0xc7a088})
  // Bake occlusion and window spill into the plaza in world coordinates.
  // One soft mask for the entire street avoids a point light per window.
  const mask=document.createElement('canvas')
  mask.width=width*16
  mask.height=depth*16
  const ctx=mask.getContext('2d')!
  ctx.scale(16,16)
  ctx.fillStyle='#000'
  ctx.fillRect(0,0,width,depth)
  function pool(x:number,z:number,w:number,d:number,color:string){
    ctx.save()
    ctx.translate(x,z)
    ctx.scale(w,d)
    const gradient=ctx.createRadialGradient(0,0,.03,0,0,1)
    gradient.addColorStop(0,color)
    gradient.addColorStop(1,'#0000')
    ctx.fillStyle=gradient
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  ctx.globalCompositeOperation='lighter'
  for(const {x,z,w,d,kind} of blocks){
    pool(x,z,w*.93+.37,d*.93+.54,'#d00000')
    if(kind==='fountain')pool(x,z,w*1.26,d*1.26,'#0000fa')
    else if(kind!=='tree'){
      for(const s of [-1,1])pool(x+s*w*.303,z+d*.53,1.28,1.97,'#00d000')
    }
  }
  for(const x of [0,width])for(const side of [-1,1])pool(x,depth/2+side*2,2.2,2.2,'#00fa00')
  const baked=new T.CanvasTexture(mask)
  const clock={value:0}
  material.onBeforeCompile = shader => {
    shader.uniforms.baked={value:baked}
    shader.uniforms.clock=clock
    shader.uniforms.windowLight={value:id===3?new T.Vector3(.17,.38,.51):new T.Vector3(.49,.195,.037)}
    shader.uniforms.paverScale={value:id===3?new T.Vector2(1.62,1.62):id===7?new T.Vector2(1.35,1.84):new T.Vector2(1.69,2.57)}
    shader.vertexShader = 'varying vec2 paving;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      paving=position.xy;
    `)
    shader.fragmentShader = `
      varying vec2 paving;
      uniform sampler2D baked;
      uniform float clock;
      uniform vec3 windowLight;
      uniform vec2 paverScale;
      float grain(vec2 p) {
        vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=paving;
      float edge=min(abs(p.x),abs(p.y));
      float border=1.-smoothstep(.14,.16,abs(edge-1.92));
      // Larger flagstones off the main path, with hand-laid courses
      // and a finer double line of setts along the edges.
      vec2 tile=p*paverScale;
      if(edge>2.07)tile=mat2(.7071,.7071,-.7071,.7071)*p*paverScale*.79;
      if(border>.5)tile=(abs(p.x)<abs(p.y)?p.yx:p.xy)*vec2(2.7,3.65);
      tile.y+=.015*sin(tile.x*4.1+tile.y*1.71);
      float row=floor(tile.y);
      tile.x=tile.x*(.93+.14*grain(vec2(row,.43)))+.5*mod(row,2.);
      tile.x+=.015*sin(tile.y*4.1+tile.x*1.71);
      float seed=grain(floor(tile));
      vec2 d=abs(fract(tile)-.5);
      float seam=length(max(d-vec2(.367,.311),0.)*vec2(1.38,1.));
      float top=1.-smoothstep(.14,.182,seam);
      float lip=smoothstep(.105,.156,seam)*top;
      float wear=grain(floor(p*56.))*.12+grain(floor(p*12.))*.057;
      float shade=.51+seed*.41+wear+lip*.29;
      shade*=.91+.085*sin(p.x*.64+p.y*.75)+.041*cos(p.x*2.37-p.y*1.135);
      float lane=1.-smoothstep(1.85,2.,edge);
      vec3 tint=mix(vec3(.36,.56,.77),vec3(1.05,1.,.89),lane);
      tint*=mix(vec3(.75,.94,1.22),vec3(1.13,1.,.83),grain(floor(tile)+11.));
      tint=mix(tint,vec3(.26,.32,.41),border);
      tint=mix(tint,vec3(1.11,.86,.41),1.-smoothstep(.009,.029,abs(abs(edge-1.92)-.155)));
      tint*=1.-.43*smoothstep(7.,11.,abs(p.y));
      vec3 mask=texture2D(baked,p/vec2(${width.toFixed(1)},${depth.toFixed(1)})+.5).rgb;
      float cloud=sin(.47*p.x+.58*p.y+.23*clock+.79*cos(p.y*.56-p.x*.27+clock*.128));
      shade*=.91+.14*cloud;
      diffuseColor.rgb*=tint*shade*(.51+.49*top)*(1.-.82*mask.r);
      float light=mask.g*mask.g*(.91+.075*sin(p.x*4.+clock*2.8));
      diffuseColor.rgb+=(.48+.52*top)*(
        windowLight*light+
        vec3(.0,.19,.22)*mask.b*mask.b*(.73+.18*sin(length(p)*22.-clock*3.)));
    `)
  }
  material.addEventListener('dispose',()=>baked.dispose())
  return {material,clock}
}

export function town(scene:T.Scene,district:District) {
  const {width:w,depth:d,id,blocks}=district
  const root=new T.Group()
  root.name='Town'
  scene.add(root)
  const night=id===3, garden=id===7
  const sun=new T.DirectionalLight(night?0x92dbff:garden?0xffefd2:0xffdab2,night?2.2:3.05)
  sun.position.set(w*.5+10,21,d*.5+9)
  sun.target.position.set(w*.5,0,d*.5)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:.5,far:58})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.mapSize.set(2048,2048)
  sun.shadow.normalBias=.027
  sun.shadow.bias=-.00023
  root.add(sun,sun.target,new T.HemisphereLight(night?0x91c9f7:0xfff3e4,night?0x235481:0x857396,night?1.39:1.53))
  let seed=35987+id
  const rand=()=> (seed=seed*16807%2147483647)/2147483647
  const paving=pavement(district)
  const floor=new T.Mesh(new T.PlaneGeometry(w,d),paving.material)
  floor.rotation.x=-PI/2
  floor.position.set(w/2,0,d/2)
  floor.receiveShadow=true
  root.add(floor)

  const gable=new T.Shape()
  gable.moveTo(-.5,0);gable.lineTo(.5,0);gable.lineTo(0,1);gable.closePath()
  const parts={
    box:new T.BoxGeometry(),
    post:new T.CylinderGeometry(.5,.5,1,12),
    basin:new T.CylinderGeometry(.5,.5,1,32),
    peak:new T.ConeGeometry(.5,1,8),
    ball:new T.SphereGeometry(.5,10,7),
    leaf:new T.DodecahedronGeometry(.5),
    roof:new T.ExtrudeGeometry(gable,{depth:1,bevelEnabled:false}).translate(0,0,-.5),
    rim:new T.TorusGeometry(.475,.025,6,36),
    pane:new T.BoxGeometry(),
    bulb:new T.SphereGeometry(.5,9,6),
  }
  const stone=new T.MeshLambertMaterial()
  const light=new T.MeshBasicMaterial()
  const player=new T.Vector2(-50,-50)
  // Cut away only the foreground geometry that would hide Pip. The stencil
  // follows the same view ray as the orthographic camera.
  for(const mat of [stone,light]){
    mat.onBeforeCompile=shader=>{
      shader.uniforms.walker={value:player}
      shader.vertexShader='varying vec3 townP;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        townP=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
      `)
      shader.fragmentShader='varying vec3 townP;uniform vec2 walker;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec3 offset=townP-vec3(walker.x,.82,walker.y);
        vec2 quay=abs(townP.xz-vec2(${(w/2).toFixed(1)},${(d/2).toFixed(1)}));
        float bridgeX=quay.x-${(w/2).toFixed(1)};
        if(offset.z>.31 && townP.y>.15) {
          vec3 projected=mat3(viewMatrix)*offset;
          // Limit the cutaway on the low railing to Pip's actual silhouette.
          float cut=bridgeX>-.32&&quay.y<2.65
            ? smoothstep(.5,.75,length(projected.xy*vec2(1.25,.81)))
            : smoothstep(.85,1.39,length(projected.xy));
          if(cut<fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.0058388))))) discard;
        }
        vec3 rough=floor(townP*37.);
        float fleck=fract(52.982*fract(dot(rough,vec3(.06711,.0058388,.0223))));
        float body=sin(4.*townP.x+townP.z*8.+townP.y*5.);
        diffuseColor.rgb*=.86+.14*fleck+.067*body;
        if(bridgeX>0. && abs(townP.y)<.04) {
          float seam=abs(mod(bridgeX+2.,4.)-2.);
          float pool=1.-smoothstep(.13,1.48,length(vec2(seam,quay.y-2.1)));
          float grain=sin(bridgeX*141.+sin(townP.z*4.+bridgeX*14.)+body);
          diffuseColor.rgb*=.95+.052*grain;
          diffuseColor.rgb+=vec3(.56,.215,.047)*pool*pool;
        }
      `)
    }
  }
  const dark=0x382738, oak=0x713d2e, honey=0xab6238, gold=0xf3ae51, ivory=0xffdf9c
  const iron=0x273543, copper=0x267176, blue=0x244756
  const slate=night?0x24415a:0x475365, brick=night?0x4d6e81:0x946b58
  const cap=night?0x96adb7:0xd1a47f, amber=night?0x80f6ff:0xffc861

  type Shape=keyof typeof parts
  const batches=new Map<Shape,{matrix:T.Matrix4,color:T.Color}[]>()
  const stamp=new T.Object3D()
  function add(shape:Shape,x:number,y:number,z:number,sx:number,sy:number,sz:number,tint:number,rz=0,ry=0,rx=0,frame?:T.Matrix4) {
    stamp.position.set(x,y,z)
    stamp.scale.set(sx,sy,sz)
    stamp.rotation.set(rx,ry,rz,'YXZ')
    stamp.updateMatrix()
    if(frame)stamp.matrix.premultiply(frame)
    if(!batches.has(shape))batches.set(shape,[])
    batches.get(shape)!.push({matrix:stamp.matrix.clone(),color:new T.Color(tint)})
  }
  function box(x:number,y:number,z:number,sx:number,sy:number,sz:number,tint:number,rz=0,ry=0,rx=0){
    add('box',x,y,z,sx,sy,sz,tint,rz,ry,rx)
  }
  function post(x:number,y:number,z:number,r:number,height:number,tint:number) {
    add('post',x,y,z,r,height,r,tint)
  }
  function build(){
    for(const [key,items] of batches){
      const lit=key==='pane'||key==='bulb'
      const batch=new T.InstancedMesh(parts[key],lit?light:stone,items.length)
      batch.castShadow=batch.receiveShadow=!lit
      items.forEach(({matrix,color},i)=>{batch.setMatrixAt(i,matrix);batch.setColorAt(i,color)})
      root.add(batch)
    }
    batches.clear()
  }
  const animate:((t:number)=>void)[]=[]
  const cleanup:(()=>void)[]=[]

  function lamp(x:number,z:number,h:number){
    post(x,h*.48,z,.103,h,iron)
    for(const y of [.15,h-.24,h+.28])post(x,y,z,.32,.095,gold)
    post(x,.17,z,.26,.34,slate)
    add('bulb',x,h,z,.44,.63,.44,amber)
    for(const dx of [-.17,.17])box(x+dx,h,z,.043,.53,.08,iron)
    add('peak',x,h+.41,z,.67,.27,.67,blue)
    add('ball',x,h+.59,z,.145,.145,.145,gold)
  }

  const trees:{x:number,z:number,leaves:number[]}[]=[]
  function tree(x:number,z:number,width:number,depth:number){
    const r=min(width,depth)*.5
    const leaves=night?[0x2a7892,0x329baf,0x6fcec5]:garden?[0xf28e9e,0xc74664,0xffc0a8]:
      rand()<.55?[0x306459,0x618754,0x95a95d]:[0xb6352a,0xd5542e,0xf39835]
    trees.push({x,z,leaves})
    add('basin',x,.127,z,r*1.8,.25,r*1.8,brick)
    add('basin',x,.253,z,r*1.57,.045,r*1.57,0x55392d)
    add('rim',x,.28,z,r*1.81,r*1.81,1.68,cap,0,0,PI*.5)
    post(x,1.08,z,.31,1.86,oak)
    for(const s of [-1,1])box(x+s*r*.22,1.54,z,.2,1.3,.2,oak,-s*.56)
    for(let i=0;i<28;i++){
      const a=i*2.4,ring=Math.sqrt(i/28)*r*1.25
      const radius=r*(.9+rand()*.61)
      const y=2.75-ring*.88+rand()*.51
      const u=x+sin(a)*ring,v=z+cos(a)*ring
      add('leaf',u,y,v,radius,radius*1.04,radius,leaves[i%3],a,a)
      if(i%2===0)add('leaf',x+cos(a)*r*.52,.33,z+sin(a)*r*.52,r*.43,.41,r*.38,0x467350,a)
      const drop=r*(1.1+rand()*2.41)
      add('leaf',x+sin(a)*drop,.023,z+cos(a)*drop,.157,.037,.084,leaves[i%3],0,a)
      for(let j=0;j<3;j++){
        const angle=j*2.094+a
        add('leaf',u+.25*cos(angle),y+radius*.432,v+.245*sin(angle),.133,.151,.154,garden?0xffedcf:leaves[2],angle)
      }
    }
  }

  function stall(x:number,z:number,w:number,d:number,index:number){
    const clockmaker=district.owl?.x===x
    const colors=clockmaker?[0x9d2434,ivory]:
      x===24.5?[0x125855,0x21877c]:z<6?(x<16?[0xd78228,ivory]:[0x35508a,0x607bc5]):
      x<16?[0x623465,0x984c87]:[0xcc5c32,ivory]
    const h=clockmaker?2.26:x===24.5?2.07:2.15+(index%3)*.14
    for(const side of [-1,1])for(const end of [-1,1]){
      const u=x+side*(w*.5-.12),v=z+end*(d*.5-.12)
      post(u,h*.5,v,.125,h,oak)
      post(u,h-.17,v,.19,.13,gold)
      add('bulb',u,h-.4,v,.21,.34,.21,amber)
    }
    box(x,.4,z,w-.08,.8,d-.11,oak)
    for(let i=0;i<10;i++)box(x-w*.45+w*i/10,.41,z,w*.098,.77,d-.025,i%2?honey:0x8b492d)
    for(const y of [.15,.83])box(x,y,z,w,.115,d,0x532c23)
    box(x,.904,z,w-.02,.055,d-.02,honey)
    // Pitched canvas, stitched valances, gilt beads at the ends of the ridge.
    const strips=clockmaker?9:x===24.5?11:z<6?7:13
    const reach=d*.5+(clockmaker?-.04:.22)
    const canvasWidth=clockmaker?w-.18:w+.42
    const rise=clockmaker?.57:x===24.5?.39:z<6?.78:.5
    const tilt=Math.atan2(rise,reach)
    const length=hypot(reach,rise)
    for(const side of [-1,1]){
      for(let i=0;i<strips;i++){
        const span=canvasWidth/strips
        const u=x+span*(i-(strips-1)*.5),color=colors[i%2]
        box(u,h+rise*.5,z+side*reach*.5,span+.003,.079,length,color,0,0,side*tilt)
        box(u+span*.47,h+rise*.5+.05,z+side*reach*.5,.025,.026,length,color===ivory?gold:dark,0,0,side*tilt)
        box(u,h+rise*.095+.047,z+side*reach*.905,span,.042,.065,gold,0,0,side*tilt)
        if(colors[1]!==ivory&&i%2){
          const y=h+rise*.25+.062,v=z+side*reach*.75
          add('ball',u,y,v,.153,.033,.206,ivory,0,0,side*tilt)
          for(const s of [-1,1])add('ball',u+s*.124,y,v,.069,.032,.066,gold)
        }
        box(u,h-.093,z+side*reach,span+.002,.21,.048,color)
        add('ball',u,h-.18,z+side*reach,span,.355,.075,color)
        add('ball',u,h-.356,z+side*reach,.066,.117,.07,gold)
      }
      const u=x+side*(canvasWidth*.5-.01)
      add('ball',u,h+rise+.01,z,.19,.19,.19,gold)
    }
    box(x,h+rise+.029,z,canvasWidth,.091,.091,gold)
    if(clockmaker)clock(x,h+rise*.54+.09,z+reach*.46,.81,tilt-PI/2)
    for(const side of [-1,1]){
      const edge=x+side*w*.462
      post(edge,h-.45,z+d*.5-.1,.055,.83,honey)
      add('bulb',edge,h-.727,z+d*.5-.1,.195,.292,.195,amber)
      for(const y of [.186,.718])box(edge,y,z,.055,.071,d-.003,gold)
    }
    const fruit=[0xf56237,0x88a83c,0xf6be40,0x9659a6]
    for(const side of [-1,1])for(let i=-1;i<=1;i++){
      const u=x+i*w*.305,v=z+side*d*.32
      box(u,.996,v,w*.283,.15,d*.31,0x542e24)
      if(clockmaker){
        if(i===0)clock(u,1.29,v,.48,-PI/4)
        else for(const offset of [-.29,0,.29]){
          const a=u+offset
          add('bulb',a,1.24,v,.23,.34,.23,i<0?0x42bbbc:amber)
          post(a,1.43,v,.063,.12,gold)
        }
        continue
      }
      for(let j=0;j<6;j++){
        const r=min(.226,w*.074)
        add('ball',u+(j%3-1)*r,1.13+rand()*.079,v+(j<3?-.1:.1),r,r*.95,r,fruit[(index+i+1)%4])
      }
    }
  }

  // Both the chapel and the clockmaker display the same stopped hour.
  function clock(x:number,y:number,z:number,size:number,tilt=0){
    const face=new T.Matrix4().makeRotationX(tilt).setPosition(x,y,z)
    add('basin',0,0,0,size,.11,size,dark,0,0,PI/2,face)
    add('basin',0,0,.062,size*.92,.038,size*.92,ivory,0,0,PI/2,face)
    for(const scale of [.96,.71])add('rim',0,0,.091,size*scale,size*scale,.82,gold,0,0,0,face)
    for(let i=0;i<12;i++){
      const a=i*tau/12
      add('box',sin(a)*size*.394,cos(a)*size*.394,.091,.035,.084*size,.027,dark,-a,0,0,face)
    }
    for(const [a,r] of [[-.91,.26],[.97,.39]]){
      add('box',sin(a)*r*size/2,cos(a)*r*size/2,.13,.061,r*size,.039,iron,-a,0,0,face)
    }
    add('ball',0,0,.149,.145,.145,.145,gold,0,0,0,face)
  }

  function house(b:District['blocks'][number],index:number){
    const {x,z,w,d,kind}=b
    const chapel=kind==='chapel',bakery=kind==='bakery'
    const h=chapel?3.84:bakery?2.69:2.46+rand()*.86
    const hi=chapel?2.54:w*(.29+rand()*.1)
    const wall=night?0x437285:bakery?0xf8c078:[0xddab74,0xb9714e,0xf3c781][index%3]
    const r=night?[0x125474,0x236683]:chapel?[0x276062,0x308580]:garden?[0x596c54,0x739156]:
      (index+id)%3?[0x96372a,0xc75133]:[0x2f5962,0x367582]
    const timber=night?blue:oak
    const front=z+d*.5
    box(x,h*.5,z,w,h,d,wall)
    for(const [y,c] of [[.14,brick],[.39,cap],[h-.21,timber],[h-.012,dark]])box(x,y,z,w+.136,.154,d+.137,c)
    for(const side of [-1,1]){
      const edge=x+side*(w*.5-.065)
      for(const end of [-1,1])box(edge,h*.5,z+end*(d*.5-.05),.217,h,.228,timber)
      for(const step of [-1,0,1]){
        const v=z+step*d*.281
        box(edge+side*.11,h*.55,v,.116,1.17,d*.202,dark)
        add('pane',edge+side*.177,h*.55,v,.041,1.031,d*.166,amber)
        box(edge+side*.203,h*.55,v,.035,1.061,.067,timber)
        box(edge+side*.213,h*.585,v,.043,.069,d*.184,timber)
      }
      const u=x+side*w*.299
      box(u,1.41,front+.044,w*.197,1.27,.1,iron)
      add('pane',u,1.41,front+.108,w*.169,1.094,.059,amber)
      box(u,1.41,front+.152,.076,1.192,.083,timber)
      box(u,1.56,front+.157,w*.179,.07,.076,timber)
      box(u,.793,front+.172,w*.236,.117,.336,brick)
      for(const dx of [-1,1])box(u+dx*w*.117,h*.5,front+.056,.112,h,.168,timber)
      for(let i=0;i<4;i++){
        const xx=u+w*(i-1.5)*.046
        add('leaf',xx,.907,front+.207,.249,.244,.23,0x467044,i)
        add('ball',xx,.997,front+.241,.13,.12,.13,i%2?0xf2403e:ivory)
      }
    }
    const door=min(w*.254,1.34)
    box(x,1.06,front+.07,door,2.12,.155,dark)
    for(let j=0;j<5;j++)box(x+(j-2)*door*.165,.997,front+.153,door*.153,1.86,.079,j%2?oak:honey)
    for(const y of [.28,1.59])box(x,y,front+.217,door*.813,.1,.051,iron)
    add('ball',x+door*.277,.945,front+.277,.159,.159,.16,gold)
    add('roof',x,h,z,w,hi,d,wall)
    const rows=ceil(hi*4.25)
    for(const side of [-1,1]){
      const span=w*.5+.24
      const len=hypot(span,hi+.19)
      const a=-side*Math.atan2(hi+.19,span)
      box(x+side*span*.5,h+hi*.5-.072,z,len,.174,d+.531,dark,a)
      for(let j=0;j<rows;j++){
        const q=(j+.5)/rows
        const u=x+side*q*span,y=h+hi+.041-(hi+.19)*q
        const tiles=ceil((d+.45)/.51)
        const tile=(d+.473)/tiles
        for(let k=0;k<=tiles;k++){
          const start=max(0,k-(j%2)*.5),end=min(tiles,k+1-(j%2)*.5)
          if(start>=end)continue
          const v=z+tile*((start+end)/2-tiles*.5)
          const noise=rand()
          box(u,y+.029*noise,v,len/rows+.036,.152,tile*(end-start)-.014,r[noise>.42?1:0],a)
        }
        box(u+side*span*.484/rows,y-(hi+.19)*.47/rows+.076,z,.059,.062,d+.491,r[0],a)
      }
      box(x+side*span*.5,h+hi*.5-.035,front+.278,len,.132,.093,honey,a)
      box(x+side*span,h-.17,z,.105,.202,d+.65,oak)
      box(x+side*w*.233,h+.41,front+.051,.113,.932,.122,timber,-side*.79)
    }
    box(x,h+hi+.119,z,.196,.163,d+.726,r[1])
    if(chapel){
      const reach=w*.45
      const y=h+hi*.61
      box(x,y-1,front-.48,reach,3.71,1.73,slate)
      for(const dy of [-.83,.846]){
        box(x,y+dy,front-.48,reach+.154,.133,1.874,cap)
        box(x,y+dy-.083,front-.48,reach+.186,.053,1.897,gold)
      }
      clock(x,y,front+.419,min(1.56,reach*.859))
      add('peak',x,y+1.694,front-.48,reach*1.36,1.58,2.41,copper)
      post(x,y+2.52,front-.48,.061,.54,iron)
      add('ball',x,y+2.797,front-.48,.275,.275,.275,gold)
    }else{
      const u=x-w*.267,v=z-d*.24
      box(u,h+hi*.63,v,.495,1.58,.603,brick)
      box(u,h+hi*.63+.78,v,.68,.157,.727,cap)
      box(u,h+hi*.63+.867,v,.362,.039,.423,dark)
      add('rim',x,h+hi*.349,front+.093,.668,.668,1.4,oak)
      add('basin',x,h+hi*.349,front+.066,.617,.051,.617,blue,0,0,PI/2)
      box(x,h+hi*.349,front+.116,.063,.61,.043,gold)
      box(x,h+hi*.349,front+.116,.617,.059,.047,gold)
    }
    if(bakery){
      for(let k=-5;k<=5;k++){
        const u=x+k*w*.095
        const color=k%2?ivory:0xb52a32
        box(u,h-.402,front+.409,w*.096,.076,.926,color,0,0,.38)
        add('ball',u,h-.666,front+.832,w*.096,.319,.074,color)
      }
    }
  }

  // The water jets follow a ballistic arc. Animated beads move along those
  // same curves, breaking up into glints as they reach the lower bowl.
  function fountain(x:number,z:number,r:number){
    // Inlaid compass rose that marks the crossing from every approach.
    for(const [size,y,col] of [[3.02,.008,blue],[2.88,.016,cap],[2.78,.024,slate],[2.29,.032,copper]]){
      add('basin',x,y,z,size*2,.01,size*2,col)
    }
    for(let i=0;i<32;i++){
      const a=tau*i/32
      const u=sin(a),v=cos(a)
      box(x+u*2.57,.039,z+v*2.57,.066,.015,i%4?.226:.398,i%4?cap:gold,0,a)
      if(i%4===0){
        box(x+u*2.255,.049,z+v*2.255,.214,.027,.214,ivory,0,a+PI/4)
      }
    }
    for(const [y,s,h,col] of [[.082,2.03,.163,slate],[.226,1.94,.188,cap],[.41,1.839,.25,brick],[.554,1.77,.063,0x2097a6]]){
      add('basin',x,y,z,r*s,h,r*s,col)
    }
    for(const [y,s,c] of [[.45,1.967,gold],[.593,1.913,cap],[.604,1.75,0x53d6d6],[1.49,.76,gold]]){
      add('rim',x,y,z,r*s,r*s,1.94,c,0,0,PI/2)
    }
    post(x,1.014,z,r*.285,1.031,slate)
    for(const y of [.637,.83,1.34])post(x,y,z,r*.411,.093,gold)
    add('basin',x,1.46,z,r*.71,.15,r*.71,copper)
    add('basin',x,1.563,z,r*.66,.069,r*.66,0x60ecf0)
    post(x,1.79,z,.197,.55,slate)
    add('ball',x,2.105,z,.623,.623,.623,gold)
    add('rim',x,2.117,z,.949,.949,1.13,ivory,0,.23,.35)
    const splash=new T.InstancedMesh(parts.bulb,new T.MeshBasicMaterial({color:0xacffff}),8*9)
    splash.frustumCulled=false
    root.add(splash)
    cleanup.push(()=>splash.material.dispose())
    animate.push(t=>{
      for(let j=0;j<8;j++){
        const a=j*PI/4
        for(let k=0;k<9;k++){
          const f=(k/9+t*1.45)%1
          const dist=r*(.293+.389*f)
          const y=1.554+.81*f-1.793*f*f
          stamp.position.set(x+sin(a)*dist,y,z+cos(a)*dist)
          stamp.rotation.set(0,0,0)
          stamp.scale.set(.071,.081+f*f*.185,.071)
          stamp.updateMatrix()
          splash.setMatrixAt(j*9+k,stamp.matrix)
        }
      }
      splash.instanceMatrix.needsUpdate=true
    })
    const glow=new T.PointLight(0x40f6ff,2.74,5)
    glow.position.set(x,1.71,z)
    root.add(glow)
  }

  // Canal and quay form a visible boundary, with a bridge at either gate.
  const canal=new T.Mesh(new T.PlaneGeometry(w+100,d+100),new T.MeshBasicMaterial({color:night?0x102b44:0x256171}))
  const tide={value:0}
  canal.material.onBeforeCompile=shader=>{
    shader.uniforms.tide=tide
    shader.vertexShader='varying vec2 pool;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      pool=position.xy;
    `)
    shader.fragmentShader='uniform float tide;varying vec2 pool;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=pool;
      float a=sin(p.x*3.1+p.y*8.9+tide*1.3);
      float b=sin(p.y*13.+p.x*1.4-tide*.8+a*.75);
      float shimmer=sin(p.y*46.+p.x*.94+b*3.-tide*1.45);
      float sparkle=smoothstep(2.06,3.,a+b+shimmer);
      diffuseColor.rgb*=.94+.13*a+.08*b+.057*shimmer;
      diffuseColor.rgb+=vec3(.29,.58,.58)*sparkle;
      // The raised span casts its shadow toward the far bank. Golden
      // reflections break into streaks under the low lanterns.
      float bank=abs(p.x)-${(w/2).toFixed(1)};
      float shade=1.-smoothstep(1.93,2.37,abs(p.y-.74)+.032*b);
      diffuseColor.rgb*=1.-.57*shade;
      float glint=abs(mod(bank+2.+.15*b,4.)-2.);
      float halo=(1.-smoothstep(.05,1.,glint))*(1.-smoothstep(.1,1.52,abs(abs(p.y)-2.14)));
      diffuseColor.rgb+=vec3(.77,.32,.082)*halo*(.13+.45*smoothstep(.81,1.,shimmer));
    `)
  }
  animate.push(t=>{tide.value=t})
  canal.rotation.x=-PI/2
  canal.position.set(w*.5,-1.74,d*.5)
  root.add(canal)
  cleanup.push(()=>{canal.material.dispose();canal.geometry.dispose()})
  box(w/2,-1.06,d/2,w,2.08,d,slate)
  function bridge(x:number,sign:number){
    const z=d/2, at=(distance:number)=>x+sign*distance
    // Keep the arch beneath the road. Only the far parapet carries a
    // high lantern so the walking lane stays open in the overhead view.
    box(at(4),-.17,z,8,.224,4.28,dark)
    const timbers=[0xa86340,0xb4724d,0x98583b,0xae6741,0x99553a]
    for(let i=0;i<24;i++){
      const u=at((i+.5)/3)
      box(u,-.043,z,.322,.082,4.18,timbers[(i*3)%timbers.length])
      for(const side of [-1,1])post(u,.002,z+side*1.52,.055,.009,iron)
    }
    box(at(.074),.004,z,.148,.013,4.1,iron)
    box(at(.074),.012,z,.031,.007,4,gold)
    for(const side of [-1,1]){
      const v=z+side*2.1
      box(at(4),-.29,v,8,.24,.21,blue)
      box(at(4),-.227,v+side*.11,8,.038,.026,gold)
      box(at(4),.037,v,8,.104,.23,iron)
      box(at(4),.58,v,8,.106,.14,copper)
      box(at(4),.644,v,8,.035,.073,gold)
      box(at(4),.004,z+side*1.79,8,.018,.17,oak)
      box(at(4),.016,z+side*1.79,8,.009,.034,gold)
      for(let bay=0;bay<8;bay+=4){
        for(let k=0;k<12;k++){
          const t=(k+.5)/12
          const y=-.43-1.1*(2*t-1)**2
          const slope=sign*1.1*(1-2*t)
          box(at(bay+t*4),y,v,hypot(1,slope)*.35,.245,.29,k%2?slate:brick,Math.atan(slope))
        }
      }
      for(let j=0;j<=8;j++){
        const u=at(j)
        if(j%4===0){
          box(u,-.82,v,.52,2.12,.6,slate)
          for(const y of [-1.15,-.47,.15])box(u,y,v,.59,.105,.66,cap)
          const h=j===0&&side<0?1.85:.79
          post(u,h/2,v,.275,h,blue)
          for(const y of [.32,h-.16])post(u,y,v,.416,.073,gold)
          add('bulb',u,h+.038,v,.391,.449,.391,0xffd778)
          post(u,h+.23,v,.444,.055,gold)
          add('peak',u,h+.39,v,.568,.286,.568,copper)
          add('ball',u,h+.55,v,.142,.142,.142,gold)
        }else{
          post(u,.36,v,.116,.72,blue)
          post(u,.65,v,.178,.086,gold)
          add('ball',u,.726,v,.145,.145,.145,ivory)
        }
        if(j<8)for(const q of [-1,1]){
          box(at(j+.5),.318,v,.98,.05,.071,blue,q*.47)
        }
      }
    }
    // Flush brass and enamel arrows point away from the square on either bank.
    for(const center of [1.35,3.64,5.93]){
      for(const side of [-1,1]){
        const angle=-sign*side*.62
        box(at(center),.006,z+side*.204,.094,.014,.59,iron,0,angle)
        add('pane',at(center),.016,z+side*.204,.052,.008,.52,0xffda84,0,angle)
      }
      box(at(center-.31),.009,z,.145,.018,.145,gold,0,PI/4)
    }
  }
  bridge(0,-1)
  bridge(w,1)
  for(const z of [0,d]){
    box(w/2,.27,z,w,.56,.39,brick)
    box(w/2,.587,z,w,.088,.5,cap)
    for(let i=0;i<=w;i+=2){
      box(i,-.51,z,.51,2.71,.64,slate)
      box(i,.844,z,.601,.119,.731,cap)
      if(i%8===0)lamp(i,z,1.86)
      else add('ball',i,.992,z,.277,.239,.277,gold)
    }
  }
  for(const x of [0,w])for(const side of [-1,1]){
    const length=d/2-2.39
    const z=d/2+side*(2.39+length/2)
    box(x,.31,z,.37,.62,length,brick)
    box(x,.66,z,.52,.135,length,cap)
  }
  for(const [i,b] of blocks.entries()){
    const {x,z,w,d}=b
    if(b.kind==='tree')tree(x,z,w,d)
    else if(b.kind==='stall')stall(x,z,w,d,i)
    else if(b.kind==='fountain')fountain(x,z,min(w,d)*.5)
    else house(b,i)
  }

  build()
  // A single moving batch for the whole district. Each leaf starts in
  // its own tree, flutters toward the street, then settles on the paving.
  const drift=trees.flatMap(({x,z,leaves})=>Array.from({length:garden?9:5},()=>({
    x:x+rand()*1.15-.575,z:z+rand()-.5,tint:leaves[rand()<.5?1:2],
    phase:rand(),rate:.103+rand()*.071,dx:1.2+rand()*3.4,dz:(d/2-z)*(.34+rand()*.45)
  })))
  const litter=new T.InstancedMesh(parts.leaf,stone,drift.length)
  litter.instanceMatrix.setUsage(T.DynamicDrawUsage)
  litter.frustumCulled=false
  litter.castShadow=true
  drift.forEach(({tint},i)=>litter.setColorAt(i,new T.Color(tint)))
  root.add(litter)
  animate.push(t=>{
    if(!litter.visible)return
    for(const [i,{x,z,phase,rate,dx,dz}] of drift.entries()){
      const f=(t*rate+phase)%1
      const size=min(1,f*12,(1-f)*9)
      const flutter=sin(4.5*t+phase*tau)
      const y=max(0,2.7-3.2*f+.092*flutter)
      stamp.position.set(x+dx*f+.31*sin(t*2+phase*tau),.033+y,z+dz*f+.12*flutter)
      stamp.rotation.set(min(y,1)*flutter*1.2,.53*t+i,min(y,1)*.64)
      stamp.scale.set(.16*size,.033*size,.095*size)
      stamp.updateMatrix()
      litter.setMatrixAt(i,stamp.matrix)
    }
    litter.instanceMatrix.needsUpdate=true
  })
  function update(t:number,motion:boolean,x:number,z:number) {
    player.set(x,z)
    litter.visible=motion
    paving.clock.value=motion?t:0
    for(const fn of animate)fn(motion?t:0)
  }
  function dispose(){
    scene.remove(root)
    root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()})
    for(const fn of cleanup)fn()
    sun.shadow.dispose()
    floor.geometry.dispose();floor.material.dispose()
    stone.dispose();light.dispose()
    for(const geometry of Object.values(parts))geometry.dispose()
  }
  return {update,dispose}
}
