import { belfries } from './belfries'
import { distance } from './distance'
import { tunnel } from './tunnels'
import { town as buildTown } from './town'
import { districtNames, stairs } from './district'
import { clockshop } from './clockshop'
import { roofs } from './roofs'
import { canal } from './water'
import { orchard } from './orchard'
import { loadPost, letterPost } from './letters'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createPip } from './pip'
import { character } from './cast'
import { crow } from './crow'
import { warden } from './warden'
import { atmosphere } from './air'
import type { Game, Frame } from './game'
import { preferences } from './settings'

const W = 64/3, H = 12
const {sin,cos,min,max,abs} = Math
const {clamp,damp} = T.MathUtils
const imageCache = new Map<string,Promise<T.Texture>>()
const plane = new T.PlaneGeometry()
const loader = new T.TextureLoader()
const hero = new GLTFLoader().loadAsync('/models/pip.glb')
const sunday = new GLTFLoader().loadAsync('/models/sunday.glb')
const portalModel = new GLTFLoader().loadAsync('/models/portal.glb')
const lampModel = new GLTFLoader().loadAsync('/models/lamp.glb')
function texture(key:string){
  if(!imageCache.has(key)) imageCache.set(key,loader.loadAsync('/scene/'+key+'.webp').then(t=>{
    t.colorSpace=T.SRGBColorSpace
    t.anisotropy=4
    return t
  }).catch(e=>{imageCache.delete(key); throw e}))
  return imageCache.get(key)!
}

function paintedTexture(draw:(c:CanvasRenderingContext2D)=>void) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  draw(canvas.getContext('2d')!)
  const t=new T.CanvasTexture(canvas)
  t.colorSpace=T.SRGBColorSpace
  return t
}
const radial=paintedTexture(c=>{
  const g=c.createRadialGradient(128,128,2,128,128,127)
  for(const [r,a] of [[0,1],[.16,.65],[.48,.16],[1,0]]) g.addColorStop(r,'rgba(255,255,255,'+a+')')
  c.fillStyle=g;c.fillRect(0,0,256,256)
})
const slash=paintedTexture(c=>{
  const g=c.createLinearGradient(100,0,100,252)
  g.addColorStop(0,'#ffed8200');g.addColorStop(.44,'#fffbdb');g.addColorStop(.62,'white');g.addColorStop(1,'#fabc3860')
  c.fillStyle=g; c.beginPath();c.moveTo(24,4);c.bezierCurveTo(290,12,338,206,32,252);c.bezierCurveTo(271,195,267,43,24,4);c.fill()
})
const ring=paintedTexture(c=>{
  c.lineWidth=7;c.strokeStyle='white'
  c.beginPath();c.arc(128,128,115,0,Math.PI*2);c.stroke()
})

export class View {
  renderer:T.WebGLRenderer
  scene = new T.Scene()
  camera = new T.OrthographicCamera(-W/2,W/2,H/2,-H/2,.1,100)
  private beforeDraw:((t:number,dt:number,x:number,y:number)=>void)[]=[]
  private cleanup:(()=>void)[]=[]
  private art:Record<string,T.Texture>={radial,slash,ring}
  private game!:Game
  private time=0
  private cx=W/2
  private cy=2.55
  private level=0
  private look=0
  private resize:ResizeObserver

  constructor(parent:HTMLElement){
    const r=this.renderer=new T.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'})
    r.shadowMap.enabled=true
    r.shadowMap.type=T.PCFShadowMap
    r.setClearColor(0x082331)
    parent.replaceChildren(r.domElement)
    const size=()=>{
      const width=min(3840,Math.round(parent.clientWidth*devicePixelRatio))
      r.setSize(width,Math.round(width*9/16),false)
    }
    size()
    this.resize=new ResizeObserver(size)
    this.resize.observe(parent)
  }

  private clean(){
    for(const fn of this.cleanup) fn()
    this.cleanup=[]
    this.beforeDraw=[]
    this.scene.clear()
  }

  dispose(){
    this.clean()
    this.resize.disconnect()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  async load(game:Game){
    const {room}=game
    this.look=0
    this.camera.rotation.set(0,0,0)
    if(game.town){
      const [model,post]=await Promise.all([hero,loadPost()])
      this.clean()
      this.game=game
      this.street(model.scene,post)
      this.draw(0)
      return
    }
    const deep=room.scene==='below'||room.scene==='springs'
    const backdrop=game.data.room===2?'aqueduct':game.data.room===5?'pendulum':room.scene
    const keys=[backdrop,'gear','swallow','watch','crystal','plant','wall',
      'deep-wall','chimney','parapet','corbel','brass',
      ...(room.door||room.gate?['gatehouse','cavern']:[]),
      ...(room.owl?['lamp','chest','vial']:[]),
      ...(game.data.room===9?['cake']:[]), ...(deep?['deep-plant']:[])]
    const [model,imgs,bell,arch,lamp,post]=await Promise.all([hero,Promise.all(keys.map(texture)),sunday,portalModel,lampModel,
      room.notes.length&&game.data.room!==8?loadPost():undefined])
    this.clean()
    keys.forEach((key,i)=>this.art[key]=imgs[i])
    this.game=game
    const p=game.player
    this.cx=this.cameraX()
    this.cy=2.55
    this.level=p.y
    this.landscape(deep,backdrop)
    const vista=distance(this.scene,game,bell.scene)
    this.beforeDraw.push((t,_,x,y)=>vista.update(t,x,y,preferences.motion))
    this.cleanup.push(vista.dispose)
    const town=belfries(this.scene,game,this.art)
    this.beforeDraw.push((t,_,x,y)=>town.update(t,x,y,preferences.motion))
    this.cleanup.push(town.dispose)
    this.surfaces(deep,lamp.scene)
    if(game.data.room===8){
      const tree=orchard(this.scene,this.art)
      this.beforeDraw.push(t=>tree.update(t,preferences.motion))
      this.cleanup.push(tree.dispose)
    }
    if(room.owl||game.data.room===9)this.stall()
    if(deep){
      const water=canal(this.scene,room.width)
      this.beforeDraw.push((t,_,__,y)=>water.update(preferences.motion?t:0,p,y))
      this.cleanup.push(water.dispose)
    }
    this.cast(model.scene,post,arch.scene)
    this.encounters()
    const air=atmosphere(this.scene,game)
    this.beforeDraw.push((t,dt,x,y)=>air.update(t,dt,x,y,!preferences.motion,preferences.flash))
    this.cleanup.push(air.dispose)
    this.draw(0)
  }

  private street(model:T.Group,post:T.Group){
    const game=this.game, town=game.town!, pos=game.data.street!
    const district=buildTown(this.scene,town)
    const pip=createPip(model.clone()), owl=character('owl')
    const letter=letterPost(post,26,0,false)
    letter.root.position.z=7
    owl.root.position.set(7.5,0,9.27)
    this.scene.add(pip.root,owl.root,letter.root)
    this.cleanup.push(district.dispose,pip.dispose,owl.dispose)
    const shadow=this.artPlane('radial',0,.025,0,2.05,1.18,.78,0x1e1322)
    shadow.rotation.x=-Math.PI/2
    const wake=this.halo(16,.045,11,8,0x3ffbff,.36)
    wake.rotation.x=-Math.PI/2
    this.cx=clamp(pos.x,7,town.width-7)
    this.cy=clamp(pos.z,5,town.depth-5)
    this.beforeDraw.push((t,dt)=>{
      const {x,z,heading}=pos
      district.update(t,preferences.motion,x,z)
      pip.root.position.set(x,0,z)
      pip.pose(t,game.walkingSpeed,0,true,0,1,0,0,preferences.motion,heading)
      shadow.position.set(x,.025,z)
      owl.update(t,x-7.5,Math.hypot(x-7.5,z-9)<2.5,preferences.motion)
      letter.update?.(dt,1-T.MathUtils.smoothstep(Math.hypot(x-26,z-7),1,3),preferences.motion)
      wake.visible=!!game.data.fountains?.includes(town.id)
    })
  }

  private artPlane(key:string,x:number,y:number,z:number,w:number,h:number,opacity=1,color=0xffffff){
    const options={map:this.art[key],color,opacity,transparent:true,depthWrite:opacity===1,alphaTest:.015,side:T.DoubleSide,forceSinglePass:true}
    const solid=z>=-2.1&&z<1&&!['radial','slash','gear','crystal','ring'].includes(key)
    const mat=solid?new T.MeshLambertMaterial({...options,emissiveMap:options.map,emissive:0x80869b}):new T.MeshBasicMaterial(options)
    const obj=new T.Mesh(plane,mat)
    obj.receiveShadow=solid
    obj.position.set(x,y,z);obj.scale.set(w,h,1)
    this.scene.add(obj)
    this.cleanup.push(()=>mat.dispose())
    return obj
  }

  private halo(x:number,y:number,z:number,d:number,color:number,opacity:number){
    const o=this.artPlane('radial',x,y,z,d,d,opacity,color)
    o.material.blending=T.AdditiveBlending
    return o
  }

  // Anchor in camera space, then travel just a fraction of each axis with Pip.
  private layer(o:T.Object3D,rate:number,lift=rate*.45) {
    const {x,y}=o.position
    this.beforeDraw.push((_t,_dt,cx,cy)=>{
      o.position.x=x+(cx-W/2)*(1-rate)
      o.position.y=y+(cy-2.55)*(1-lift)
    })
    return o
  }

  private landscape(deep:boolean,backdrop:string){
    const {room,data}=this.game
    const boss=room.scene==='boss', market=room.scene==='market', garden=room.scene==='garden'
    const world=this.artPlane(backdrop,11.55,2.88,-20,27.5,13.75)
    world.material.transparent=false
    const clock={value:0}
    world.material.onBeforeCompile=shader=>{
      shader.uniforms.uClock=clock
      shader.fragmentShader='uniform float uClock;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 q=vMapUv;
        float water=${deep?'1.':'0.'}*(1.-smoothstep(.1,.26,q.y));
        float ripple=sin(q.y*245.+uClock*1.45+sin(q.x*40.))+sin(q.y*83.-uClock*1.7);
        q.x+=.0025*ripple*water;
        vec3 paint=texture2D(map,q,-0.35).rgb;
        float luminance=dot(paint,vec3(.21,.71,.08));
        paint=mix(paint,vec3(luminance),.14);
        vec3 air=${deep?'vec3(.025,.20,.28)':boss?'vec3(.12,.049,.05)':'vec3(.23,.40,.48)'};
        paint=mix(paint,air,.07+.17*(1.-smoothstep(.1,.64,q.y)));

        float caustic=pow(max(0.,sin(380.*q.y+11.*sin(q.x*8.+uClock*.4)+ripple)),8.);
        paint+=vec3(.06,.35,.34)*caustic*water;
        float haze=1.-smoothstep(.02,.60,q.y);
        paint=mix(paint,vec3(.027,.145,.177),haze*${boss?'.15':'.44'});
        diffuseColor.rgb*=paint*(1.-.42*pow(length(q-.5),2.));
      `)
    }
    world.material.customProgramCacheKey=()=>room.scene
    if(boss)world.position.x=W/2
    this.layer(world,.074,.065)
    this.beforeDraw.push(t=>{clock.value=preferences.motion?t:0})
    const skyTint=deep?0x77dbff:0xffdfa4
    const light=new T.DirectionalLight(deep?0x90e1ff:boss?0xffad65:0xffe2bb,deep?2.35:boss?2.7:3.25)
    light.castShadow=true
    const cam=light.shadow.camera
    Object.assign(cam,{left:-15,right:15,top:13,bottom:-13,near:.5,far:52})
    cam.updateProjectionMatrix()
    light.shadow.mapSize.set(2048,1024)
    light.shadow.bias=-.00035
    light.shadow.normalBias=.018
    this.scene.add(light,light.target,new T.HemisphereLight(deep?0x9fdbff:0xfff5ec,deep?0x436c91:0x7979a1,deep?1.33:1.51))
    this.cleanup.push(()=>light.shadow.dispose())
    this.beforeDraw.push((t,__,x)=>{
      // Keep shadow texels stable as the camera eases between roofs.
      const anchor=Math.round(x*2)*.5
      light.position.set(anchor+(deep?-11:12),18,8)
      light.target.position.set(anchor,4,0)
      // A drifting cloud dims the key and leaves local sources intact.
      const passing=preferences.motion?T.MathUtils.smoothstep(sin(.34*t+data.room),-.18,.97):0
      light.intensity=deep?2.35-.38*passing:boss?2.7:3.25-1.09*passing
    })
    const leaves=deep?'deep-plant':'plant'
    if(!boss)for(const [depth,speed] of [[-12,.32],[-6.1,.53]]){
      for(let i=0;i<5;i++){
        const mist=this.artPlane('radial',i*10,.3,depth,22,9,deep?.43:.52,deep?0x256381:0x8fcade)
        this.layer(mist,speed)
        this.beforeDraw.push(t=>{if(preferences.motion)mist.position.x+=sin(t*.15+i)*1.4})
      }
    }
    if(!garden&&!market)for(let i=0;i<(boss?2:4);i++){
      const x=i*15.2-2.6
      const y=boss?1.15:-2.7
      const gear=this.artPlane('gear',boss?i*22:x+2,y,-5.5,6.9,6.9,1,boss?0x603528:0x4f524e)
      this.layer(gear,.68)
      this.beforeDraw.push(t=>{if(preferences.motion)gear.rotation.z=t*(i%2?-.16:.13)})
    }
    const sun=this.halo(deep?4:15.8,7.4,-4.5,11,skyTint,.23)
    this.layer(sun,.09)
    if(boss)return
    // Near eaves stay at the margins of the frame even on tall climbs.
    for(let i=-1;i<room.width/10+2;i++){
      const x=i*11.8-1.7
      for(const bottom of [false,true]){
        const y=bottom?-4.5:10.44
        const o=this.artPlane(leaves,x+(bottom?0:i%2?6.1:.8),y, bottom?4:3, i%2?-6:6,bottom?4.3:-5,.96,bottom?0x383347:deep?0x52768f:0x85525e)
        this.layer(o,bottom?1.34:1.17,.025)
        o.renderOrder=3
        this.beforeDraw.push(t=>{
          o.rotation.z=(i%2?1:-1)*(.23+(preferences.motion?.04*sin(i+t):0))
          const p=this.game.player
          o.material.opacity=.08+.9*clamp((Math.hypot(o.position.x-p.x,o.position.y-p.y-1)-2.9)/1.3,0,1)
        })
      }
    }
  }

  private surfaces(deep:boolean,lampModel:T.Group){
    const {room,player:p,data}=this.game
    this.cleanup.push(roofs(this.scene,this.game,this.art,deep))
    const garden=room.scene==='garden', boss=room.scene==='boss'
    const machine=boss||data.room===5||data.room===9
    const leaves=deep?'deep-plant':'plant'
    if(districtNames[data.room])this.stairwell()
    const fixture=(x:number,y:number,z:number,blue=false)=>{
      const color=blue?0x57f9fc:0xffa02b
      const glow=this.halo(x,y,z,blue?2.55:3.3,color,.6)
      const core=this.halo(x,y,z+.01,blue?.63:.95,blue?0xbaffff:0xffe69b,.9)
      const light=new T.PointLight(color,6,5.8,1.68)
      light.position.set(x,y,.96)
      this.scene.add(light)
      this.beforeDraw.push(t=>{
        const flame=preferences.motion?sin(3.7*t+x)*.07+sin(7.45*t+y)*.04:0
        glow.material.opacity=.47+flame
        core.material.opacity=.74+flame
        light.intensity=(blue?6:8)*(1+flame)
      })
    }
    for(const [i,s] of room.platforms.entries()){
      const left=i? s.x : -6
      const width=s.x+s.w-left
      const n=Math.max(1,Math.round(width/4.9))
      const w=width/n
      for(let j=0;j<n;j++){
        const x=left+w*(j+.5)
        const key=machine?'brass':deep||garden?'corbel':'parapet'
        const h=clamp(w*.26,.79,1.61)
        const apron=this.artPlane(key,x,s.y-.092-h*.5,.82,w+.034,h,1,deep?0xb4e0ff:0xe4c4a5)
        apron.receiveShadow=true
        // A lit room behind a sill, a banner over the next blind arch.
        const bay=i+j+data.room
        if(!deep&&bay%3!==1){
          const lamp=this.halo(x,s.y-.11-Math.min(w*.9,4.6)*.5,.59,w*.67,0xff8c18,.4)
          this.beforeDraw.push(t=>{
            lamp.material.opacity=preferences.motion?.31+.14*sin(t*.79+bay*137)+.034*cos(t*5+x):.36
          })
        }else if(!deep&&!garden&&bay%2){
          this.banner(x,s.y-.49)
        }else if(deep&&!machine&&bay%3===1){
          this.artPlane('crystal',x,s.y-1.72,.74,.39,.83)
          this.halo(x,s.y-1.72,.8,2.63,0x4ef3ff,.39)
        }
        if(machine)this.halo(x+w*.303,s.y-.085-h*.78,.89,1.4,0xff9919,.53)
      }
      if(boss)continue
      const free=(x:number)=>!room.door||abs(room.door[0]-x)>2
      if(s.w>3&&free(s.x+.38)){
        const plant=this.artPlane(leaves,s.x+.45,s.y+.22,-1.9,-1.83,1.46,1,deep?0x97c4ea:0xc58e8f)
        this.beforeDraw.push(t=>{
          if(preferences.motion)plant.rotation.z=.057*sin(t*1.6+i)+.18*clamp(2-abs(s.x-p.x),0,1)
        })
      }
      if(!i&&!garden&&!deep){
        this.artPlane('chimney',-1.06,.98,-2.05,4.34,4.6)
        for(let k=0;k<5;k++){
          const puff=this.artPlane('radial',-.73,3.25,-2.3,1,1,.29,0xffe7c8)
          this.beforeDraw.push(t=>{
            const age=((preferences.motion?t*.26:0)+k*.2)%1
            puff.position.set(-.82-age*(1.2+.33*sin(t*1.4+age)) ,3.11+age*3.6,-2.3)
            puff.scale.setScalar(.52+age*2.74)
            puff.material.opacity=.4*(1-age)
          })
        }
      }
      if(s.w>3.9&&i%2===0&&free(s.x+1.3)&&room.notes.every(([x,y])=>abs(y-s.y)>3.9||x<s.x-.6||x>s.x+3.1)){
        const x=s.x+(i===0&&districtNames[data.room]?-.15:i===0?.72:.84)
        if(deep){
          this.artPlane('crystal',x,s.y+.67,-1.1,.88,1.77,1,0xbde7ff)
          fixture(x,s.y+.97,-.87,true)
        }else{
          const pole=lampModel.clone()
          pole.position.set(x,s.y,-1.05)
          pole.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
          this.scene.add(pole)
          fixture(x+.98,s.y+2.24,-.78)
        }
      }
    }
    if(room.door)fixture(room.door[0],room.door[1]+1.44,-1.1,true)
    if(room.owl)fixture(room.owl-1.61,2.04,-.84)
    if(data.room===9)fixture(25.55,6.93,-1.08)
    if(room.nell)fixture(room.nell-.54,1.49,-.73)
    // A fixed count avoids compiling shaders when lights turn on and off.
    const echoLight=new T.PointLight(0x3cffff,0,4.65)
    this.scene.add(echoLight)
    this.beforeDraw.push(()=>{
      const e=this.game.echo
      echoLight.intensity=e?5.5:0
      if(e)echoLight.position.set(e.x,e.y+1,1.1)
    })
  }

  private stairwell(){
    const wood=new T.MeshStandardMaterial({color:0x67331e})
    const brass=new T.MeshStandardMaterial({color:0xe3a957,metalness:.38})
    const box=new T.BoxGeometry()
    const beam=(x:number,y:number,w:number,h:number,gold=false)=>{
      const o=new T.Mesh(box,gold?brass:wood)
      o.scale.set(w,h,.13)
      o.position.set(x,y,-1.03)
      o.castShadow=true
      this.scene.add(o)
    }
    for(const side of [-1,1]){
      beam(stairs+.43*side,.37,.095,.82)
      beam(stairs+.43*side,.77,.14,.095,true)
    }
    for(let i=0;i<8;i++){
      const step=new T.Mesh(box,brass)
      step.position.set(stairs,-.058-i*.239,.941)
      step.scale.set(.91,.052,.075)
      this.scene.add(step)
    }
    for(const side of [-1,1]){
      const rail=new T.Mesh(box,wood)
      rail.position.set(stairs+.45*side,-.93,.94)
      rail.scale.set(.08,1.88,.13)
      this.scene.add(rail)
    }
    this.cleanup.push(()=>{wood.dispose();brass.dispose();box.dispose()})
  }

  private banner(x:number,y:number){
    const cloth=new T.PlaneGeometry(1.28,1.96,14,18)
    const silk=new T.MeshStandardMaterial({map:this.art.swallow,side:T.DoubleSide,roughness:.78})
    const flag=new T.Mesh(cloth,silk)
    flag.position.set(x,y-.98,1.01)
    flag.receiveShadow=flag.castShadow=true
    const rail=new T.Mesh(new T.CylinderGeometry(.042,.042,1.57,10),new T.MeshStandardMaterial({color:0xd68b3c}))
    rail.rotation.z=Math.PI/2
    rail.position.set(x,y,1.04)
    this.scene.add(flag,rail)
    const {position,uv}=cloth.attributes
    this.beforeDraw.push(t=>{
      if(!flag.visible)return
      const time=preferences.motion?t:0
      for(let i=0;i<position.count;i++){
        const u=uv.getX(i),v=1-uv.getY(i)
        const wave=sin(x+time*2.4-4*v+u*2)*v
        position.setXYZ(i,(u-.5)*1.28+.124*v*wave,.98-1.96*v+.09*v*wave,
          .046*sin(u*21+wave)+v*(.15+.114*wave))
      }
      position.needsUpdate=true
      cloth.computeVertexNormals()
    })
    this.cleanup.push(()=>{rail.geometry.dispose();rail.material.dispose();cloth.dispose();silk.dispose()})
  }

  private stall(){
    const {room}=this.game
    const market=!!room.owl
    const [cx,y]=market?[room.owl!,0]:room.notes[0]
    const width=market?4.94:2.93
    const top=market?3.17:2.86
    const beam=new T.BoxGeometry()
    const wood=new T.MeshStandardMaterial({color:0x5b3126,roughness:.8})
    const brass=new T.MeshStandardMaterial({color:0xe4a753,roughness:.38,metalness:.51})
    const board=(x:number,h:number,z:number,w:number,height:number,d:number,gilt=false)=>{
      const mesh=new T.Mesh(beam,gilt?brass:wood)
      mesh.position.set(cx+x,y+h,z)
      mesh.scale.set(w,height,d)
      mesh.castShadow=mesh.receiveShadow=true
      this.scene.add(mesh)
    }
    for(const side of [-1,1]){
      const x=side*(width*.5-.16)
      board(x,top*.5,-2.44,.16,top,.2)
      for(const h of [.11,top-.08,top*.68])board(x,h,-2.44,.23,.16,.28,true)
    }
    const crossbar=market?-2.98:-2.42
    board(0,top,crossbar,width,.15,.28)
    board(0,top+.09,crossbar,width+.045,.034,.32,true)
    if(market){
      const workshop=clockshop(this.scene,cx)
      this.beforeDraw.push(t=>workshop.update(preferences.motion?t:0))
      this.cleanup.push(workshop.dispose)
      const cloth=new T.PlaneGeometry(width,1,132,16)
      const vertices=cloth.getAttribute('position')
      const colors=[]
      for(let i=0;i<vertices.count;i++){
        const a=(vertices.getX(i)/width+.5)*22*Math.PI
        const v=.5-vertices.getY(i)
        vertices.setXYZ(i,vertices.getX(i),top+.34-v*(.7+.13*sin(a*.5)**2),-2.79+v*1.23+.046*cos(a))
        const edge=v>.975||v>.84&&v<.89||v<.05
        const tint=edge?0xf8cf76:sin(a/2)>0?0xc63626:0x821c31
        colors.push(...new T.Color(tint).multiplyScalar(.92+.12*cos(a)).toArray())
      }
      cloth.setAttribute('color',new T.Float32BufferAttribute(colors,3))
      cloth.computeVertexNormals()
      const silk=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
      const awning=new T.Mesh(cloth,silk)
      awning.position.x=cx
      awning.castShadow=awning.receiveShadow=true
      this.scene.add(awning)
      this.artPlane('lamp',cx-1.61,2.14,-1.73,.51,1.14)
      this.artPlane('chest',cx+1.49,1.122,-1.643,.975,.91)
      this.artPlane('vial',cx-1.425,1.106,-1.651,.532,.799)
      this.cleanup.push(()=>{cloth.dispose();silk.dispose()})
    }else{
      // A birthday for every year Nell spent inside the clock.
      for(const [n,h] of [[4,.43],[3,1.58]]){
        board(0,h,-2.29,width,.12,.57)
        board(0,h,-1.98,width,.048,.045,true)
        for(let i=0;i<n;i++){
          const x=cx+(i-(n-1)*.5)*.635
          const cake=this.artPlane('cake',x,y+h+.39,-2.15,.536,.66)
          cake.castShadow=true
          const wick=this.halo(x,y+h+.68,-2.07,.52,0xffac42,.63)
          this.beforeDraw.push(t=>{wick.material.opacity=preferences.motion?.7+.12*sin(t*7+i):.6})
        }
      }
    }
    this.cleanup.push(()=>{beam.dispose();wood.dispose();brass.dispose()})
  }

  private impacts(root:T.Group,health:number){
    // Tint the painted surfaces only. Lenses, fire and the Warden's warning
    // lights must keep their own colour even when a hit lands on the same tick.
    const surfaces=new Set<T.MeshStandardMaterial>()
    root.traverse(o=>{
      if(o instanceof T.Mesh&&o.material instanceof T.MeshStandardMaterial&&o.material.vertexColors)
        surfaces.add(o.material)
    })
    let hitAt=-Infinity
    return (t:number,hp:number)=>{
      if(hp<health)hitAt=t
      health=hp
      const age=t-hitAt
      const red=preferences.flash?1-T.MathUtils.smoothstep(age,.045,.18):0
      for(const material of surfaces){
        material.color.setRGB(1,1-.94*red,1-.94*red)
        material.emissive.setRGB(.84*red,.008*red,.004*red)
      }
      return age
    }
  }

  private cast(model:T.Group,post:T.Group|undefined,portal:T.Group){
    const game=this.game
    const {room,data,player:p}=game
    const pip=createPip(model.clone()), echo=createPip(model.clone())
    const ghost=new T.MeshLambertMaterial({color:0x49c8ce,emissive:0x157b83,transparent:true,opacity:.64})
    this.cleanup.push(()=>ghost.dispose())
    for(const who of [pip,echo]){
      this.scene.add(who.root)
      this.cleanup.push(who.dispose)
      who.root.traverse(child=>{
        if(!(child instanceof T.Mesh))return
        if(who===pip){child.castShadow=true;child.receiveShadow=true}
        else child.material=ghost
      })
    }
    const foot=this.artPlane('radial',0,0,.66,1.79,.28,.95,0x0a060d)
    const glow=this.halo(0,0,-.65,3,0x72ffef,.49)
    const ward=this.halo(0,0,-.77,2.65,0xff6434,.44)
    const swipe=this.artPlane('slash',0,0,.9,2.8,2.9)
    const ghostSwipe=this.artPlane('slash',0,0,.87,2.8,2.9,.65,0x38fffa)
    const tail=Array.from({length:5},()=>this.artPlane('radial',0,0,-.5,.6,.32,.5,0x90fbff))
    const impact=this.impacts(pip.root,data.hp)
    this.beforeDraw.push(t=>{
      const hurt=1-T.MathUtils.smoothstep(impact(t,data.hp),0,.32)
      const paint=(who:typeof pip,frame:Frame|typeof p,a:number,arc:typeof swipe)=>{
        who.root.position.set(frame.x,frame.y,who===pip?.01:-.12)
        who.pose(t,frame.vx,frame.vy,frame.grounded,a,frame.facing,frame.climb,who===pip?hurt:0,preferences.motion)
        arc.visible=a>0
        arc.position.set(frame.x+frame.facing*.94,frame.y+.95,.78)
        arc.rotation.z=(a-.45)*2.5*frame.facing
        arc.scale.x=frame.facing*2.85
        arc.material.opacity=sin(a*Math.PI)**.6
      }
      paint(pip,p,game.attack,swipe)
      ward.visible=game.invulnerable>0
      ward.position.set(p.x,p.y+.82,-.77)
      ward.material.opacity=min(game.invulnerable*2,1)*(preferences.flash?.58+.23*sin(t*13):.54)
      const floor=room.platforms.find(s=>p.x>=s.x-.04&&p.x<=s.x+s.w+.04&&s.y<=p.y+.02)
      foot.visible=!!floor
      if(floor){
        const fade=clamp(1-(p.y-floor.y)/4.2,.09,1)
        foot.material.opacity=.83*fade
        foot.scale.x=2.05-.9*fade
        foot.position.set(p.x,floor.y,.8)
      }
      const e=game.echo
      echo.root.visible=ghostSwipe.visible=glow.visible=!!e
      if(e){paint(echo,e,e.attack,ghostSwipe);glow.position.set(e.x,e.y+.8,-.65)}
      tail.forEach((o,i)=>{
        const f=game.trail[i]
        o.visible=!!p.dash&&!!f
        if(o.visible){o.position.set(f.x,f.y+.6,-.6);o.scale.x=2.6;o.scale.y=1.2;o.material.opacity=.16+.11*i}
      })
    })
    for(const [i,[x,y]] of room.coins.entries()){
      const key=data.room+':'+i
      const coin=this.artPlane('gear',x,y,.73,.46,.46)
      const aura=this.halo(x,y,.7,1.1,0xffbb39,.76)
      this.beforeDraw.push(t=>{
        coin.visible=aura.visible=!data.collected.includes(key)
        coin.rotation.z=t*1.1+i
        coin.position.y=aura.position.y=y+.1*sin(t*3+x)
      })
    }
    for(const [x,y] of room.notes){
      const shelf=data.room===9
      const letter=post&&letterPost(post,x,y,shelf)
      if(letter)this.scene.add(letter.root)
      // In the orchard the inscription in the trunk itself is the message.
      const aura=!letter?this.halo(x+.83,y+1.66,-1.31,1.74,0xffad53,0)
        :shelf?this.halo(x+1.025,y+1.835,-1.91,.95,0xffbe4e,0)
        :this.halo(x,y+1.29,-.66,1.46,0xffc966,0)
      this.beforeDraw.push((_,dt)=>{
        const near=1-T.MathUtils.smoothstep(Math.hypot(p.x-x,p.y-y),.85,2.5)
        aura.material.opacity=.04+.3*near
        letter?.update?.(dt,near,preferences.motion)
      })
    }
    if(room.door){
      const [x,y]=room.door
      const passage=tunnel(this.scene,this.art,x,y,room.scene==='below',portal)
      this.cleanup.push(passage.dispose)
      const haze=this.halo(x,y+1.42,-1.23,2.24,0x51dcdc,.45)
      this.beforeDraw.push(t=>{
        const near=1-T.MathUtils.smoothstep(Math.hypot(p.x-x,p.y-y),1,3.5)
        passage.update(preferences.motion?t:0,near)
        haze.material.opacity=.16+.23*near+(preferences.motion?.04*sin(t*2):0)
      })
    }
    for(const [key,x] of [['owl',room.owl],['nell',room.nell]] as const){
      if(x===undefined)continue
      const npc=character(key)
      npc.root.position.set(x,0,-.98)
      this.scene.add(npc.root)
      this.cleanup.push(npc.dispose)
      this.artPlane('radial',x,0,.78,2.2,.35,.77,0x12090a)
      let greeting=-1
      this.beforeDraw.push(t=>{
        if(abs(p.x-x)>3)greeting=-1
        else if(greeting<0&&abs(p.x-x)<2&&p.grounded)greeting=t
        npc.update(t,p.x-x,greeting>=0&&t-greeting<1.1,preferences.motion)
      })
    }
    if(room.gate){
      const [a,b,post]=room.gate
      const passage=tunnel(this.scene,this.art,post,0,room.scene==='springs')
      this.cleanup.push(passage.dispose)
      // Seen edge-on, the grille meets the actual stop at post minus
      // half a boot and slides up into the axle embedded in the ceiling.
      const gate=new T.Group()
      this.scene.add(gate)
      const rod=new T.CylinderGeometry(.052,.06,4.87,8)
      const iron=new T.MeshStandardMaterial({color:0xbd8854,metalness:.28,roughness:.45})
      this.cleanup.push(()=>{rod.dispose();iron.dispose()})
      for(let i=0;i<4;i++){
        const bar=new T.Mesh(rod,iron)
        bar.castShadow=true
        bar.position.set(post-.15+.235*i,2.43,.49-.22*i)
        gate.add(bar)
      }
      for(const h of [.18,1.04,2.15,3.47,4.37])gate.add(this.artPlane('brass',post+.19,h,.57,1.12,.35))
      const dial=this.artPlane('watch',post+.19,2.21,.65,.99,1.25)
      this.artPlane('brass',post+.19,4.64,.61,2.66,.68)
      const axle=this.artPlane('gear',post+.19,4.86,.7,1.56,1.56)
      const lamp=this.halo(post+.19,4.86,.68,3,0x6bfff6,.5)
      const auraColor=0x56f8ff
      for(const [i,x] of [a,b].entries()){
        const disk=this.artPlane('gear',x,.045,.79,2,.28)
        const aura=this.halo(x,.14,.72,2.15,auraColor,.55)
        const wire=new T.CylinderGeometry(.031,.031,post-x,6)
        const metal=new T.MeshStandardMaterial({color:0xce853c,metalness:.64,roughness:.26})
        this.cleanup.push(()=>{wire.dispose();metal.dispose()})
        const line=new T.Mesh(wire,metal)
        line.rotation.z=Math.PI/2
        line.position.set((post+x)/2,-.49-i*.15,.94)
        this.scene.add(line)
        for(const at of [x,post]){
          const terminal=this.artPlane('gear',at,line.position.y,1,.38,.38)
          this.beforeDraw.push(t=>{if(game.plates[i])terminal.rotation.z=t*3})
        }
        this.beforeDraw.push(t=>{
          const on=game.plates[i]||data.gates.includes(data.room)
          metal.emissive.setHex(on?0x26aeb7:0x382414)
          disk.material.color.setHex(on?0x8bffff:0xffe4ac)
          aura.material.opacity=on?.49:.13+.08*sin(t*4)
        })
      }
      let lift=data.gates.includes(data.room)?1:0
      this.beforeDraw.push((t,dt)=>{
        if(data.gates.includes(data.room))lift=min(1,lift+dt*1.65)
        // Retract through the arch. The top of the grille disappears into the housing.
        const u=T.MathUtils.smootherstep(lift,0,1)
        passage.update(preferences.motion?t:0,u)
        gate.position.y=u*4.84
        gate.scale.y=1-u
        gate.visible=lift<1
        dial.position.y=2.21+u*2.65
        dial.scale.set(.99*(1-u),1.25*(1-u),1)
        dial.visible=gate.visible
        axle.rotation.z=-lift*8
        lamp.material.opacity=lift*.58
      })
    }
  }

  private warden(e:Game['enemies'][number]){
    const lane=this.halo(0,0,.85,1,0xff4920,.8)
    const rings=[0,1,2].map(()=>this.artPlane('ring',0,0,.82,1,1,.8,0xffba3b))
    const source=new T.PointLight(0xff5728,0,7)
    this.scene.add(source)
    const breakLight=this.halo(W/2,3,-3.5,24,0xffdb79,.1)
    let dawn=e.hp?0:1
    this.beforeDraw.push((t,dt)=>{
      const warn=e.state==='warn', dash=e.state==='strike'&&e.intent==='charge'
      const charge=warn&&e.intent==='charge'
      const wave=warn&&e.intent==='wave'
      if(!e.hp)dawn=min(1,dawn+dt*.63)
      lane.visible=charge
      lane.position.set((e.x+e.destination)*.5,.08,.87)
      lane.scale.set(abs(e.destination-e.x)+3,.34+e.progress*.34,1)
      for(const [i,o] of rings.entries()){
        if(!e.hp){
          const age=clamp((dawn-.14*i)*1.4,0,1)
          o.visible=preferences.motion&&age>0&&age<1
          o.position.set(e.x,e.y+1.94,-.38)
          o.scale.setScalar(.63+age*10)
          o.material.opacity=.44*(1-age)**2
          continue
        }
        o.visible=wave&&i<e.phase
        o.position.set(e.x,.18+i*.075,.84)
        o.scale.set(1.5+i*1.35+e.progress*3,.39+i*.22+e.progress*.55,1)
        o.material.opacity=.5+.5*e.progress
      }
      source.position.set(e.x+e.facing*.84,e.y+(wave||dash?.65:1.83),1.24)
      source.color.setHex(e.exposed?0x60edff:wave?0xffba2d:0xff4c15)
      source.intensity=!e.hp?0:warn?4+e.progress*13:dash?13:e.exposed?4:1
      breakLight.visible=!!dawn
      breakLight.material.opacity=.41*dawn
      breakLight.position.x=W/2+dawn*5
    })
  }

  private crowHealth(e:Game['enemies'][number]){
    const bar=new T.Group()
    bar.name='Crow health'
    this.scene.add(bar)
    const width=1.57
    const band=(w:number,h:number,color:number)=>{
      const mat=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,depthTest:false})
      const strip=new T.Mesh(plane,mat)
      strip.scale.set(w,h,1)
      strip.renderOrder=20+bar.children.length
      bar.add(strip)
      this.cleanup.push(()=>mat.dispose())
      return strip
    }
    band(width+.1,.218,0x261720)
    band(width+.055,.17,0xf4b859)
    band(width,.118,0x471a26)
    const lag=band(width,.118,0xffe9a0),life=band(width,.118,0xf2362e)
    for(let i=1;i<e.maxHp;i++)band(.021,.118,0x511825).position.x=width*(i/e.maxHp-.5)
    return (age:number,dt:number)=>{
      const fade=e.hp?2.15:.36
      bar.visible=age<fade+.23
      if(!bar.visible)return
      bar.position.set(e.x,e.y+1.71,1.1)
      life.scale.x=width*e.hp/e.maxHp
      if(age>.14)lag.scale.x=damp(lag.scale.x,life.scale.x,10,dt)
      for(const strip of [lag,life])strip.position.x=(strip.scale.x-width)/2
      for(const strip of bar.children as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>[])
        strip.material.opacity=1-T.MathUtils.smoothstep(age,fade,fade+.23)
    }
  }

  private encounters(){
    for(const e of this.game.enemies){
      const boss=e.kind==='warden'
      if(boss)this.warden(e)
      if(!e.hp)continue
      const actor=boss?warden():crow()
      this.scene.add(actor.root)
      this.cleanup.push(actor.dispose)
      const impact=this.impacts(actor.root,e.hp)
      const bar=boss?undefined:this.crowHealth(e)
      const shadow=this.artPlane('radial',0,0,.59,boss?5:1.7,.38,.92,0x150a10)
      const tell=this.halo(0,0,-.4,boss?4.9:2.6,0xff532b,.85)
      const waves=boss?Array.from({length:6},()=>this.artPlane('slash',0,0,.8,1,1.26,.95,0xffbc51)):[]
      this.beforeDraw.push((t,dt)=>{
        const age=impact(t,e.hp)
        bar?.(age,dt)
        for(let i=0;i<waves.length;i++){
          const w=e.waves[i],o=waves[i]
          if(o.visible=!!w){o.position.x=w.x;o.position.y=w.y+.55;o.scale.x=Math.sign(w.vx)*1.15}
        }
        shadow.visible=actor.root.visible=boss||e.hp>0||age<.5
        const burst=!boss&&!e.hp&&age<.44&&preferences.flash
        tell.visible=e.state==='warn'||burst
        if(!actor.root.visible)return
        actor.root.position.set(e.x,e.y,boss?-1.32:-.64)
        actor.update(t,e,preferences.motion)
        if(!boss&&!e.hp){
          shadow.material.opacity=.92*(1-age*2)
          tell.position.set(e.x,e.y+.46,-.86)
          tell.scale.setScalar(2+age*4)
          tell.material.opacity=.75*(1-age/.44)
          return
        }
        shadow.position.set(e.x,boss?e.y:0,.79)
        shadow.visible=this.game.room.platforms.some(s=>s.x<=e.x&&s.x+s.w>=e.x)
        if(boss)shadow.scale.x=e.state==='strike'&&e.intent==='charge'?2.44:4.25
        const wind=boss&&e.intent==='charge'?T.MathUtils.smoothstep(e.progress,.08,.98):0
        tell.position.set(e.x+e.facing*(boss?.87:.39),e.y+(boss?2.7-1.77*wind:.59),boss?-1.99:-.96)
        tell.material.opacity=.3+.66*e.progress
      })
    }
  }
  private cameraX(){
    const {room,player:p}=this.game
    if(room.width<=W)return W/2
    // Ease away from the opening tableau over the first roof. Every
    // returnable edge stays on the viewport boundary until Pip clears it.
    const opening=this.game.data.room===0
    const start=opening?7.05:W/2
    const x=p.x+this.look
    if(opening&&x<W/2+1.6){
      const rise=max(0,x-3)
      const span=W/2+1.6-3
      return start+rise*rise*(W/2+1.6-start)/(span*span)
    }
    return clamp(x,start,room.width-W/2)
  }

  draw(dt:number){
    this.time+=dt
    const {player:p,effect,town,data}=this.game
    const follow=preferences.motion
    if(town){
      const pos=data.street!
      this.cx=damp(this.cx,clamp(pos.x,7,town.width-7),12,dt)
      this.cy=damp(this.cy,clamp(pos.z,5,town.depth-5),12,dt)
    }else{
      // Look in the direction of sustained travel. Releasing movement
      // keeps the framing instead of drifting back towards the player.
      if(follow&&p.vx*p.facing>0)this.look=damp(this.look,p.facing*1.68,abs(p.vx)*.86,dt)
      if(!follow)this.look=0
      this.cx=this.cameraX()
      this.level=p.grounded?p.y:max(0,clamp(this.level,p.y-2.85,p.y+1.35))
      this.cy=damp(this.cy,2.55+this.level,p.grounded?8:5,dt)
    }
    const x=this.cx,y=this.cy
    const kick=follow?effect*.096:0
    this.camera.position.set(0,0,40)
    this.camera.rotation.set(town?-.86:0,0,0,'YXZ')
    this.camera.position.applyQuaternion(this.camera.quaternion)
    this.camera.position.x+=x+kick*cos(this.time*87)
    this.camera.position.y+=(town?0:y)+kick*sin(this.time*63)
    if(town)this.camera.position.z+=y
    for(const draw of this.beforeDraw)draw(this.time,dt,x,y)
    this.renderer.render(this.scene,this.camera)
  }
}
