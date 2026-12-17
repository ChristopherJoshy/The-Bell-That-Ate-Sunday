import * as T from 'three'

const {PI,sin,cos}=Math
const tau=2*PI

// The clock over the old awning is now a street clock bolted to the rear
// parapet. Keep the face behind Pip, including during a jump.
export function streetClock(scene:T.Scene,cx:number){
  const root=new T.Group()
  root.name='Winged street clock'
  root.position.set(cx,0,.72)
  scene.add(root)
  const shapes={
    board:new T.BoxGeometry(),
    bead:new T.SphereGeometry(.5,9,6),
    gem:new T.OctahedronGeometry(.5),
    rim:new T.TorusGeometry(.472,.028,5,34),
    dial:new T.CylinderGeometry(.5,.5,1,40).rotateX(PI*.5),
  }
  const material=new T.MeshStandardMaterial({roughness:.6,metalness:.18})
  const dark=0x241a24, brassPatina=0x82512a, amber=0xd78133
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
  function star(x:number,y:number,z:number,r:number){
    put('gem',x,y,z,r*.31,r,r*.23,gold)
    put('gem',x,y,z,r*.72,r*.31,r*.23,gold)
    put('bead',x,y,z+.021,r*.25,r*.25,r*.17,cream)
  }

  // Iron plinth, brass edge strips and a fluted shaft.
  const dial=3.06
  put('board',0,1.45,-1.68,.183,2.91,.18,blue)
  put('board',0,.36,-1.68,.44,.72,.41,blue)
  put('board',0,.073,-1.68,.68,.162,.59,dark)
  for(const [y,w,d] of [[.18,.566,.51],[.71,.528,.476],[.846,.314,.314],
    [2.26,.296,.291],[2.48,.377,.351],[2.57,.531,.38]]){
    put('board',0,y,-1.68,w,.086,d,brassPatina)
    put('board',0,y+.049,-1.68,w+.031,.038,d+.034,brass)
  }
  put('rim',0,.442,-1.464,.316,.316,.55,brass)
  star(0,.442,-1.433,.231)
  for(const s of [-1,1]){
    put('board',s*.073,1.541,-1.59,.026,1.87,.046,brass)
    put('board',s*.183,.439,-1.463,.027,.435,.027,brass)
    put('bead',s*.198,2.596,-1.65,.082,.217,.082,gold,s*.386)
    // The chased wings tuck into the rim, clear of the roof's gear trail.
    for(let j=0;j<4;j++){
      const h=dial-.042-j*.086
      put('bead',s*(.626-j*.04),h,-1.622,.868-j*.117,.136,.109,j%2?brass:gold,s*.304)
      put('bead',s*(.639-j*.041),h-.02,-1.56,.617-j*.081,.041,.023,amber,s*.304)
    }
  }
  put('bead',0,dial+.464,-1.66,.183,.176,.18,brass)
  put('gem',0,dial+.598,-1.66,.125,.234,.116,gold)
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
