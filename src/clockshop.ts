import * as T from 'three'

const {PI,sin,cos}=Math
const tau=2*PI

// The merchant stands in the gap between the two display cases. Keep the
// crown, its filigree and the hanging stock on different depth planes.
export function clockshop(scene:T.Scene,cx:number){
  const root=new T.Group()
  root.name='The watchmaker'
  root.position.x=cx
  scene.add(root)
  const shapes={
    board:new T.BoxGeometry(),
    bead:new T.SphereGeometry(.5,9,6),
    gem:new T.OctahedronGeometry(.5),
    rim:new T.TorusGeometry(.472,.028,5,34),
    dial:new T.CylinderGeometry(.5,.5,1,40).rotateX(PI*.5),
    vial:new T.CylinderGeometry(.31,.5,1,9),
  }
  const material=new T.MeshStandardMaterial({roughness:.6,metalness:.18})
  const dark=0x2c1520, wood=0x72331f,oak=0xa75428,amber=0xd78133
  const blue=0x133243, brass=0xd78a30, gold=0xffca62, cream=0xffecb7
  const red=0xa42630
  type Kind=keyof typeof shapes
  const batches=new Map<Kind,{matrix:T.Matrix4,color:T.Color}[]>()
  const o=new T.Object3D()
  function put(k:Kind,x:number,y:number,z:number,w:number,h:number,d:number,color:number,a=0){
    o.position.set(x,y,z)
    o.scale.set(w,h,d)
    o.rotation.z=a
    o.updateMatrix()
    if(!batches.has(k))batches.set(k,[])
    batches.get(k)!.push({matrix:o.matrix.clone(),color:new T.Color(color)})
  }
  function rod(x:number,y:number,u:number,v:number,z:number,d:number,color:number){
    put('board',(x+u)/2,(y+v)/2,z,Math.hypot(x-u,y-v)+d*.4,d,d,color,Math.atan2(v-y,u-x))
  }
  function star(x:number,y:number,z:number,r:number){
    put('gem',x,y,z,r*.31,r,r*.23,gold)
    put('gem',x,y,z,r*.72,r*.31,r*.23,gold)
    put('bead',x,y,z+.021,r*.25,r*.25,r*.17,cream)
  }

  // Deep teal lining and padded diamonds. The darker backing separates
  // the owl's pale silhouette from the brighter houses in the distance.
  put('board',0,1.42,-2.83,4.5,2.83,.13,blue)
  for(let i=-8;i<=8;i++){
    const x=i*.264
    put('board',x,1.4,-2.748,.255,2.8,.041,i%2?0x173843:0x224451)
    for(let j=0;j<4;j++)if((i+j)%2===0)star(x,.88+.48*j,-2.695,.102)
  }
  for(const s of [-1,1]){
    const post=s*2.301
    for(const dx of [-.079,0,.079]){
      put('board',post+dx,1.51,-2.297,.037,3,.055,dx?brass:amber)
    }
    for(const y of [.145,.32,.96,2.16,2.61]){
      put('board',post,y,-2.25,.281,.111,.31,dark)
      put('board',post,y+.047,-2.218,.304,.041,.32,brass)
      put('gem',post,y,-2.041,.084,.097,.104,gold)
    }
    put('board',post,3.373,-2.11,.093,.851,.096,brass)
    put('bead',post,3.768,-2.107,.18,.197,.196,gold)
    put('gem',post,3.93,-2.107,.121,.214,.104,brass)
    rod(post,1.857,s*1.51,2.786,-2.457,.146,wood)
    rod(post,1.857,s*1.51,2.786,-2.37,.034,brass)

    // Fluted cabinets, inset brass pulls and a band of patterned velvet.
    const center=s*1.612
    put('board',center,.354,-2.08,1.248,.708,.714,dark)
    for(let j=-2;j<=2;j++){
      const x=center+j*.234
      put('board',x,.357,-1.703,.228,.601,.073,j%2?wood:oak)
      put('board',x-.078,.349,-1.661,.017,.569,.015,amber)
    }
    for(const y of [.102,.669]){
      put('board',center,y,-2,1.349,.095,.87,wood)
      put('board',center,y+.043,-1.552,1.355,.033,.032,gold)
    }
    put('board',center,.446,-1.595,.564,.413,.078,red)
    put('board',center,.277,-1.595,.387,.387,.079,red,PI/4)
    put('rim',center,.396,-1.536,.27,.27,.682,gold)
    star(center,.396,-1.488,.213)
    for(const side of [-1,1]){
      put('bead',center+side*.442,.427,-1.639,.119,.119,.119,brass)
      put('rim',center+side*.442,.376,-1.569,.113,.129,.694,gold)
    }
    // Two chased wings frame the shop's clock crest.
    for(let j=0;j<4;j++){
      const h=3.45-j*.086
      put('bead',s*(.626-j*.04),h,-1.622,.868-j*.117,.136,.109,j%2?brass:gold,s*.304)
      put('bead',s*(.639-j*.041),h-.02,-1.56,.617-j*.081,.041,.023,amber,s*.304)
    }
  }

  // A staggered row of apothecary bottles, each with a neck, stopper and label.
  for(const [x,y,h,c] of [[-2.07,.72,.54,0x1ca2ad],[-1.837,.72,.374,0x974b96],[-1.072,.72,.376,0x5fbb64],[2.071,.72,.445,0x61bdb1]]){
    const r=h*.42
    put('vial',x,y+h*.29,-1.785,r,h*.58,r,c)
    put('bead',x,y+h*.563,-1.785,r*.61,h*.219,r*.61,c)
    put('board',x,y+h*.727,-1.798,r*.34,h*.276,r*.34,c)
    put('board',x,y+h*.898,-1.798,r*.575,h*.122,r*.526,brass)
    put('board',x,y+h*.32,-1.695,r*.664,h*.218,.029,cream)
  }
  for(let i=0;i<11;i++){
    const x=(i-5)*.446
    const y=2.713
    put('bead',x,y,-1.763,.062,.08,.073,gold)
    put('gem',x,y-.081,-1.76,.085,.13,.058,i%2?brass:amber)
  }
  for(let j=0;j<20;j++){
    const x=(j-10)*.221
    const sag=(u:number)=>2.571+.049*u*u
    rod(x,sag(x),x+.221,sag(x+.221),-2.014,.021,gold)
    if(j%3===1)star(x,sag(x)-.073,-1.945,.153)
  }
  for(const [x,y,r] of [[1.267,2.081,.361],[1.767,2.207,.259],[2.019,1.911,.311]]){
    rod(x,y+r*.5,x,2.734,-2.124,.019,brass)
    put('rim',x,y+r*.573,-2.111,.084,.094,.51,gold)
    put('dial',x,y,-2.09,r,r,.093,brass)
    put('dial',x,y,-2.033,r*.811,r*.811,.037,cream)
    put('rim',x,y,-2.006,r*.921,r*.921,.626,gold)
    rod(x,y,x-r*.184,y+r*.219,-1.995,.024,dark)
    rod(x,y,x+r*.274,y+r*.083,-1.989,.019,dark)
  }

  const dial=3.492
  for(const [r,z,c] of [[.956,-1.701,dark],[.907,-1.63,brass],[.807,-1.55,blue],[.653,-1.494,cream]]){
    put('dial',0,dial,z,r,r,.084,c)
  }
  put('rim',0,dial,-1.459,.709,.709,.791,gold)
  for(let i=0;i<24;i++){
    const a=i*tau/24
    put('board',.271*sin(a),dial+.271*cos(a),-1.436,.019,i%2?.027:.073,.021,dark,-a)
    if(!(i%3))put('bead',.397*sin(a),dial+.397*cos(a),-1.461,.056,.056,.058,gold)
  }
  put('bead',0,dial,-1.358,.097,.097,.078,brass)
  const hands=new T.InstancedMesh(shapes.board,material,2)
  hands.setColorAt(0,new T.Color(blue))
  hands.setColorAt(1,new T.Color(red))
  hands.frustumCulled=false
  root.add(hands)
  for(const [key,batch] of batches){
    const mesh=new T.InstancedMesh(shapes[key],material,batch.length)
    batch.forEach(({matrix,color},i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color)})
    mesh.castShadow=mesh.receiveShadow=true
    root.add(mesh)
  }
  function update(t:number){
    for(let i=0;i<2;i++){
      const a=i?.72+t*.55:-.81+t*.0458
      const r=i?.246:.175
      o.position.set(.5*r*sin(a),dial+.5*r*cos(a),-1.398+i*.014)
      o.rotation.z=-a
      o.scale.set(i?.025:.043,r,.018)
      o.updateMatrix()
      hands.setMatrixAt(i,o.matrix)
    }
    hands.instanceMatrix.needsUpdate=true
  }
  function dispose(){
    root.removeFromParent()
    root.traverse(o=>{if(o instanceof T.InstancedMesh)o.dispose()})
    for(const part of Object.values(shapes))part.dispose()
    material.dispose()
  }
  return {update,dispose}
}
