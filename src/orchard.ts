import * as T from 'three'

// One bark atlas. The limbs use the unmarked upper strip, while the trunk
// unwraps all the way from the buttresses to the crown.
function bark(random:()=>number) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=768
  const c=canvas.getContext('2d')!
  c.fillStyle='#684031'
  c.fillRect(0,0,768,768)
  for(let i=0;i<1450;i++){
    const x=random()*768, y=random()*1040-270, w=1+random()**3*15
    const h=25+random()*260, bend=(random()-.5)*44
    const shade=random()
    c.fillStyle=shade<.3?'#210f1a85':shade<.75?'#461c1e58':'#df97604d'
    c.beginPath()
    c.moveTo(x,y)
    c.bezierCurveTo(x+bend,y+h*.26,x-bend,y+h*.76,x,y+h)
    c.bezierCurveTo(x+w-bend,y+h*.76,x+w+bend,y+h*.26,x,y)
    c.fill()
  }
  for(let i=0;i<24;i++){
    const x=random()*768, y=random()*768
    for(let n=4;n>=1;n--){
      c.beginPath()
      c.ellipse(x,y,2.1*n,6.7*n,.12,0,Math.PI*2)
      c.lineWidth=1.9
      c.strokeStyle=n%2?'#24101ac4':'#cf85508a'
      c.stroke()
    }
  }
  for(let i=0;i<2300;i++){
    const x=random()*768, y=random()*768
    c.strokeStyle=random()<.45?'#f1b06b50':'#25162374'
    c.lineWidth=.65+random()*1.8
    c.beginPath()
    c.moveTo(x,y)
    c.lineTo(x+random()*5-2,y+random()*27)
    c.stroke()
  }
  // Small pools of warm light between the cooler ridges of the bark.
  for(let i=0;i<105;i++){
    const x=random()*768, y=random()*768
    const g=c.createRadialGradient(x,y,0,x,y,5+random()*42)
    g.addColorStop(0,'#ffb26965')
    g.addColorStop(1,'#ffb26900')
    c.fillStyle=g
    c.fillRect(x-48,y-48,96,96)
  }
  // Uneven knife cuts, dark upper lip, exposed sapwood below. The notecard
  // lifts above these marks as Pip steps under the boughs.
  c.translate(427,501)
  c.scale(.74,.76)
  c.rotate(-.08)
  c.lineJoin='round'
  const cut=new Path2D('M-72 33 L-68 -32 -42 -30 -30 -15 -38 -2 -69 3 M-17 3 L14 5 M2 -13 L-2 19 M25 32 L32 -29 66 30 74 -35')
  for(const [color,width,dy] of [['#351419',13,-2],['#bd7246',9,3],['#ffce86',5,0]] as const){
    c.save()
    c.translate(0,dy)
    c.strokeStyle=color
    c.lineWidth=width
    c.stroke(cut)
    c.restore()
  }
  const texture=new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}

type Knot=[number,number,number,number] // position and local radius
export function orchard(scene:T.Scene, art:Record<string,T.Texture>){
  let seed=417
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const tree=new T.Group()
  tree.name='The orchard maple'
  tree.position.set(16.25,5.25,-2.4)
  scene.add(tree)
  const vertices:number[]=[], uv:number[]=[], faces:number[]=[]
  const sprays:{x:number,y:number,z:number,size:number,angle:number,side:number}[]=[]
  function limb(knots:Knot[], trunk=false){
    const path=new T.CatmullRomCurve3(knots.map(([x,y,z])=>new T.Vector3(x,y,z)),false,'catmullrom',.49)
    const sides=trunk?36:10, steps=(knots.length-1)*4, offset=vertices.length/3
    const phase=random()*6
    for(let j=0;j<=steps;j++){
      const t=j/steps, center=path.getPoint(t), dir=path.getTangent(t)
      // Keep the broad trunk cross sections from pinching inside a bend.
      if(trunk) dir.lerp(new T.Vector3(0,1,0),.82).normalize()
      const side=new T.Vector3(dir.y,-dir.x,0).normalize()
      const front=new T.Vector3().crossVectors(side,dir)
      const k=Math.min(knots.length-2,Math.floor(j/4))
      const radius=T.MathUtils.lerp(knots[k][3],knots[k+1][3],j/4-k)
      for(let i=0;i<=sides;i++){
        const u=i/sides, a=(u-.5)*Math.PI*2
        const r=radius*(1+.057*Math.cos(7*a+3*t+phase)+.042*Math.sin(11*a-5*t))
        const point=center.clone().addScaledVector(front,Math.cos(a)*r).addScaledVector(side,Math.sin(a)*r)
        vertices.push(point.x,point.y,point.z)
        uv.push(u,trunk?t:.54+.45*t)
        if(i===sides||j===steps)continue
        const p=offset+j*(sides+1)+i, q=p+sides+1
        faces.push(p,p+1,q,p+1,q+1,q)
      }
    }
  }
  limb([[-.15,-.4,0,1.2],[.15,.48,.06,.96],[.57,1.56,0,.84],[.34,2.6,-.08,.76],
    [.62,3.62,0,.58],[.45,4.42,-.09,.36],[1.02,5.4,-.35,.054]],true)
  for(const side of [-1,1]){
    limb([[.12,.96,.17,.56],[side*.53,.39,.35,.42],[side*1.14,.15,.38,.24],[side*1.84,-.11,.64,.025]])
  }
  function branch(knots:Knot[],side:number,size:number){
    limb(knots)
    for(let i=knots.length-2;i<knots.length;i++){
      const [x,y,z]=knots[i]
      for(const angle of [-.74,.16,1.02]){
        sprays.push({x,y,z:z+random()*.59-.18,side,angle:side*(angle+random()*.32),size:size*(.68+random()*.39)})
      }
    }
  }
  branch([[.25,2.05,0,.55],[-.69,2.86,.09,.42],[-1.53,3.03,.2,.29],[-2.42,3.53,.1,.18],[-3.36,3.48,.28,.038]],-1,1.66)
  branch([[-1.52,3.04,.22,.26],[-1.48,3.74,.25,.16],[-1.89,4.53,.54,.055]],-1,1.98)
  branch([[.54,3.36,-.12,.41],[-.35,4.12,-.15,.25],[-.63,5.14,.34,.13],[-1.16,5.55,.27,.05]],-1,1.81)
  branch([[.36,2.74,-.18,.43],[1.64,3.11,.12,.35],[2.34,3.63,-.03,.24],[3.29,3.98,.12,.05]],1,1.83)
  branch([[1.62,3.13,.13,.24],[2.29,3.22,.45,.13],[3.17,3.25,.42,.048]],1,1.32)
  branch([[.47,4.16,.07,.35],[1.41,4.31,.05,.19],[1.93,5.04,-.32,.06]],1,2.15)
  branch([[.48,4.51,0,.26],[.29,5.18,.12,.185],[.41,5.76,.3,.074]],-1,1.63)
  const wood=new T.BufferGeometry()
  wood.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  wood.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  wood.setIndex(faces)
  wood.computeVertexNormals()
  const barkMap=bark(random)
  const timber=new T.MeshLambertMaterial({map:barkMap})
  const limbs=new T.Mesh(wood,timber)
  limbs.castShadow=limbs.receiveShadow=true
  tree.add(limbs)

  // Anchor each spray at the painted twig's base. Mirrored sprays rotate
  // around the stem, keeping shadow cutouts and visible leaves in sync.
  const leaf=new T.PlaneGeometry().translate(.38,.43,0)
  const maple=new T.MeshLambertMaterial({map:art.plant,alphaTest:.32,side:T.DoubleSide})
  const canopy=new T.InstancedMesh(leaf,maple,sprays.length)
  canopy.castShadow=canopy.receiveShadow=true
  canopy.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const stamp=new T.Object3D()
  const colors=[0xffcb82,0xffefa9,0xffb180,0xffdab6,0xce9a9b]
  sprays.forEach((_,i)=>canopy.setColorAt(i,new T.Color(colors[i%colors.length])))
  tree.add(canopy)
  function update(t:number,motion:boolean){
    for(let i=0;i<sprays.length;i++){
      const {x,y,z,side,size,angle}=sprays[i]
      const wind=motion?.035*Math.sin(t*1.86+x*.92)+.016*Math.sin(t*3.14+i):0
      stamp.position.set(x,y,z)
      stamp.rotation.set(.09*Math.cos(i),side>0?.12:Math.PI-.12,side*(angle+wind),'ZXY')
      stamp.scale.set(size,size,1)
      stamp.updateMatrix()
      canopy.setMatrixAt(i,stamp.matrix)
    }
    canopy.instanceMatrix.needsUpdate=true
  }
  update(0,false)
  function dispose(){
    scene.remove(tree)
    wood.dispose()
    timber.dispose()
    barkMap.dispose()
    canopy.dispose()
    leaf.dispose()
    maple.dispose()
  }
  return {update,dispose}
}
