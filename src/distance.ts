import * as T from 'three'
import type { Game } from './game'

const {cos,sin,PI,hypot,atan2}=Math

// The real span is open underneath. Keep enough masonry above the intrados
// for the pale string course and leave each spring resting on its pier.
const span=new T.Shape()
span.moveTo(-.5,0)
span.bezierCurveTo(-.5,1.24,.5,1.24,.5,0)
span.lineTo(.5,1)
span.lineTo(-.5,1)
span.closePath()
const pieces={
  box:new T.BoxGeometry(),
  shaft:new T.CylinderGeometry(.5,.5,1,10),
  roof:new T.CylinderGeometry(.15,.707,1,4,1,false,PI/4),
  leaf:new T.IcosahedronGeometry(.5,0),
  curve:new T.ExtrudeGeometry(span,{depth:1,bevelEnabled:false,curveSegments:16}).translate(0,0,-.5),
  ring:new T.TorusGeometry(.478,.022,5,40)
  ,dial:new T.CylinderGeometry(.5,.5,1,24).rotateX(PI/2)
  ,bead:new T.SphereGeometry(.5,10,7)
}

// One indexed mesh per rigid assembly. The three entire tiers, including
// rails and cornices, take three draws. Only moving pieces need separate ones.
class Stonework {
  private points:number[]=[]
  private normals:number[]=[]
  private tints:number[]=[]
  private faces:number[]=[]
  private p=new T.Vector3()
  private tint=new T.Color()

  put(type:keyof typeof pieces,x:number,y:number,z:number,w:number,h:number,d:number,color:number,angle=0,grade=0){
    const source=pieces[type]
    const {position,normal}=source.attributes
    const vertex=this.points.length/3
    const c=cos(angle),s=sin(angle)
    this.tint.setHex(color)
    for(let i=0;i<position.count;i++){
      const u=position.getX(i)*w, v=position.getY(i)*h
      this.points.push(x+u*c-v*s,y+u*s+v*c+position.getX(i)*grade,z+position.getZ(i)*d)
      this.p.set((normal.getX(i)-grade*normal.getY(i)/h)/w,normal.getY(i)/h,normal.getZ(i)/d).normalize()
      this.normals.push(this.p.x*c-this.p.y*s,this.p.x*s+this.p.y*c,this.p.z)
      this.tints.push(this.tint.r,this.tint.g,this.tint.b)
    }
    const ix=source.index
    for(let i=0;i<(ix?.count??position.count);i++)this.faces.push(vertex+(ix?ix.getX(i):i))
  }

  beam(x:number,y:number,u:number,v:number,z:number,h:number,d:number,color:number){
    this.put('box',(x+u)/2,(y+v)/2,z,hypot(x-u,y-v),h,d,color,atan2(v-y,u-x))
  }

  bake(parent:T.Group,material:T.Material){
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(this.points,3))
    geom.setAttribute('normal',new T.Float32BufferAttribute(this.normals,3))
    geom.setAttribute('color',new T.Float32BufferAttribute(this.tints,3))
    geom.setIndex(this.faces)
    const mesh=new T.Mesh(geom,material)
    parent.add(mesh)
    this.points=[];this.normals=[];this.tints=[];this.faces=[]
    return mesh
  }
}

// x of first pier, number of bays, width, deck height and grade per bay.
// The shafts meet bedrock well below the lowest camera framing.
type Reach=[number,number,number,number,number]
type Vista={high:Reach[],middle:Reach[],near:Reach[],cable?:[number,number,number,number]}
const routes:Record<number,Vista>={
  0:{high:[[-5,6,1.77,3.94,-.22],[13.2,7,1.92,1.72,.29]],
     middle:[[-3,5,2.96,1.39,.17],[11.8,5,3.28,2.24,-.29]],
     near:[[-6,2,4.18,.16,-.21],[15.5,4,4.21,-.42,.31]],cable:[-1.55,3.69,7.98,4.34]},
  1:{high:[[-4,5,1.77,1.2,-.18],[19,5,1.93,.09,.4]],
     middle:[[-3,4,2.3,.24,-.15],[16.05,5,2.76,-.64,.32]],
     near:[[-4,2,3.54,-.39,-.21],[20,5,3.74,-.84,.2]],cable:[15.64,2.08,26.24,3.73]},
  2:{high:[[-4,8,2.17,1.62,.19],[13.36,8,1.91,3.14,.15]],
     middle:[[-5,4,4.01,2.33,-.36],[11.04,6,3.37,.89,.26]],
     near:[[-5,3,4.9,.24,-.26],[17,5,4.4,.09,.23]],cable:[13.54,3.45,23.33,5.25]},
  3:{high:[[-4,5,1.96,3.12,-.41],[15.8,6,1.78,1.29,.49]],
     middle:[[-6,5,3.15,2.08,-.25],[18.05,5,3.29,1.17,.23]],
     near:[[-5,2,3.9,.43,-.37],[16.61,3,4.47,-.12,.25]]},
  4:{high:[[-4,7,1.65,3.65,-.29],[12.65,7,1.95,1.54,.35]],
     middle:[[-4.5,5,3.37,1.28,.24],[12.35,6,3.13,2.48,-.32]],
     near:[[-5,4,3.67,-.79,.22],[25.2,4,4.31,.27,-.31]]},
  5:{high:[[-3,6,1.51,4.23,-.33],[17.34,6,1.75,1.77,.48]],
     middle:[[-4,5,3.1,1.79,-.16],[23,4,2.97,.42,.33]],
     near:[[-6,3,3.48,.44,-.3],[29,3,4.53,-.71,.41]]},
  7:{high:[[-4,5,1.89,2.56,-.27],[14.34,6,1.66,1.21,.39]],
     middle:[[-4,4,3.07,1.72,-.37],[13.11,4,2.82,.41,.36]],
     near:[[-4,2,3.16,-.45,-.24],[17.44,2,3.63,-.67,.31]]},
  8:{high:[[-5,6,1.68,2.08,-.26],[16.22,6,1.84,.71,.32]],
     middle:[[-4,4,2.75,.4,.23],[18.92,4,3.25,1.14,-.32]],
     near:[[-5,3,3.7,-.17,-.27],[21.87,3,4.02,-.83,.31]]},
  9:{high:[[-5,6,1.62,3.16,-.44],[9.48,9,1.82,.51,.29]],
     middle:[[-4,4,2.69,1.2,.25],[13.74,6,3.18,1.84,-.31]],
     near:[[-6,3,4.16,-.23,.19],[20.36,3,4.52,.51,-.42]]}
}

export function distance(scene:T.Scene,game:Game,bellModel:T.Group){
  const {room,data}=game
  const route=routes[data.room]
  const deep=room.scene==='below'||room.scene==='springs'
  const garden=room.scene==='garden'
  const shade=deep?0x194454:0x344f57
  const stone=deep?0x296576:garden?0x58756a:0x537680
  const rim=deep?0x539596:garden?0x879777:0x9a9581
  const roof=deep?0x377684:0x386d70
  const copper=deep?0x63847b:0xb77a52
  const sky=deep?0x4aa4b9:garden?0x98c7c5:0x94c2ce
  const light=deep?0xa0edf1:0xffdb87
  const gilding=0xdfa35a,slate=0x183b4a,green=0x306369
  const material=new T.MeshLambertMaterial({vertexColors:true})
  material.onBeforeCompile=shader=>{
    shader.uniforms.airColor={value:new T.Color(sky)}
    shader.vertexShader='varying vec3 valley;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      valley=vec3(position.xy,-modelMatrix[3].z-position.z);
    `)
    shader.fragmentShader='uniform vec3 airColor;varying vec3 valley;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float fog=smoothstep(4.5,19.,valley.z);
      float cloud=1.-smoothstep(-2.9,3.4,valley.y);
      // Variation stays in local space as the camera moves.
      vec2 block=valley.xy*vec2(3.4,6.8);
      block.x+=.5*mod(floor(block.y),2.);
      vec2 seam=min(fract(block),1.-fract(block));
      vec2 line=smoothstep(vec2(0.),vec2(.04,.06)+fwidth(block),seam);
      float stone=fract(52.982*fract(dot(floor(block),vec2(.06711,.0058388))));
      float fleck=fract(52.982*fract(dot(floor(valley.xy*46.),vec2(.06711,.0058388))));
      float shaft=.5+.5*sin(valley.x*1.33+valley.y*.95+valley.z);
      outgoingLight*=.57+.22*fleck+.24*shaft+.17*stone+.172*line.x*line.y;
      if(diffuseColor.r>.8 || diffuseColor.g>.74) outgoingLight+=diffuseColor.rgb*.89;
      vec3 mist=airColor*(.57+.24*shaft+.053*fleck+.122*stone+.083*line.x*line.y);
      outgoingLight=mix(outgoingLight,mist,.069+.307*fog+.183*cloud);
      #include <opaque_fragment>
    `)
  }
  const layers:[T.Group,number][]=[]
  const animate:((t:number)=>void)[]=[]
  function tier(name:string,depth:number,rate:number){
    const g=new T.Group()
    g.name='distance:'+name
    g.position.set(8,0,depth)
    scene.add(g)
    layers.push([g,rate])
    return g
  }
  const high=tier('high-road',-17,.18)
  const middle=tier('lower-arcade',-13,.29)
  const near=tier('canal',-5.5,.58)

  // The same cast bronze, first overhead on Belfry Row, then flanking
  // the Warden's dial and finally high above the garden clock.
  let releaseBell: (()=>void)|undefined
  const arena=room.scene==='boss'
  if(data.room===0||arena||data.room===7){
    const rack=tier('sunday',arena?-7:garden?-8:-4.6,garden ? .42 : .74)
    const mount=new Stonework()
    const bronze=(bellModel.getObjectByName('SundayBell') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.clone()
    const size=arena?1.59:garden ? .69 : 1.36
    const y=arena?10.92:garden?7.93:8.1
    const warden=arena?game.enemies[0]:undefined
    const bells=(arena?[.86,room.width-.86]:[garden?10:4.85]).map((center,i)=>{
      const x=center-8
      const base=y-.168*size
      const bell=new T.Group()
      bell.scale.setScalar(size)
      bell.position.set(x,base,0)
      const casting=bellModel.clone()
      casting.position.y=.168
      casting.traverse(o=>{if(o instanceof T.Mesh)o.material=bronze})
      const clapper=casting.getObjectByName('Clapper')!
      bell.add(casting)
      rack.add(bell)
      // A fork carries the axle through the eye. Keep it fixed when the
      // shell swings, with its lower bearing just inside the opening.
      for(const side of [-1,1]){
        const z=side*.17*size
        mount.put('box',x,base+2,z,.147*size,4,.103*size,0x46342d)
        mount.put('box',x,base+2,z+.047*size,.045*size,4,.024*size,0xebaf5a)
      }
      mount.put('box',x,base,0,.16*size,.151*size,.48*size,0x634332)
      mount.put('ring',x,base,.245*size,.22*size,.22*size,1.71,0xffc36f)
      mount.put('leaf',x,base,.254*size,.127*size,.127*size,.127*size,0xdf9753)
      for(let j=0;j<5;j++){
        const h=y+(.08+j*.52)*size
        mount.put('box',x,h,0,.27*size,.119*size,.55*size,0x8c5838)
        mount.put('box',x,h,0,.29*size,.048*size,.57*size,0xf5bc6b)
      }
      return {bell,clapper,side:i?-1:1}
    })
    const iron=new T.MeshStandardMaterial({vertexColors:true,roughness:.48,metalness:.27})
    const axle=mount.bake(rack,iron)
    let echo=false,alive=!!warden?.hp,wave=warden?.waves.at(-1)
    let struck=-100,force=0
    animate.push(t=>{
      // Each wave creates a new pair. Track its identity so the toll
      // coincides with the audio even when multiple waves overlap.
      const latest=warden?.waves.at(-1)
      const impact=latest&&latest!==wave&&latest.vx>0
      const victory=alive&&!warden?.hp
      if(t&&(victory||impact||(!echo&&game.echo))){
        force=victory ? 1 : impact ? .76 : .55
        struck=t
      }
      echo=!!game.echo
      alive=!!warden?.hp
      wave=latest
      const age=t-struck
      const resonance=age>=0?force*Math.exp(-age*.69):0
      bronze.emissive.setHex(echo?0x348f94:0xff7c26)
      bronze.emissiveIntensity=resonance*.51
      for(const {bell,clapper,side} of bells){
        const cycle=t*1.6+side*.64
        bell.rotation.set(-.215,side*(.18+.058*sin(cycle*.47)),side*(.074*sin(cycle)+resonance*.32*sin(age*3.82)),'ZXY')
        clapper.rotation.z=-side*(.121*sin(cycle-.95)+resonance*.45*sin(age*5.37))
      }
    })
    // Clones share the loaded GLB geometries and texture maps across rooms.
    releaseBell=()=>{axle.geometry.dispose();iron.dispose();bronze.dispose()}
  }

  function viaduct(parent:T.Group,reaches:Reach[],tier:number){
    const kit=new Stonework()
    const scale=[.56,.84,1.12][tier]
    const d=.54*scale
    const pierWidth=.48*scale
    for(const [start,n,width,elevation,grade] of reaches){
      const rise=width*(deep?.61:.48)
      for(let i=0;i<=n;i++){
        const x=start+i*width
        const y=elevation+grade*i
        const arch=y-rise-.16*scale
        const end=i===0||i===n
        const column=(h:number,w:number,z:number,color:number)=>kit.put('box',x,(h-8)*.5,z,w,h+8,d,color)
        if(end)column(y+.125*scale,.87*scale,0,stone)
        else column(arch+.1*scale,pierWidth,0,shade)
        column(arch,.69*pierWidth,.065*scale,stone)
        kit.put('box',x,arch,.02,pierWidth*1.32,.134*scale,d*1.32,rim)
        kit.put('box',x,arch-.144*scale,.04,pierWidth*1.12,.16*scale,d*1.15,shade)
        if(!end){
          kit.put('box',x,y-.154*scale,0,pierWidth,.21*scale,d,stone)
          if((i+tier)%2===0){
            kit.put('box',x,y+.189*scale,0,.084*scale,.487*scale,d*.76,shade)
            kit.put('bead',x,y+.423*scale,0,.138*scale,.182*scale,.138*scale,light)
            kit.put('roof',x,y+.546*scale,0,.193*scale,.119*scale,.193*scale,roof)
          }
        }else{
          kit.put('box',x,y+.13*scale,0,1.01*scale,.1*scale,d*1.45,rim)
          if(garden){
            for(let j=-1;j<=1;j++){
              kit.put('leaf',x+j*.256*scale,y+scale*(.27+.19*cos(j*1.74)),.047*j,.71*scale,.63*scale,.46*scale,j?0x507f69:0x77975d)
            }
          }else if(tier!==2||deep){
            const h=scale*(.68+.27*cos(start*2+i))
            kit.put('box',x,y+h/2+.17*scale,0,.63*scale,h,d*.9,shade)
            kit.put('roof',x,y+h+.42*scale,0,.86*scale,.59*scale,.88*scale,roof)
            for(let k=0;k<4;k++){
              const r=(.932-.176*k)*scale
              kit.put('box',x,y+h+(.143+.139*k)*scale,0,r,.044*scale,r,k===0?rim:shade)
            }
            kit.put('shaft',x,y+h+.774*scale,0,.061*scale,.273*scale,.061*scale,shade)
            kit.put('bead',x,y+h+.874*scale,0,.115*scale,.14*scale,.115*scale,gilding)
            for(const side of [-1,1])kit.put('box',x+.134*side*scale,y+.17*scale+h*.62,d*.47,.087*scale,h*.41,.03,side>0?light:rim)
          }
        }
        if(i===n)continue
        const u=x+width,v=y+grade
        const middle=x+.5*width
        // Shear each span to rest on the lower and upper capitals. Recess
        // the stone tunnel under its dressed outer rim.
        kit.put('curve',middle,arch+.5*grade,-.048*scale,width,rise*.79,d*.93,shade,0,grade)
        kit.put('curve',middle,arch+.5*grade,.102*scale,width,rise*.863,d*.76,rim,0,grade)
        kit.put('curve',middle,arch+.5*grade,.174*scale,width,rise,d*.67,stone,0,grade)
        kit.beam(x,y-.109*scale,u,v-.109*scale,.036,.22*scale,d*1.07,shade)
        kit.beam(x,y-.025*scale,u,v-.025*scale,.051,.053*scale,d*1.18,rim)
        if(tier>0){
          kit.beam(x,y+.12*scale,u,v+.12*scale,0,.044*scale,.089,stone)
          const bars=tier===1?4:7
          for(let k=0;k<bars;k++){
            const f=(k+.5)/bars
            kit.put('box',x+f*width,y+f*grade+.048*scale,0,.041*scale,.18*scale,.081,shade)
          }
          kit.put('box',middle,y+grade*.5-.255*scale,.399*scale,.21*scale,.32*scale,.15,rim)
          // Radial joints follow the same cubic as the stone arch.
          for(let j=1;j<14;j++){
            const t=j/14,f=t*t*(3-2*t),curve=3.72*t*(1-t)
            const theta=atan2(6*t*(1-t)*grade+3.72*(1-2*t)*rise*.85,6*t*(1-t)*width)
            kit.put('box',x+width*f,arch+f*grade+curve*rise*.842,.374*scale,
              .031*scale,(.12+.063*curve)*scale,.047*scale,j%7?shade:rim,theta)
          }
        }
      }
    }
    kit.bake(parent,material).position.x=-8
  }
  if(route){
    viaduct(high,route.high,0)
    viaduct(middle,route.middle,1)
    viaduct(near,route.near,2)
  }
  if(route?.cable){
    const [a,y,b,v]=route.cable
    const track=new Stonework()
    const at=(u:number)=>y+u*(v-y)-1.75*u*(1-u)
    for(const [x,h] of [[a,y],[b,v]]){
      track.put('shaft',x,(h-7)*.5,0,.529,h+7,.47,shade)
      for(const side of [-1,1]){
        const u=x+side*.182
        track.put('shaft',u,(h-7)*.5,.128,.088,h+7,.09,rim)
        track.beam(u,h-1.617,x+side*.515,h-.933,.162,.075,.102,copper)
        track.put('box',x+side*.444,h-.358,0,.163,1.13,.59,shade)
        track.put('shaft',x+side*.449,h-.358,.312,.077,1.112,.081,gilding)
      }
      for(let j=0;j<4;j++){
        track.put('shaft',x,h-1.69-j*.972,0,.627,.074,.59,slate)
        track.put('shaft',x,h-1.638-j*.972,0,.591,.032,.563,rim)
      }
      track.put('box',x,h-.342,0,.935,1.118,.582,stone)
      track.put('roof',x,h+.633,0,1.218,.899,1.212,green)
      for(let k=0;k<5;k++){
        const size=1.229-.179*k
        track.put('box',x,h+.204+k*.172,0,size,.047,size,k%2?roof:slate)
      }
      track.put('shaft',x,h+1.148,0,.069,.393,.069,slate)
      track.put('bead',x,h+1.253,0,.176,.189,.176,gilding)
      for(const dy of [.206,-.162,-.883]){
        track.put('box',x,h+dy-.046,0,1.14,.09,.649,slate)
        track.put('box',x,h+dy,0,1.242,.049,.698,gilding)
      }
      track.put('dial',x,h,.374,.41,.41,.099,slate)
      track.put('ring',x,h,.433,.414,.414,1,gilding)
      for(let j=0;j<4;j++)track.put('box',x,h,.444,.354,.031,.024,copper,j*PI/4)
      track.put('bead',x,h,.474,.097,.097,.077,gilding)
      for(let j=-1;j<=1;j++){
        const u=x+.245*j
        track.put('box',u,h-.536,.317,.199,.44,.082,slate)
        track.put('box',u,h-.561,.373,.136,.371,.051,j===0?light:0x729895)
        track.put('box',u,h-.484,.401,.162,.043,.028,shade)
        track.put('box',u,h-.774,.373,.224,.056,.09,rim)
      }
    }
    for(let i=0;i<24;i++){
      const u=i/24, next=(i+1)/24
      for(const dy of [0,.11])track.beam(a+u*(b-a),at(u)+dy,a+next*(b-a),at(next)+dy,.32,.021,.035,shade)
    }
    track.bake(middle,material).position.x=-8
    const cabin=new Stonework()
    cabin.put('box',0,.021,0,.446,.072,.18,slate)
    for(const s of [-1,1]){
      cabin.put('dial',s*.152,.06,.107,.15,.15,.054,copper)
      cabin.put('dial',s*.152,.06,.141,.078,.078,.023,slate)
      cabin.beam(s*.08,.034,s*.251,-.329,0,.047,.127,slate)
    }
    cabin.put('box',0,-.751,0,1.121,.732,.562,0x922c28)
    cabin.put('roof',0,-.349,0,1.323,.234,.767,green)
    for(const [dy,w,c] of [[-.465,1.348,slate],[-.512,1.164,gilding],[-.943,1.166,gilding],[-1.081,1.18,copper],[-1.133,1.217,slate]]){
      cabin.put('box',0,dy,0,w,.049,.652,c)
    }
    for(let i=-1;i<=1;i++){
      const u=i*.351
      cabin.put('box',u,-.721,.289,.308,.394,.041,slate)
      cabin.put('box',u,-.721,.315,.258,.344,.028,i===1?0xe0a667:light)
      cabin.put('box',u,-.609,.341,.289,.036,.034,slate)
      cabin.put('box',u,-1.013,.295,.182,.036,.029,gilding)
    }
    for(const [u,h] of [[-.31,-.746],[.023,-.706],[.391,-.773]]){
      cabin.put('bead',u,h,.359,.127,.136,.086,slate)
      cabin.put('box',u,(h-.923)*.5,.358,.129,h+.923,.083,slate)
    }
    for(const side of [-1,1]){
      cabin.put('box',side*.542,-.711,.289,.045,.439,.064,gilding)
      cabin.put('bead',side*.551,-1.025,.351,.085,.085,.071,light)
    }
    const car=cabin.bake(middle,material)
    animate.push(t=>{
      const u=.5+.428*sin(t*.162+.26)
      car.position.set(a+u*(b-a)-8,at(u),.39)
      car.rotation.z=.039*sin(t*.85)+.032*(u-.5)
    })
  }
  if(data.room===4){
    // The bucket wheel drives a reciprocating pump by a crank and connecting rod.
    const x=14.86-8,y=.76
    const wheel=new Stonework()
    for(const r of [3.15,2.72,.39])wheel.put('ring',0,0,0,r,r,2,copper)
    for(let j=0;j<16;j++){
      const a=j*PI/8
      wheel.put('box',1.49*cos(a),1.49*sin(a),0,.38,.094,.14,stone,a+.4)
      if(j%2===0)wheel.beam(0,0,1.45*cos(a),1.45*sin(a),-.015,.076,.12,rim)
    }
    const rotor=wheel.bake(near,material)
    rotor.position.set(x,y,.19)
    const frame=new Stonework()
    frame.put('shaft',x,(y-7)/2,0,.44,y+7,.36,stone)
    frame.put('shaft',x+2.25,-3.3,.15,.77,7.45,.53,stone)
    frame.put('shaft',x+2.25,.42,.15,.89,.19,.67,copper)
    frame.put('box',x+2.93,.224,.145,1.22,.26,.57,roof)
    frame.put('box',x+3.51,.103,.146,.25,.51,.54,rim)
    frame.bake(near,material)
    const kit=new Stonework()
    kit.put('box',0,0,0,1,.092,.087,rim)
    const rod=kit.bake(near,material)
    kit.put('shaft',0,-.97,0,.141,1.94,.151,copper)
    kit.put('box',0,0,0,.272,.21,.179,stone)
    const piston=kit.bake(near,material)
    for(let j=0;j<9;j++)kit.put('box',sin(j*13)*.093,-.5-cos(j*11)*.037,0,.036,1.03,.028,j%2?0x70bec3:0x64a3b7)
    const water=kit.bake(near,material)
    water.position.set(x+3.51,-.11,.19)
    animate.push(t=>{
      const a=-t*.41
      rotor.rotation.z=a
      const u=x+.34*cos(a),v=y+.34*sin(a)
      const dx=x+2.25-u,dy=Math.sqrt(2.67**2-dx**2)
      rod.position.set(u+dx*.5,v+dy*.5,.43)
      rod.rotation.z=atan2(dy,dx)
      rod.scale.x=2.67
      piston.position.set(u+dx,v+dy,.34)
      piston.scale.y=(v+dy-.27)/1.94
      water.scale.set(1+.26*cos(a),3.27+.21*sin(t*7),1)
    })
  }
  function update(t:number,cx:number,cy:number,motion:boolean){
    for(const [group,rate] of layers){
      group.position.x=8+(cx-32/3)*(1-rate)
      group.position.y=(cy-2.55)*(1-rate*.61)
    }
    for(const move of animate)move(motion?t:0)
  }
  function dispose(){
    releaseBell?.()
    for(const [parent] of layers){
      scene.remove(parent)
      parent.traverse(mesh=>{if(mesh instanceof T.Mesh&&mesh.material===material)mesh.geometry.dispose()})
    }
    material.dispose()
  }
  return {update,dispose}
}
