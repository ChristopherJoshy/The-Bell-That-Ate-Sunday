import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Knot = [number,number,number,number]
const {PI,sin,cos}=Math
const {clamp,smoothstep}=T.MathUtils
const snow=0xfff7df, cream=0xf5d9a3, gold=0xffb739, brass=0xb56d21
const dark=0x251320, cocoa=0x4d231f, saddle=0x8b4223, caramel=0xc27338
const scarlet=0xc92b18, wine=0x80162a, pine=0x254338, fern=0x49664a
const rust=0xc84b14, honey=0xff8826

export function character(kind:'owl'|'nell'){
  const owl=kind==='owl'
  const root=new T.Group()
  root.name=owl?'Owl merchant':'Nell'
  const batches=new Map<T.Group,T.BufferGeometry[]>()
  const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.69})
  // Soft bounce from the stall's fabric keeps the eyes readable in deep shade.
  finish.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance += .17*diffuseColor.rgb;')
  }
  function joint(parent:T.Group,name:string,x=0,y=0,z=0){
    const g=new T.Group()
    g.name=name
    g.position.set(x,y,z)
    parent.add(g)
    return g
  }
  function add(parent:T.Group,geometry:T.BufferGeometry,color:number){
    geometry.deleteAttribute('uv')
    const count=geometry.getAttribute('position').count
    const colors=new Float32Array(count*3)
    const c=new T.Color(color)
    for(let i=0;i<count;i++) c.toArray(colors,i*3)
    geometry.setAttribute('color',new T.BufferAttribute(colors,3))
    if(!batches.has(parent)) batches.set(parent,[])
    batches.get(parent)!.push(geometry)
  }
  function oval(g:T.Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number,angle=0){
    const r=Math.max(w,h,d)
    const n=r>.32?24:r>.11?14:8
    const shape=new T.SphereGeometry(1,n,n*.75|0)
    add(g,shape.scale(w,h,d).rotateZ(angle).translate(x,y,z),color)
  }
  function ring(g:T.Group,color:number,x:number,y:number,z:number,r:number,tube:number,flat=false){
    const shape=new T.TorusGeometry(r,tube,6,24)
    if(flat)shape.rotateX(PI/2)
    add(g,shape.translate(x,y,z),color)
  }
  function box(g:T.Group,color:number,x:number,y:number,z:number,w:number,h:number,d:number,r:number){
    const shape=new RoundedBoxGeometry(w,h,d,2,r)
    if(!shape.index)shape.setIndex(Array.from({length:shape.attributes.position.count},(_,i)=>i))
    add(g,shape.translate(x,y,z),color)
  }
  // Parallel transport a tapered cross-section along each feather, tuft or
  // limb. Radii belong to the knots, so paws can swell past narrow wrists.
  function sweep(g:T.Group,color:number,knots:Knot[],sides=7,depth=1){
    const path=new T.CatmullRomCurve3(knots.map(([x,y,z])=>new T.Vector3(x,y,z)),false,'catmullrom',.48)
    const steps=(knots.length-1)*(sides>=12?5:3)
    const pos:number[]=[], faces:number[]=[]
    let axis=new T.Vector3(0,0,1)
    if(Math.abs(path.getTangent(0).z)>.97) axis.set(1,0,0)
    for(let i=0;i<=steps;i++){
      const f=i/steps, at=path.getPoint(f), along=path.getTangent(f)
      const across=new T.Vector3().crossVectors(axis,along).normalize()
      axis=new T.Vector3().crossVectors(along,across).normalize()
      const u=f*(knots.length-1), j=Math.min(knots.length-2,Math.floor(u))
      const radius=T.MathUtils.lerp(knots[j][3],knots[j+1][3],u-j)
      for(let k=0;k<sides;k++){
        const a=k*2*PI/sides
        const p=at.clone().addScaledVector(across,radius*cos(a)).addScaledVector(axis,radius*sin(a)*depth)
        pos.push(p.x,p.y,p.z)
        if(i<steps){
          const start=i*sides+k, next=i*sides+(k+1)%sides
          faces.push(start,next,start+sides, next,next+sides,start+sides)
        }
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setIndex(faces)
    geo.computeVertexNormals()
    add(g,geo,color)
    return geo
  }

  const chest=joint(root,'Breast')
  const head=joint(chest,'Head',owl?0:-.118,owl?1.742:1.548,.018)
  const jaw=joint(head,'Jaw',0,owl?-.098:-.133,owl?.464:.359)
  const scarf=joint(chest,'Kerchief',owl?-.1:-.115,owl?1.31:1.226,owl?.389:.29)
  const eyes:T.Group[]=[], pupils:T.Group[]=[], ears:T.Group[]=[], wings:T.Group[]=[]
  const smile=owl?null:joint(head,'Smile')
  const sides=[-1,1]
  const feathers=[0xd29f6b,0xf2d5aa,0xbd895e,0xffebc2]
  let tail:T.Group, hands:T.Group, flame:T.Group, bag:T.Group
  if(owl){
    oval(chest,cream,0,.749,0,.633,.618,.343)
    const coat=new T.SphereGeometry(1,32,24,0,PI*2,0,2.29)
    add(chest,coat.scale(.71,.659,.454).translate(0,.936,0),pine)
    for(const dy of [0,.037]){
      const hem=new T.TorusGeometry(1,.031,6,48)
      add(chest,hem.scale(.539+dy*.77,.348+dy*.49,.536).rotateX(PI/2).translate(0,.505+dy,0),dy?brass:gold)
    }
    for(let i=-5;i<=5;i++){
      const x=i*.084
      oval(chest,i%2?cream:snow,x,.355+x*x*.66,.25-x*x*.51,.076,.108,.035,x*.35)
    }
    oval(chest,fern,0,1.264,0,.714,.239,.413)
    for(const s of sides){
      // Feet stay on the paving even when he inclines his head.
      oval(root,caramel,s*.252,.147,0,.13,.15,.124)
      for(let i=-1;i<=1;i++){
        const x=s*.252+i*.094
        oval(root,cream,x,.075,.103,.073,.071,.142)
        sweep(root,cocoa,[[x,.086,.188,.046],[x+i*.012,.074,.24,.029],[x+i*.019,.017,.27,.002]])
      }
      sweep(chest,brass,[[s*.667,1.248,.155,.021],[s*.446,1.12,.366,.026],[0,1.244,.451,.019]])
      const wing=joint(chest,'Wing '+s,s*.549,1.218,0)
      wings.push(wing)
      oval(wing,0xbb8c68,s*.097,-.36,-.04,.227,.442,.245,s*.213)
      for(let row=0;row<3;row++){
        for(let n=0;n<4;n++){
          const a=n*.074,y=-.49+row*.192+a*.29
          const x=.031+a, z=.148-.021*n+.026*row
          sweep(wing,feathers[(row+n)%4],[[s*x,y+.16,z-.064,.041],
            [s*(x+.038),y,z,.095],[s*(x+.089),y-.315+.025*n,z-.04,.003]],7,.61)
        }
      }
      oval(wing,fern,s*.049,-.019,0,.21,.139,.236,s*.286)
    }
    // A stitched waistcoat with a gilt curling sprig down the open side.
    sweep(chest,caramel,[[-.105,1.247,.415,.019],[-.111,.854,.459,.018],[-.142,.507,.342,.012]])
    for(let i=0;i<3;i++)oval(chest,gold,-.038,1.043-.174*i,.461-.007*i*i,.045,.045,.034)
    sweep(chest,brass,[[-.308,.565,.333,.016],[-.358,.767,.388,.014],[-.324,.98,.405,.008]])
    for(let i=0;i<5;i++){
      oval(chest,gold,-.345+(i%2?-.049:.049),.667+i*.069,.383+i*.008,.025,.057,.014,i%2?.81:-.81)
    }
    // Small feather collars around the eyes, then the white breast ruff.
    oval(head,0xb57b4e,0,.004,-.026,.526,.482,.413)
    for(let i=0;i<22;i++){
      const a=i*2*PI/22
      oval(head,feathers[i%4],.437*cos(a),.364*sin(a),.14,.067,.123,.085,a-PI/2)
    }
    for(let i=-4;i<=4;i++){
      const x=i*.084,y=.069*Math.abs(i)
      sweep(head,i%2?cream:snow,[[x,-.166+y*.7,.315,.071],[x,-.342+y*.7,.334,.093],[x*1.04,-.483+y*.8,.381,.001]],8,.73)
    }
    for(const s of sides){
      oval(head,snow,s*.196,.044,.282,.294,.296,.137)
      for(let i=-3;i<=3;i++){
        const a=i*.44
        oval(head,i%2?snow:cream,s*(.182+.216*cos(a)),.043+.239*sin(a),.322,.062,.114,.048,s*a-PI/2)
      }
      const eye=joint(head,'Eye '+s,s*.196,.08,.398)
      eyes.push(eye)
      oval(eye,cocoa,0,0,0,.124,.127,.036)
      oval(eye,0xfc930f,0,-.005,.019,.105,.11,.039)
      oval(eye,gold,0,-.032,.04,.094,.076,.023)
      const pupil=joint(eye,'Gaze',0,.004,.057)
      pupils.push(pupil)
      oval(pupil,dark,0,0,0,.067,.086,.021)
      oval(pupil,0xffffff,-.018,.042,.02,.024,.024,.01)
      oval(pupil,cream,.034,-.021,.02,.009,.01,.007)
      ring(head,cocoa,s*.163,-.076,.511,.112,.015)
      ring(head,gold,s*.163,-.075,.521,.111,.009)
      sweep(head,brass,[[s*.275,-.076,.512,.012],[s*.433,.003,.293,.013],[s*.488,.05,.116,.009]])
    }
    sweep(head,gold,[[-.061,-.044,.522,.014],[0,-.021,.54,.014],[.061,-.044,.522,.014]])
    sweep(head,0x402529,[[0,-.014,.427,.04],[0,-.076,.476,.064],[0,-.167,.519,.003]],10)
    oval(jaw,0x291c21,0,-.031,.01,.047,.051,.054)

    // The postbag hangs from his shoulder, with folded rolls and lavender.
    sweep(chest,saddle,[[-.392,1.392,.216,.074],[-.083,1.209,.431,.071],[.403,.851,.427,.063]],9,.48)
    bag=joint(chest,'Postbag',.393,.961,.371)
    for(let i=-1;i<=1;i++){
      const x=i*.109
      sweep(bag,cream,[[x,-.097,.011,.034],[x*1.56,.179+.057*(i===0?1:0),.027,.052]])
      oval(bag,caramel,x*1.56,.184+.057*(i===0?1:0),.027,.052,.013,.055)
    }
    for(let i=0;i<3;i++){
      const x=.137+i*.058
      sweep(bag,pine,[[.135,-.033,.028,.011],[x,.206,.044,.009],[x+.025,.304-i*.025,.003,.002]])
      for(let j=0;j<4;j++)oval(bag,j%2?0xc292da:0x8654a2,x+(j%2)*.03,.181+j*.032-.019*i,.041,.027,.024,.022)
    }
    box(bag,0x60281a,0,-.214,.036,.51,.441,.219,.081)
    box(bag,saddle,0,-.113,.139,.495,.207,.088,.041)
    box(bag,0x743618,0,-.235,.177,.084,.233,.031,.012)
    ring(bag,gold,0,-.189,.201,.055,.012)
    for(let j=-5;j<=5;j++)oval(bag,caramel,.039*j,-.189,.176,.012,.005,.009)
    oval(bag,gold,-.248,-.275,.158,.076,.098,.068)
    ring(bag,gold,-.248,-.333,.158,.082,.015,true)
    oval(bag,brass,-.248,-.36,.158,.026,.028,.026)
  } else {
    tail=joint(chest,'Brush',.24,.533,-.233)
    const coil:Knot[]=[[0,0,0,.135],[.333,.082,0,.256],[.555,.303,.017,.29],
      [.546,.656,.024,.252],[.479,.996,0,.279],[.651,1.237,0,.279],
      [.981,1.228,0,.226],[1.066,.986,0,.178],[.935,.885,.036,.097],[.854,.94,.04,.005]]
    // Vary guard-hair colors along the spiral while preserving its silhouette.
    const strands=52
    const brush=sweep(tail,rust,coil,strands,.79)
    const colors=brush.getAttribute('color')
    const tip=new T.Color(honey), base=new T.Color(0x9d2b0d), shade=new T.Color()
    for(let i=0;i<colors.count;i++){
      const a=i%strands*PI*2/strands, t=Math.floor(i/strands)*strands/colors.count
      const fleck=.079*sin(a*17+sin(t*12))+.054*cos(a*9+t*6)
      shade.lerpColors(base,tip,.14+.32*t+.17*sin(a*4+1.4*t)+fleck)
      colors.setXYZ(i,shade.r,shade.g,shade.b)
    }
    oval(chest,rust,.009,.736,0,.395,.552,.276)
    oval(chest,cream,-.094,.878,.15,.242,.346,.156)
    for(const s of sides){
      oval(chest,0xaf390f,s*.218,.446,.018,.226,.327,.219,s*.22)
      oval(root,rust,s*.218,.192,.056,.119,.169,.11,-s*.176)
      oval(root,rust,s*.224-.047,.077,.099,.162,.077,.155)
      for(let i=0;i<3;i++)oval(root,saddle,s*.216-.111+i*.051,.051,.226,.034,.034,.042)
    }
    oval(chest,snow,-.034,.753,.197,.401,.362,.166)
    for(let i=-6;i<=6;i++){
      const a=i*.238
      oval(chest,cream,-.034+.364*sin(a),.721-.29*cos(a),.254,.062,.066,.048)
    }
    oval(chest,snow,-.035,.762,.257,.366,.336,.124)
    for(const s of sides){
      sweep(chest,brass,[[-.041,.505,.342,.009],[s*.104-.052,.567,.366,.008],[s*.14-.052,.665,.363,.004]])
      for(let i=0;i<4;i++)oval(chest,brass,-.05+s*(.064+.032*i),.553+i*.034,.367,.013,.037,.01,s*(i%2?-.81:.28))
    }
    oval(chest,cream,.02,.973,.02,.356,.066,.318,-.075)
    oval(chest,snow,.406,.967,.074,.147,.083,.071,.74)
    oval(chest,snow,.438,.896,.078,.138,.074,.076,-.434)
    oval(chest,cream,.334,.943,.129,.056,.065,.053)
    sweep(chest,snow,[[.391,.902,.117,.038],[.521,.777,.131,.065],[.603,.736,.132,.004]])

    oval(head,rust,0,.015,0,.378,.344,.296)
    oval(head,honey,-.009,-.024,.204,.315,.237,.119)
    oval(head,cream,0,-.099,.207,.285,.192,.129)
    for(const s of sides){
      const ear=joint(head,'Ear '+s,s*.238,.178,-.003)
      ears.push(ear)
      sweep(ear,rust,[[0,0,0,.109],[s*.048,.123,.01,.096],[s*.124,.276,.014,.002]],10,.76)
      sweep(ear,cocoa,[[.006*s,.033,.069,.051],[s*.053,.133,.071,.05],[s*.104,.236,.037,.001]],9,.42)
      const eye=joint(head,'Eye '+s,s*.155,.026,.307)
      eyes.push(eye)
      oval(eye,cocoa,0,.009,0,.053,.067,.023,s*.083)
      const pupil=joint(eye,'Gaze',0,.013,.016)
      pupils.push(pupil)
      oval(pupil,dark,0,.005,.001,.038,.054,.013)
      oval(pupil,snow,-.011,.031,.015,.015,.015,.008)
      sweep(smile!,dark,[[s*.079,.017,.324,.005],[s*.138,.048,.321,.014],
        [s*.188,.046,.305,.015],[s*.228,.008,.286,.003]],9)
      sweep(head,cocoa,[[s*.085,.108,.284,.006],[s*.15,.134,.274,.016],[s*.211,.121,.242,.002]])
      oval(head,0xef7540,s*.21,-.065,.283,.071,.035,.023)
    }
    oval(jaw,cocoa,0,-.005,-.009,.083,.074,.023)
    oval(jaw,0xf57158,0,-.043,.01,.043,.032,.012)
    for(const s of sides){
      oval(head,snow,s*.025,-.112,.373,.022,.035,.019)
      oval(head,cream,s*.056,-.069,.337,.108,.058,.055,s*.165)
    }
    oval(head,cocoa,0,-.023,.398,.044,.035,.028)
    oval(head,0xeea670,-.011,-.011,.425,.016,.008,.006)
    const toque=joint(head,'Toque',0,.235,-.015)
    toque.rotation.z=-.24
    oval(toque,snow,0,.107,0,.243,.176,.226)
    oval(toque,scarlet,0,.017,0,.255,.077,.235)
    ring(toque,wine,0,.002,0,.226,.019,true)
    for(let i=0;i<7;i++){
      const a=i*2*PI/7
      oval(toque,i%2?snow:cream,.176*cos(a),.244,.152*sin(a),.147,.155,.142,.197*cos(a))
    }
    oval(toque,snow,0,.298,0,.187,.151,.153)

    hands=joint(chest,'Offering',0,1.119,.146)
    sweep(hands,rust,[[-.229,.012,-.081,.107],[-.353,-.14,-.14,.098],[-.699,-.159,-.1,.073]],11)
    sweep(hands,rust,[[.2,.014,.014,.11],[.109,-.146,.174,.102],[-.216,-.238,.218,.106],[-.535,-.157,.218,.071]],14)
    oval(hands,0x982c0f,-.546,-.154,.208,.121,.063,.068,.08)
    oval(hands,saddle,-.7,-.15,-.093,.122,.061,.063)
    const cake=joint(hands,'Birthday cake',-.707,-.084,.05)
    oval(cake,brass,0,-.012,0,.342,.043,.326)
    ring(cake,gold,0,.003,0,.337,.015,true)
    const layer=(r:number,y:number,h:number,color:number)=>{
      add(cake,new T.CylinderGeometry(r,r,h,24).translate(0,y,0),color)
    }
    layer(.258,.138,.225,0xe78c3e)
    layer(.261,.132,.033,0xb51c2c)
    layer(.269,.237,.053,snow)
    for(let i=0;i<15;i++){
      const a=i*2*PI/15
      oval(cake,cream,.251*cos(a),.221,.251*sin(a),.037,.047+.014*sin(4*i),.034)
      if(i%2===0){
        oval(cake,snow,.196*cos(a),.275,.196*sin(a),.053,.056,.051)
        oval(cake,scarlet,.196*cos(a),.303,.196*sin(a),.039,.037,.037)
      }
    }
    layer(.021,.363,.218,gold)
    flame=joint(cake,'Flame',0,.472,0)
    sweep(flame,0xff9208,[[0,0,0,.023],[0,.039,0,.045],[-.008,.079,0,.035],[.015,.144,0,.003]],10)
    oval(flame,0xffffce,0,.048,.035,.029,.05,.024)
  }
  const spread=owl?.359:.297
  for(const s of sides)sweep(scarf,wine,[[0,.021,0,.069],[s*spread*.59,.061,-.078,.078],
    [s*spread,.096,-.196,.065],[s*spread,.119,-.297,.001]],11,.86)
  oval(scarf,scarlet,0,.012,.017,.073,.08,.062)
  for(const s of sides) sweep(scarf,s===1?scarlet:wine,
    [[0,.007,.021,.039],[s*.055,-.095,.041,.055],[s*.112,-.208,.062,.004]],7,.6)

  // Each independently animated joint gets one draw regardless of the number
  // of feathers, stitches, berries or curls attached to it.
  const parts:T.BufferGeometry[]=[]
  for(const [parent,shapes] of batches){
    const merged=mergeGeometries(shapes)
    shapes.forEach(shape=>shape.dispose())
    const mesh=new T.Mesh(merged,finish)
    mesh.castShadow=mesh.receiveShadow=true
    parent.add(mesh)
    parts.push(merged)
  }
  batches.clear()
  function update(t:number,relativeX:number,talking:boolean,motion:boolean){
    const time=motion?t:0
    const close=1-smoothstep(Math.abs(relativeX),1.4,5)
    const look=clamp(relativeX*.56,-1,1)
    const breath=sin(time*2.714), answer=talking?sin(time*13.6):0
    const blink=smoothstep(Math.abs((time+.71)%3.64-3.12),0,.11)
    chest.position.y=.012*breath
    chest.rotation.z=.012*breath-.024*close*look
    head.rotation.y=(owl?.46:.39)*look+(owl?0:-.21)+.038*sin(time*1.7)
    head.rotation.x=.1*close+answer*.048+.022*breath
    head.rotation.z=(owl?.169:.105)*look*close+.031*sin(time*1.583)
    jaw.position.y=(owl?-.098:-.133)-(talking?.023*(1+answer):0)
    scarf.rotation.z=.057*sin(time*3.37)+.041*answer
    if(smile)smile.visible=talking || (motion && close>.62 && sin(time*2.28)>.62)
    for(let i=0;i<2;i++){
      eyes[i].visible=!smile?.visible
      eyes[i].scale.y=.085+.915*blink
      pupils[i].position.x=look*(owl?.026:.011)
      if(owl)wings[i].rotation.z=sides[i]*(.041+.028*breath+(i===0?.354:.14)*close+(talking?.136+.113*answer:0))
      else ears[i].rotation.z=sides[i]*(.084*breath+close*.098+.19*Math.max(0,sin(time*3.4+i))**19)
    }
    if(owl){
      bag.rotation.z=.075+.031*breath+.045*answer
    }else{
      tail.rotation.z=.035+.116*sin(time*2.29)+.047*sin(time*4.64)+close*.069
      hands.position.y=1.119+.082*close+.014*breath+.012*answer
      hands.rotation.z=-.035*close+.011*breath
      flame.rotation.z=.167*sin(time*7.4)+.096*sin(time*12.1)
    }
  }
  update(0,-3,false,false)
  return {root,update,dispose(){
    root.removeFromParent()
    parts.forEach(part=>part.dispose())
    finish.dispose()
  }}
}
