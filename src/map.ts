import type { Game } from './game'
import { rooms } from './rooms'
import { bridgeExit, districtNames, marketId, post, stairs } from './district'
import { preferences } from './settings'
import './map.css'

// All distances on the chart are in a 1280 × 460 viewBox. Pausing freezes
// the simulation, so nothing needs to track the WebGL camera or poll the DOM.
function objective({data, room, town, enemies}:Game) {
  if (town) {
    if (data.street && (data.street.x<0 || data.street.x>town.width))return 'Keep walking across the bridge to '+room.name+'.'
    if (town.owl && !data.bought.length) return 'Trade gears with the owl. Cross either bridge to '+room.name+'.'
    if (!data.fountains?.includes(town.id)) return 'Wake the fountain in the square to open a shortcut.'
    return data.fountains.length > 1 ? 'Use the fountain to travel. Either bridge leads to the roofs.' :
      'Wake a second fountain to travel between districts.'
  }
  if (data.ended) return 'Sunday has returned. The rooftops are yours to explore.'
  if (room.gate && !data.gates.includes(data.room)) return 'Leave your echo on one plate. Run to the other.'
  if (room.scene === 'boss') return enemies[0].hp ? 'Dodge the charge. Strike when the shield opens.' : 'Follow the ringing to Sunday Garden.'
  if (room.nell) return 'Find Nell beneath the trees.'
  if (data.room >= 8) return 'Read the message at the top. Both exits lead back.'
  const firstMarket=data.room===0&&!data.seen.includes(marketId)
  return 'Follow Nell’s letters to ' + (firstMarket?districtNames[marketId]:rooms[data.room + 1].name) + '.'
}

const glyph = {
  letter: '<rect x="-12" y="-8" width="24" height="16" rx="2"/><path d="M-11-6 0 2 11-6"/>',
  shop: '<path d="M-11-2 -8-10H8L11-2Q8 4 4-1Q0 4-4-1Q-8 4-11-2ZM-9 1V10H9V1M-3 10V4H3V10M-3-10-4-2M3-10 4-2"/>',
  stairs: '<path d="M-11 9H-5V3H1V-3H7V-9H12M-10-9V-2H-3M-10-2-3-9"/>',
  door: '<path d="M-9 10V-2Q-9-9 0-12Q9-9 9-2V10ZM-4 10V-1Q-4-4 0-6Q4-4 4-1V10"/>',
  lock: '<rect x="-9" y="-2" width="18" height="13" rx="2"/><path d="M-6-2V-6A6 6 0 0 1 6-6V-2M0 3V6"/>',
  boss: '<path d="M0-11 10-7V-1Q10 6 0 12Q-10 6-10-1V-7ZM-5-3 0 3 5-3"/>',
  fountain: '<path d="M-12 2Q0 14 12 2ZM0 2V-9M0 2Q-4-12-10-5M0 2Q4-12 10-5M0 8V11M-6 11H6"/>',
  cake: '<path d="M-10 10V-2H10V10ZM0-2V-8M0-11V-12M-10 2Q-6 7-3 2Q0 6 3 2Q6 7 10 2"/>',
  bell: '<path d="M-10 7C-4 3-11-8 0-9C11-8 4 3 10 7ZM-2 10Q0 13 2 10M0-9V-11"/>'
}
function icon(key:keyof typeof glyph) {
  return `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${glyph[key]}</g>`
}

function marker(x:number,y:number,facing=1) {
  return `<g class="player" transform="translate(${x} ${y})" role="img" aria-label="Pip">
    <circle class="pulse" r="13" fill="none" stroke="currentColor" stroke-width="2"/>
    <circle r="8" fill="currentColor" stroke="#fff9e6" stroke-width="3"/>
    <g transform="translate(0 -44) scale(${facing} 1)" stroke-linejoin="round">
      <path fill="currentColor" d="M-14 8Q-28 1-43 7L-36 11L-41 17Q-28 9-12 17L0 30L14 13Z"/>
      <circle cy="-2" r="23" fill="#fff9e6" stroke="currentColor" stroke-width="3"/>
      <path fill="#123840" d="M-15 0Q-14 16 1 16Q15 16 15 0Z"/>
      <path fill="#ffdc83" d="M2 7a2 3.8 0 1 0 0-7.6A2 3.8 0 0 0 2 7M10 6a1.8 3.5 0 1 0 0-7A1.8 3.5 0 0 0 10 6"/>
      <g fill="#e6ab42" stroke="#193e41" stroke-width="2">
        <circle cy="-16" r="3" fill="none"/>
        <path d="M-14 2Q-14-13 0-13Q12-13 15-3L18-1L-17 5Z"/>
      </g>
      <path d="M-9-3Q-8-8-3-9" fill="none" stroke="#fff4bf" stroke-width="2.3" stroke-linecap="round"/>
    </g></g>`
}

function landmark(x:number,y:number,key:keyof typeof glyph,label:string,active=false) {
  return `<g class="landmark${active?' active':''}" transform="translate(${x} ${y})">
    <circle r="19"/>${icon(key)}<text y="45">${label}</text></g>`
}

// The parapet is the solid line. Gaps stay open underneath the dotted jumps.
function rooftops({room, data, player, enemies, plates}:Game) {
  const {platforms, door, notes, gate, nell} = room
  const top = Math.max(...platforms.map(s=>s.y))
  const rise = Math.min(36, 166 / Math.max(1,top))
  const x = (u:number)=>110 + u * 1060 / room.width
  const y = (v:number)=>219 + (top/2-v)*rise
  let drawing = ''
  platforms.forEach((p,i)=>{
    const a=x(p.x), b=x(p.x+p.w), h=y(p.y), next=platforms[i+1]
    const arches = Math.max(1, Math.round((b-a)/64)), span=(b-a)/arches
    let wall=`M${a} 96V0H${b}V96`
    for(let j=0;j<arches;j++) {
      const u=b-j*span-6, w=span-12
      wall+=`H${u}V47q0 -22 ${-w/2} -31q${-w/2} 9 ${-w/2} 31V96`
    }
    drawing+=`<g transform="translate(0 ${h})">
      <path d="${wall}Z" fill="url(#stone)"/>
      <path class="walk" d="M${a} 0H${b}"/>
      <path class="inlay" d="M${a} 7H${b}"/>
    </g>`
    if(next) {
      const c=x(next.x), k=y(next.y), bend=Math.min(h,k)-Math.min(67,(c-b)*.72+20)
      drawing+=`<path class="jump" d="M${b} ${h-7}Q${(b+c)/2} ${bend} ${c} ${k-7}"/>`
    }
  })
  const sealed = room.scene==='boss' && enemies[0].hp>0
  const locked = gate && !data.gates.includes(data.room)
  function exit(side:number){
    return `<path class="exit" transform="translate(${x(side<0?0:room.width)} ${y(0)}) scale(${side} 1)" d="M13 0H49M36-12 49 0 36 12"/>`
  }
  if(data.room && !sealed)drawing+=exit(-1)
  if(!nell && !locked && !sealed)drawing+=exit(1)
  function site(u:number,v:number,key:keyof typeof glyph,title:string) {
    drawing+=`<path class="stem" d="M${x(u)} ${y(v)}v42"/>`
      +landmark(x(u),y(v)+55,key,title)
  }
  if(districtNames[data.room])site(stairs,0,'stairs',districtNames[data.room])
  if(door)site(door[0],door[1],'door',rooms[door[2]].name)
  if(nell)site(nell,0,'cake','Nell')
  if(sealed)site(enemies[0].x,0,'boss','Warden')
  for(const [u,v] of notes)site(u,v,data.room===9?'cake':'letter',data.room===8?'Carving':data.room===9?'Cakes':'Letter')
  if(gate) {
    if (locked) for(let i=0;i<2;i++)drawing+=`<rect x="${x(gate[i])-16}" y="${y(0)-6}" width="32" height="12" rx="3" fill="${plates[i]?'#148e86':'#cb8d2c'}"/>`
    site(gate[2],0,locked?'lock':'door',locked?'Echo gate':'Open')
  }
  return drawing+marker(x(player.x),Math.max(76,y(player.y)),player.facing)
}

function streets({town, data}:Game) {
  const {width,depth,blocks,id,owl} = town!
  const pos=data.street!
  const x=(u:number)=>240+800*u/width, y=(v:number)=>36+380*v/depth
  let drawing=`<g class="district">
    <rect class="quay" x="240" y="36" width="800" height="380" rx="30"/>
    <path class="street" d="M${x(-bridgeExit)} 226H${x(width+bridgeExit)}M640 140V312"/>
    <circle class="street" cx="640" cy="226" r="86"/>
    <circle class="basin" cx="640" cy="226" r="52"/>
  </g>`
  for(const side of [-1,1]){
    const edge=x(side<0?0:width), span=x(bridgeExit)-x(0)
    drawing+=`<g transform="translate(${edge} 226) scale(${side} 1)">
      <path class="stem" d="M0-20H${span}M0 20H${span}"/>
      <path class="exit" d="M${span+4}-10l11 10-11 10"/></g>`
  }
  for(const b of blocks) {
    if(b.kind==='fountain')continue
    const w=x(b.w)-x(0),h=y(b.d)-y(0)
    drawing+=`<g class="block" transform="translate(${x(b.x)} ${y(b.z)})">`
    if(b.kind==='tree')drawing+='<circle r="18"/><circle r="12"/>'
    else drawing+=`<rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" rx="3"/>
      <path d="M${-w/2} ${-h/2}L${-w/2+h/2} 0 ${-w/2} ${h/2}M${w/2} ${-h/2}L${w/2-h/2} 0 ${w/2} ${h/2}M${-w/2+h/2} 0H${w/2-h/2}"/>`
    drawing+='</g>'
  }
  const px=x(pos.x), py=y(pos.z)
  // Keep the red dot on Pip's exact position. Lift a nearby label out of
  // the way, keeping a fine line to the original site.
  function site(u:number,v:number,key:keyof typeof glyph,label:string) {
    const a=x(u), b=y(v)
    let h=b
    if(Math.abs(px-a)<(key==='fountain'?90:70) && py>b-35 && py<b+132) {
      h=py<b ? py+38 : py-132
      drawing+=`<path class="stem" d="M${a} ${b}V${h}"/>`
    }
    drawing+=landmark(a,h,key,label,key==='fountain'&&data.fountains?.includes(id))
  }
  if(owl)site(owl.x,owl.z,'shop','Shop')
  site(post.x,post.z,'letter','Post')
  site(16,11,'fountain','Fountain')
  return drawing+marker(px,py,Math.sin(pos.heading)<0?-1:1)
}

// One stop per main room. Doors branch upward, stairs descend to town.
function world({data, town}:Game) {
  const x=(id:number)=>126+147*id
  let paths='', stops='', pip=''
  function stop(u:number,v:number,label:string,current:boolean,known:boolean,key?:keyof typeof glyph) {
    const location=current?' aria-current="location"':''
    if(current)pip=marker(u,v)
    stops+=`<g class="stop${known?' known':''}" transform="translate(${u} ${v})">
      <circle r="${key&&!current?19:10}"/>${key&&!current?icon(key):''}
      ${label?`<text ${key==='door'?'x="32" y="6" style="text-anchor:start"':'y="46"'}${location}>${label}</text>`:''}</g>`
  }
  for(let i=0;i<8;i++) {
    const {door,name} = rooms[i]
    const known=data.seen.includes(i), u=x(i), v=220
    if(i)paths+=`<path class="${known?'walk':'jump'}" d="M${x(i-1)} ${v}H${u}"/>`
    stop(u,v,known||data.seen.includes(i-1)?name:'',!town&&data.room===i,known,i===7?'bell':undefined)
    if(known&&door) {
      const branch=door[2]
      paths+=`<path class="branch" d="M${u} ${v}V186Q${u} 178 ${u+6} 172L${u+58} 120Q${u+64} 114 ${u+64} 106V86"/>`
      stop(u+64,86,rooms[branch].name,data.room===branch,data.seen.includes(branch),'door')
    }
    if(districtNames[i]&&(known||i===marketId&&data.seen.includes(i-1))) {
      paths+=`<path class="branch" d="M${u} ${v}v22M${u} 277V376"/>`
      stop(u,376,districtNames[i],town?.id===i,known,data.fountains?.includes(i)?'fountain':'stairs')
    }
  }
  return paths+stops+pip
}

export function mountMap(parent:HTMLElement,game:Game,close:()=>void) {
  const {room,data,town}=game
  const count=data.collected.filter(id=>id.startsWith(data.room+':')).length
  const fountains=(data.fountains?.length??0)+' / 4 fountains'
  const localCount=town?fountains:room.coins.length?count+' / '+room.coins.length+' gears':''
  const chart=document.createElement('section')
  chart.className='map'
  chart.classList.toggle('still',!preferences.motion)
  chart.setAttribute('aria-label','Nell’s map')
  chart.innerHTML=`<header>
    <div><small>Nell’s map</small><h1>${game.name}</h1></div>
    <nav><button id="atlas"></button><button id="back" data-back>Back</button></nav>
    </header>
    <svg class="drawing" viewBox="0 0 1280 460" role="img">
      <defs><linearGradient id="stone" x2="0" y2="1">
        <stop stop-color="#367871" stop-opacity=".54"/><stop offset="1" stop-color="#488279" stop-opacity="0"/>
      </linearGradient></defs>
      <g class="ink"></g>
    </svg>
    <footer><p>${objective(game)}</p><span class="map-key"></span></footer>`
  parent.replaceChildren(chart)
  const svg=chart.querySelector('svg')!
  const ink=svg.querySelector('.ink')!
  const atlas=chart.querySelector<HTMLButtonElement>('#atlas')!
  const back=chart.querySelector<HTMLButtonElement>('#back')!
  function show(global:boolean) {
    atlas.textContent=global?'Area map':'World map'
    atlas.onclick=()=>show(!global)
    chart.querySelector('.map-key')!.textContent=global?fountains:localCount
    ink.innerHTML=global?world(game):town?streets(game):rooftops(game)
    const places=Array.from(ink.querySelectorAll('text'),s=>s.textContent).join(', ')
    svg.setAttribute('aria-label',`Pip in ${game.name}. ${places}`)
  }
  show(false)
  back.onclick=close
  back.focus({preventScroll:true})
}
