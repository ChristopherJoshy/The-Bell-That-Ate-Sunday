import * as T from 'three'

// The artwork is cut along the actual rock line. The floor in the cave
// painting meets y=0, and Pip runs between the rear wall and the rocky lip.
export function tunnel(scene:T.Scene,art:Record<string,T.Texture>,x:number,y:number,deep:boolean,portal?:T.Group){
  const root=new T.Group()
  root.position.set(x,y,0)
  scene.add(root)
  const plane=new T.PlaneGeometry()
  const disposed:(T.Material|T.Texture)[]=[]
  function relief(map:T.Texture,u:number,v:number,z:number,w:number,h:number,tint=0xffffff){
    const mat=new T.MeshBasicMaterial({map,color:tint,alphaTest:.65})
    const mesh=new T.Mesh(plane,mat)
    mesh.scale.set(w,h,1)
    mesh.position.set(u,v,z)
    root.add(mesh)
    disposed.push(mat)
    return mesh
  }

  const tint=deep?0x83bef3:0xffe4ce
  const doorway=portal?.clone()
  const bell=doorway?.getObjectByName('PortalBell')
  const glow=new T.MeshBasicMaterial({map:art.radial,blending:T.AdditiveBlending,transparent:true,
    depthWrite:false,color:portal?0x55ffe9:0xffb249})
  disposed.push(glow)
  const lantern=new T.Mesh(plane,glow)
  root.add(lantern)
  if(doorway){
    // The two side rooms are reached through shallow niches set in the
    // upper terraces. Both flanks slope down to their supporting platform.
    relief(art.gatehouse,-.84,1.95,-2.65,2.72,4.07,tint)
    relief(art.gatehouse,.77,1.75,-2.61,deep?-2.42:-2.77,3.68,tint)
    relief(art[deep?'deep-plant':'plant'],.26,3.81,-2.52,1.99,1.78)
    // Use the dark wall and quartz from the interior of the same cavern.
    const inset=art.cavern.clone()
    inset.repeat.set(.36,.38)
    inset.offset.set(.54,.11)
    inset.needsUpdate=true
    relief(inset,0,1.31,-2.24,2.29,2.9,0x8cabbf)
    doorway.position.z=-1.42
    doorway.traverse(o=>{if(o instanceof T.Mesh)o.castShadow=o.receiveShadow=true})
    root.add(doorway)
    lantern.position.set(.28,1.42,-2.06)
    lantern.scale.set(1.68,2.2,1)
    disposed.push(inset)
  }else{
    relief(art.cavern,-2.27,4.03,-2.3,15.3,10.2,tint)
    // Lit rock high on the near face and a dark bank at boot height
    // gradually occlude the player along the last metre of the path.
    relief(art.gatehouse,3.67,1.13,1.47,4.73,12.47,deep?0x516989:0x9c806e)
    relief(art.gatehouse,4.68,5.03,1.43,5.32,-8.56,deep?0x58667d:0xc39665)
    relief(art[deep?'deep-plant':'plant'],3.52,1.53,1.51,1.38,1.47,deep?0x5189a0:0xbc734f)
    lantern.position.set(-4.54,2.65,-1.94)
    lantern.scale.setScalar(2.58)
  }
  return {
    update(t:number,near:number){
      if(bell)bell.rotation.z=Math.sin(t*2.82)*(.06+.27*near)
      glow.opacity=.16+.19*near+.055*Math.sin(t*2.41)
    },
    dispose(){
      scene.remove(root)
      plane.dispose()
      for(const m of disposed)m.dispose()
    }
  }
}
