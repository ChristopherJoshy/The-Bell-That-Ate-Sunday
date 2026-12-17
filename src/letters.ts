import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

let source: Promise<T.Group> | undefined
export function loadPost() {
  return source ??= new GLTFLoader().loadAsync('/models/letters.glb').then(({scene}) => {
    scene.traverse(node => {
      if(node instanceof T.Mesh)node.castShadow=node.receiveShadow=true
    })
    return scene
  }).catch(error => {
    source=undefined
    throw error
  })
}

// Shared geometry and vertex colours. Only the transforms belong to the room.
export function letterPost(model:T.Group, x:number, y:number, shelf:boolean){
  if(shelf){
    // Prop the envelope against the right upright on the upper cake shelf.
    const root=model.getObjectByName('NellLetter')!.clone()
    root.scale.setScalar(.69)
    root.rotation.set(-.12,0,.13)
    root.position.set(x+1.025,y+1.835,-2.06)
    return {root}
  }
  const root=model.clone()
  root.position.set(x,y,-1.16)
  root.rotation.y=-.13
  const flag=root.getObjectByName('MailFlag')!
  flag.rotation.z=-.48
  return {root, update(dt:number,near:number,motion:boolean){
    const angle=-.48+1.77*near
    flag.rotation.z=motion?T.MathUtils.damp(flag.rotation.z,angle,12,dt):angle
  }}
}
