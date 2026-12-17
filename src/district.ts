import type { Input } from './input'

type Block = {
  x:number, z:number, w:number, d:number,
  kind:'home'|'stall'|'fountain'|'tree'|'chapel'|'bakery'
}
export type District = {
  id:number, name:string, width:number, depth:number, blocks:Block[]
}
export type StreetPosition = { x:number, z:number, heading:number }

export const districtNames:Record<number,string>={
  0:'Belfry Square', 1:'Lantern Bazaar', 3:'Cathedral Close', 7:'Sunday Green',
}
export const stairs=2.85
export const arrive=():StreetPosition=>({x:2.6,z:11,heading:Math.PI/2})

export function district(id:number):District {
  const blocks:Block[]=[]
  const place=(kind:Block['kind'],x:number,z:number,w:number,d:number)=>blocks.push({kind,x,z,w,d})
  const north:Block['kind'][]=id===7?['tree','tree','bakery','home','tree']:
    id===3?['home','tree','chapel','tree','home']:
    id===1?['home','stall','bakery','stall','home']:['home','bakery','chapel','home','tree']
  for(let i=0;i<5;i++){
    const x=4+i*6
    const type=north[i]
    place(type,x,3,type==='tree'?1.4:4.65,type==='stall'?2.6:3.8)
    const south=id===7||i%2===0?'tree':id===1?'stall':'home'
    place(south,x,19,south==='tree'?1.5:4.4,south==='tree'?1.5:3.2)
  }
  place('fountain',16,11,3.8,3.8)
  place('stall',7.5,7.6,3.8,2.1)
  if(id===1||id===0)place('stall',24.5,14.6,3.8,2.2)
  if(id===3||id===7)place('tree',21,15,1.45,1.45)
  if(id!==1)place('tree',5,15,1.4,1.4)
  return {id,name:districtNames[id],width:32,depth:22,blocks}
}

// Keep a clear path either side of the fountain. Sliding along one axis
// makes an oblique approach to a stall stop flush with the counter.
export function walkable(town:District,u:number,v:number){
  return u>=.58&&u<=town.width-.58&&v>=.58&&v<=town.depth-.58&&
    town.blocks.every(b=>Math.abs(u-b.x)>=b.w/2+.37||Math.abs(v-b.z)>=b.d/2+.37)
}

export function walk(street:StreetPosition, town:District, input:Input, pace:number) {
  const dx=+input.down('right')-+input.down('left')
  const dz=+input.down('down')-+input.down('up')
  if(!dx&&!dz)return 0
  const speed=pace/60/Math.hypot(dx,dz)
  street.heading=Math.atan2(dx,dz)
  const {x,z}=street
  if(walkable(town,x+dx*speed,z))street.x+=dx*speed
  if(walkable(town,street.x,z+dz*speed))street.z+=dz*speed
  return Math.hypot(street.x-x,street.z-z)*60
}
