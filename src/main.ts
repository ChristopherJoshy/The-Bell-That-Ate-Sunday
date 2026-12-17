import './style.css'
import './pause.css'
import {fresh,load,save,reset,type Save} from './save'
import {Input} from './input'
import {advanceGame} from './timing'
import {Sound} from './sound'
import {mountSettings,preferences} from './settings'
import {mountShop} from './shop'
import {mountMap} from './map'
import {arrive,districtNames,marketId,stairs} from './district'
import {mountPuzzle} from './puzzles'
import {midnight,travelTip} from './midnight'
import type {Game} from './game'
import type {View} from './view'

const byId=(name:string)=>document.getElementById(name)!
const stage=byId('stage')
const audio=new Sound()
audio.mix(preferences.music,preferences.sfx)
const input=new Input()
const icon=(name:string)=>'<img draggable="false" alt="" src="/scene/'+name+'.webp">'
const soundIcon=(on:boolean)=>'<svg viewBox="0 0 24 24"><path d="M3 9H7L12 5V19L7 15H3Z"/><path d="'+(on?'M16 8Q20 12 16 16 M19 5Q25 12 19 19':'M16 9L22 15M22 9L16 15')+'"/></svg>'
const fullIcon='<svg viewBox="0 0 24 24"><path d="M4 9V4H9M15 4H20V9M4 15V20H9M20 15V20H15"/></svg>'
stage.innerHTML=`
  <section id="title">
    <img class="title-art" src="/scene/title.webp" alt="The Bell That Ate Sunday" fetchpriority="high">
    <div class="wash"></div>
    <nav id="menu" aria-label="Title menu">
      <button id="new" class="active">New Game</button>
      <button id="continue" disabled>Continue</button>
      <button id="settings">Settings</button>
    </nav>
    <div id="extras"><button id="mute" aria-label="Mute sound">${soundIcon(true)}</button>
    <button id="full" aria-label="Full screen">${fullIcon}</button></div>
  </section>
  <div id="game" hidden></div>
  <div id="hud" hidden>
    <div id="life"></div><div id="funds">${icon('gear')}<span id="gears"></span></div>
    <div id="room"></div>
    <div id="boss" hidden>The Bell Warden<b><em></em><i></i></b></div>
    <div id="banner"></div><div id="caption" aria-live="polite"></div><div id="hint"></div>
  </div>
  <div id="ui"></div><div id="curtain"></div><div id="warning" role="status"></div>`
const title=byId('title'),ui=byId('ui'),hud=byId('hud'),canvas=byId('game')
const cont=byId('continue') as HTMLButtonElement
const item=(name:string,id:string,back=false)=>'<button id="'+id+'" '+(back?'data-back':'')+'>'+name+'</button>'
const sheet=(content:string,kind='')=>'<section class="sheet '+kind+'">'+content+'</section>'
const interlude=(content:string)=>sheet('<canvas width="188" height="68" aria-hidden="true"></canvas>'+content,'midnight')
const text=(id:string,value:string)=>{
  const el=byId(id)
  if(el.textContent!==value)el.textContent=value
}
let current:Save|null=null
let mode='boot'
let game:Game|undefined,view:View|undefined
let muted=false,last=0,rem=0,dirty=0,captionUntil=0
let lastWarning=false
let savedLife=''
let tipUntil=0
const initial=load().then(data=>{
  current=data
  cont.disabled=!data
  if(mode==='boot')mode='title'
})
for(let i=0;i<44;i++){
  const mote=document.createElement('i')
  mote.style.cssText='left:'+(30+Math.random()*64)+'%;top:'+(25+Math.random()*84)+'%;animation-duration:'+(4+Math.random()*7)+'s;animation-delay:'+(-Math.random()*9)+'s'
  title.appendChild(mote)
}
function select(button:HTMLElement){
  byId('menu').querySelector('.active')?.classList.remove('active')
  button.classList.add('active')
}
for(const b of byId('menu').querySelectorAll('button')){
  b.onfocus=()=>select(b)
  // Closing a panel under a stationary cursor must not steal pad selection.
  b.onpointermove=()=>{if(!b.disabled&&!b.classList.contains('active'))select(b)}
}
function layer(which:string,html=''){
  mode=which
  document.body.className=mode==='play'?'playing':game?'ingame':''
  title.inert=mode!=='title'
  ui.innerHTML=html
  const skyline=ui.querySelector<HTMLCanvasElement>('.midnight canvas')
  document.body.classList.toggle('midnight-sky',!!skyline)
  if(skyline)midnight(skyline,which==='death'||which==='new',preferences.motion&&!matchMedia('(prefers-reduced-motion: reduce)').matches)
  input.reset()
  if(which!=='play'&&which!=='title')ui.querySelector('button')?.focus({preventScroll:true})
  if(game)hud.hidden=which!=='play'
}
function home(){
  layer('title')
  audio.pause(false)
  audio.scene('title')
  cont.disabled=!current
  hud.hidden=canvas.hidden=true;title.hidden=false
  select(current?cont:byId('new'))
}
function options(close:()=>void){
  layer('settings')
  audio.pause(false)
  if(muted)toggleMute()
  mountSettings(ui,audio,input,close)
}
function toggleMute(){
  muted=!muted
  audio.mix(muted?0:preferences.music,muted?0:preferences.sfx)
  byId('mute').innerHTML=soundIcon(!muted)
  byId('mute').setAttribute('aria-label',muted?'Enable sound':'Mute sound')
}
byId('mute').onclick=toggleMute
byId('full').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{text('warning','Full screen is unavailable in this window.')}
}
byId('settings').onclick=()=>options(home)
byId('new').onclick=async()=>{
  await initial
  if(mode!=='title')return
  if(!current)return begin(fresh(),true)
  layer('new',interlude('<p>You have a saved journey.<br>Starting over will erase it.</p>'+item('Continue my journey','back')+item('Start over','replace')+item('Back to title','cancel',true)))
  byId('back').onclick=continueJourney
  byId('cancel').onclick=home
  byId('replace').onclick=()=>begin(fresh(),true)
}
function continueJourney(){
  if(current&&(mode==='title'||mode==='new'))void begin(structuredClone(current))
}
cont.onclick=continueJourney
function store(replace=false){
  if(!game||!game.data.hp)return
  current=structuredClone(game.data)
  dirty=0
  void (replace?reset:save)(game.data).then(()=>text('warning','')).catch(()=>text('warning','Storage unavailable. Progress lasts for this session.'))
}
function resume(){
  game!.event=null
  layer('play')
  last=performance.now();rem=0
  audio.pause(false)
}
function pause(){
  if(!game)return
  store()
  audio.pause(true)
  layer('pause',sheet('<h1>'+game.name+'</h1>'+item('Resume','resume',true)+item('Nell’s map','map')+item('Settings','options')+item('Save and quit','quit'),'pause'))
  byId('resume').onclick=resume
  byId('map').onclick=()=>map(pause)
  byId('options').onclick=()=>options(pause)
  byId('quit').onclick=()=>{
    game!.dispose();game=undefined
    view?.dispose();view=undefined
    home()
  }
}
function map(close:()=>void){
  audio.pause(true)
  layer('map')
  mountMap(ui,game!,close)
}
function caption(line:string,ms:number){
  text('caption',preferences.subtitles?line:'')
  captionUntil=performance.now()+ms
}
function prologue(){
  const pages=[
    '“Midnight, Pip. Don’t be late.”<br><span>My best friend Nell was baking my birthday cake.</span>',
    'The tower bell rang thirteen times.<br><span>Saturday turned to Monday. Sunday was gone. So was Nell.</span>',
    'Seven birthdays later, a swallow brought me a letter.<br><span>It was warm and dusted with flour.</span>',
    '“Pip, I’m still inside Sunday. Follow my letters to the tower.<br><span>Ring the Bell and bring me home.”  — Nell</span>',
  ]
  return new Promise<void>(resolve=>{
    let page=0
    function turn(){
      if(page===pages.length){resolve();return}
      const last=page===pages.length-1
      layer('intro',interlude('<p aria-live="polite">'+pages[page++]+'</p>'+item(last?'Find Nell':'Next','turn')+
        (last?'':item('Skip story','skip',true))+'<small>'+page+' / '+pages.length+'</small>'))
      byId('turn').onclick=turn
      if(!last)byId('skip').onclick=()=>resolve()
    }
    turn()
  })
}
async function begin(data:Save,restart=false){
  byId('curtain').classList.remove('cover')
  title.hidden=true;canvas.hidden=false
  audio.pause(false)
  const intro=restart?prologue():undefined
  if(restart)audio.play('bell')
  else layer('load')
  let next:Game|undefined
  try{
    const [{View},{Game}]=await Promise.all([import('./view'),import('./game')])
    view??=new View(canvas)
    next=await Game.create(data,audio)
    await view.load(next)
    if(intro)await intro
    game?.dispose();game=next
    store(restart)
    savedLife='';lastWarning=false
    const tag=byId('room')
    tag.textContent=game.room.scene==='boss'?'':game.name
    tag.style.animation='none'
    byId('curtain').classList.add('cover')
    tipUntil=performance.now()+ (restart?1800:3500)
    resume()
    updateHUD(performance.now())
    void tag.offsetWidth
    tag.style.animation=''
    requestAnimationFrame(()=>byId('curtain').classList.remove('cover'))
    if(restart)caption('Follow Nell’s letters to the tower. Ring the Bell.',4200)
    else caption('',0)
  }catch(error){
    console.error(error)
    if(next!==game)next?.dispose()
    game?.dispose();game=undefined;view?.dispose();view=undefined
    layer('fail',sheet('<p>The bell tower couldn’t open. Check that WebGL 2 is available and try again.</p>'+item('Return','back',true)))
    byId('back').onclick=home
  }
}
function fountain(g:Game){
  const data=g.data
  const open=data.fountains??=[]
  const destinations=()=>open.filter(id=>id!==data.room)
  const travel=(reward=false)=>{
    const other=destinations()
    const message=other.length?'Choose a fountain to travel to.':'Wake another fountain to open a shortcut.'
    layer('travel',sheet('<h1>'+g.name+'</h1><p>'+(reward?'The fountain wakes. You found 25 gears.<br>':'')+message+'</p>'+
      other.map(id=>item(districtNames[id],'travel-'+id)).join('')+item('Stay here','back',true)))
    byId('back').onclick=resume
    for(const id of other)byId('travel-'+id).onclick=()=>{
      const next=structuredClone(data)
      next.room=id
      next.x=stairs
      next.street={x:16,z:14,heading:0}
      void begin(next)
    }
  }
  if(open.includes(data.room)){travel();return}
  layer('puzzle')
  audio.situation('puzzle')
  mountPuzzle(ui,data.room,audio,()=>{
    open.push(data.room)
    data.coins+=25
    store()
    travel(true)
  },resume)
}
function event(){
  const g=game!,e=g.event!
  if(e.type==='fountain'){fountain(g);return}
  if(e.type==='stairs'){
    const s=structuredClone(g.data)
    s.x=stairs
    if(s.street)delete s.street
    else s.street=arrive()
    void begin(s)
    return
  }
  if(e.type==='room'){
    store()
    const s=structuredClone(g.data);s.room=e.room;s.x=e.x
    if(e.room===marketId&&!s.seen.includes(marketId))s.street=arrive()
    void begin(s)
    return
  }
  if(e.type==='shop'){
    audio.situation('dialogue')
    layer('shop')
    mountShop(ui,g.data,audio,()=>store(),resume)
    ui.querySelector('button')?.focus({preventScroll:true})
    return
  }
  if(e.type==='death'){
    audio.situation('defeat')
    layer('death',interlude('<p>'+e.text+'</p>'+item('Try again','back',true)))
    byId('back').onclick=()=>{g.data.hp=g.data.bought.includes(0)?6:5;void begin(structuredClone(g.data))}
    return
  }
  store()
  const ending=e.type==='ending'
  if(!ending)audio.situation('dialogue')
  layer('story',interlude('<p>'+e.text+'</p>'+(ending?'<p>For the first time in seven years, we watched a candle burn all the way down.</p>':'')+item(ending?'Stay for Sunday':'Fold the letter','back',true)))
  byId('back').onclick=resume
}
function updateHUD(t:number){
  const g=game!,s=g.data,life=s.hp+'/'+s.bought.includes(0)
  if(!g.event)audio.follow(g)
  if(life!==savedLife){
    savedLife=life
    const n=s.bought.includes(0)?6:5
    byId('life').innerHTML=Array.from({length:n},(_,i)=>'<img class="'+(i>=s.hp?'lost':'')+'" alt="" src="/scene/bell.webp">').join('')
    byId('life').setAttribute('aria-label',s.hp+' of '+n+' health')
  }
  text('gears',String(s.coins))
  const e=g.enemies[0]
  if(g.prompt||lastWarning||e?.state==='warn')tipUntil=0
  text('hint',g.prompt||(t<tipUntil?travelTip(s,input):g.tip))
  byId('boss').hidden=!(e?.kind==='warden'&&e.hp>0)
  if(!byId('boss').hidden)byId('boss').style.setProperty('--health',e.hp/e.maxHp*100+'%')
  if(e?.state==='warn'&&!lastWarning)caption(e.kind==='crow'?'Wings snap overhead':e.intent==='wave'?'The floor hums':'The Warden draws breath',720)
  lastWarning=e?.state==='warn'
  if(t>captionUntil)text('caption','')
}
function back(){
  if(mode==='play')pause()
  else ui.querySelector<HTMLButtonElement>('[data-back]')?.click()
}
function nav(delta:number){
  const buttons=[...(mode==='title'?byId('menu'):ui).querySelectorAll<HTMLButtonElement>('button:not(:disabled),input')]
  if(!buttons.length)return
  let i=buttons.findIndex(b=>b===document.activeElement)
  if(i===-1)i=buttons.findIndex(b=>b.classList.contains('active'))
  if(i===-1&&delta<0)i=0
  buttons[(i+delta+buttons.length)%buttons.length].focus()
  audio.play('move')
}
function confirmChoice(){
  const active=document.activeElement
  if(mode==='title'){
    if(active instanceof HTMLButtonElement && title.contains(active))active.click()
    else byId('menu').querySelector<HTMLButtonElement>('.active')?.click()
  }else if(active instanceof HTMLButtonElement && ui.contains(active))active.click()
}
function padHorizontal(direction:number){
  const active=document.activeElement
  if(active instanceof HTMLInputElement && active.type==='range'){
    active.valueAsNumber+=5*direction
    active.dispatchEvent(new Event('input'))
    active.dispatchEvent(new Event('change'))
  }else nav(direction)
}
window.addEventListener('pointerdown',()=>audio.unlock())
window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.repeat||e.metaKey||e.altKey||e.ctrlKey)return
  audio.unlock()
  if(e.code==='Escape'){e.preventDefault();back();return}
  if(mode==='map'&&input.take('map')){back();return}
  if(mode==='play'||mode==='load')return
  if(e.code==='ArrowDown'||e.code==='ArrowUp'){e.preventDefault();nav(e.code==='ArrowDown'?1:-1)}
  else if((e.code==='Enter'||e.code==='Space')&&document.activeElement===document.body){e.preventDefault();confirmChoice()}
  else if(mode==='story'&&input.take('use'))back()
})
stage.addEventListener('click',e=>{if(mode!=='puzzle'&&(e.target as Element).closest('button'))audio.play('select')},true)
window.addEventListener('blur',()=>{if(mode==='play')pause()})
window.addEventListener('pagehide',()=>{if(mode==='play')store()})
window.addEventListener('gamepaddisconnected',()=>{if(mode==='play')pause()})
function frame(now:number){
  requestAnimationFrame(frame)
  const dt=Math.min(.1,Math.max(0,(now-last)/1000))
  last=now
  input.poll()
  if(mode!=='play'){
    if(mode==='load'||mode==='boot')return
    if(input.takePad('down'))nav(1)
    if(input.takePad('up'))nav(-1)
    if(input.takePad('right'))padHorizontal(1)
    if(input.takePad('left'))padHorizontal(-1)
    if(input.takePad('jump'))confirmChoice()
    if(input.takePad('pause')||input.takePad('dash')||(mode==='map'&&input.takePad('map')))back()
    return
  }
  if(input.take('pause')){pause();return}
  if(input.take('map')){map(resume);return}
  const g=game!
  rem=advanceGame(g,input,rem+dt)
  view!.draw(dt)
  updateHUD(now)
  if(g.event){event();return}
  dirty+=dt
  if(dirty>8)store()
}
requestAnimationFrame(frame)
