import type { Input } from './input'

type Block = {
  x:number, z:number, w:number, d:number,
  kind:'home'|'stall'|'fountain'|'tree'|'chapel'|'bakery'
}
export type District = {
  id:number, name:string, width:number, depth:number, blocks:Block[]
  owl?: {x:number,z:number}
}
export type StreetPosition = { x:number, z:number, heading:number }

export const marketId=1
export const districtNames:Record<number,string>={
  0:'Belfry Square', [marketId]:'Lantern Market', 3:'Cathedral Close', 7:'Sunday Green',
}
export const stairs=2.85
export const post={x:26,z:7}
export const bridgeCameraInset=6
// The fixed 64/3-wide view shows 4.67 metres of deck. Allow room for
// the trailing scarf to leave the frame before crossing to the roof.
export const bridgeEdge=32/3-bridgeCameraInset
export const bridgeExit=6.5
export const arrive=():StreetPosition=>({x:2.6,z:11,heading:Math.PI/2})

export function district(id:number):District {
  const blocks:Block[]=[]
  const place=(kind:Block['kind'],x:number,z:number,w:number,d:number)=>blocks.push({kind,x,z,w,d})
  const north:Block['kind'][]=id===7?['tree','tree','bakery','home','tree']:
    id===3?['home','tree','chapel','tree','home']:
    id===marketId?['home','stall','bakery','stall','home']:['home','bakery','chapel','home','tree']
  for(let i=0;i<5;i++){
    const x=4+i*6
    const type=north[i]
    place(type,x,3,type==='tree'?1.4:4.65,type==='stall'?2.6:3.8)
    const south=id===7||i%2===0?'tree':id===marketId?'stall':'home'
    place(south,x,19,south==='tree'?1.5:4.4,south==='tree'?1.5:3.2)
  }
  place('fountain',16,11,3.8,3.8)
  const owl=id===marketId?{x:7.5,z:9.27}:undefined
  if(owl){
    place('stall',owl.x,7.6,3.8,2.1)
    place('stall',24.5,14.6,3.8,2.2)
  }else{
    place('tree',7.5,7.6,1.5,1.5)
    if(id===0)place('tree',24.5,14.6,1.5,1.5)
  }
  if(id===3||id===7)place('tree',21,15,1.45,1.45)
  if(id!==marketId)place('tree',5,15,1.4,1.4)
  return {id,name:districtNames[id],width:32,depth:22,blocks,owl}
}

export function onDeck(town:District,z:number){
  return z>=town.depth/2-1.4 && z<=town.depth/2+1.4
}

// Save validation checks the floor separately so a pre-update save
// overlapping the newly solid owl or mailbox can still be restored.
export function hasFloor(town:District,u:number,v:number){
  if(u<.58||u>town.width-.58)return onDeck(town,v)&&u>=-8&&u<=town.width+8
  return v>=.58&&v<=town.depth-.58&&
    town.blocks.every(b=>Math.abs(u-b.x)>=b.w/2+.37||Math.abs(v-b.z)>=b.d/2+.37)
}

export function walkable(town:District,u:number,v:number){
  return hasFloor(town,u,v)&&Math.hypot(u-post.x,v-post.z)>=.93&&
    (!town.owl||Math.hypot(u-town.owl.x,v-town.owl.z)>=1.7)
}

export function walk(street:StreetPosition, town:District, input:Input, pace:number) {
  const leaving=street.x < -bridgeEdge ? -1 : street.x > town.width+bridgeEdge ? 1 : 0
  const dx=(+input.down('right')-+input.down('left'))||leaving
  const dz=+input.down('down')-+input.down('up')
  if(!dx&&!dz)return 0
  const speed=pace/60/Math.hypot(dx,dz)
  street.heading=Math.atan2(dx,dz)
  const {x,z}=street
  if(walkable(town,x+dx*speed,z))street.x+=dx*speed
  if(walkable(town,street.x,z+dz*speed))street.z+=dz*speed
  return Math.hypot(street.x-x,street.z-z)*60
}
