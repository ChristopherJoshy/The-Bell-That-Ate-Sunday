import type {Input} from './input'
import type {Save} from './save'
import {marketId} from './district'

export function travelTip(data:Save, input:Input) {
  const jump=input.code('jump'), use=input.code('use')
  const dash=input.code('dash'), echo=input.code('echo')
  const strike=input.code('attack')
  if(data.street)return data.room===marketId?'Press '+use+' near the owl’s clock awning to trade gears.':
    (input.usingPad?'Left stick':'Arrow keys')+' to explore. Press '+use+' by the fountain or walk across a bridge.'
  switch(data.room) {
    case 0: return (input.usingPad?'Left stick':input.code('left')+' / '+input.code('right'))+' to move. Hold '+jump+' to jump higher.'
    case 1: return 'Cross the roofs to the High Aqueduct. The ladder leads down to Lantern Market.'
    case 2: return 'Press '+dash+' at the top of a jump to cross a wide gap.'
    case 3: return 'Hold toward a ledge to pull yourself up.'
    case 4: return 'Stand on a plate for three beats. Press '+echo+' and run to the other.'
    case 5: return 'Press '+echo+' to replay three seconds of movement and attacks.'
    case 6: return data.defeated.includes('6:0')?'Follow the sunrise to the garden.':
      'Jump the charge. Strike with '+strike+' when the Warden rests.'
    case 7: return 'Stand beside Nell and press '+use+' to talk.'
    case 8: return 'Climb to the old tree. Press '+use+' to read the carving.'
    case 9: return 'Look for a note above the falls. Either exit leads back.'
    default: return ''
  }
}

// A one-bit vignette. Keep positions in source pixels so the hands tick cleanly
// and the scarf can shift by a single stitch without antialiasing.
export function midnight(canvas:HTMLCanvasElement, reverse:boolean, moving:boolean) {
  const c=canvas.getContext('2d')!
  const dot=(x:number,y:number,w=1,h=1)=>c.fillRect(Math.round(x),Math.round(y),w,h)
  const line=(x:number,y:number,u:number,v:number)=>{
    const steps=Math.ceil(Math.max(Math.abs(x-u),Math.abs(y-v)))
    for(let i=0;i<=steps;i++)dot(x+(u-x)*i/steps,y+(v-y)*i/steps)
  }
  const sprite=(x:number,y:number,rows:string[])=>{
    rows.forEach((row,j)=>{
      for(let i=0;i<row.length;i++)if(row[i]==='#')dot(x+i,y+j)
    })
  }
  const start=performance.now()
  let last=-1
  function draw(now:number){
    if(!canvas.isConnected)return
    if(moving)requestAnimationFrame(draw)
    const tick=Math.floor((now-start)/80)
    if(tick===last)return
    last=tick
    c.clearRect(0,0,188,68)
    c.fillStyle='#fff'
    // The clock skips an hour at the stroke of midnight.
    const beat=Math.floor(tick/10)
    const hour=(beat+Math.floor((beat+8)/11))*(reverse?-1:1)
    const hand=(angle:number,r:number,inner=0)=>{
      const x=Math.sin(angle), y=-Math.cos(angle)
      line(94+x*inner,32+y*inner,94+x*r,32+y*r)
    }
    for(let i=0;i<60;i++)hand(Math.PI*i/30,28,i%5?27.8:25)
    hand((hour+9)*Math.PI/6,14)
    hand((hour+9)*Math.PI/6+.1,13)
    hand((tick%10)*Math.PI/5*(reverse?-1:1),22)
    dot(93,31,3,3)
    for(const [x,y] of [[9,38],[28,26],[39,11],[56,32],[65,9],[123,16],[133,32],[152,7],[159,24],[178,40]]){
      const f=(tick+x)%32
      if(f<26)dot(x,y)
      if(f<7){dot(x-1,y,3);dot(x,y-1,1,3)}
      if(f<3)dot(x,y-2,1,5)
    }
    // Two crooked rows of spires frame the rooftop.
    for(const [x,y,w] of [[17,54,3],[32,44,4],[41,57,4],[53,38,5],[131,49,4],[144,36,5],[155,53,4],[166,42,3]]){
      dot(x,y-7,1,8)
      line(x,y-3,x-w,y+6);line(x,y-3,x+w,y+6)
      dot(x-w-1,y+6,w*2+3)
      dot(x-w+1,y+7,1,59-y);dot(x+w-1,y+7,1,59-y)
      if((x+tick)%51>5)dot(x,y+9,1,2)
    }
    dot(8,66,172)
    c.fillStyle='#000';c.fillRect(68,39,52,29)
    c.fillStyle='#fff';dot(62,63,64);dot(67,66,54)
    // Pip, the bellmaker. His candle gutters in the wind.
    const blink=tick%49===44
    const rise=tick%21<10?1:0
    sprite(76,39+rise,[
      '      ###','      # #','     #####','   ##   # ##','  #      #  #',
      '  #      #  #',' #       #   #',' #           #','###############',
      ' ##          #',blink?' ##          #':' ##     #  # #',
      blink?'  #         #':'  #     #  ##','   #########',
      '  ###########','    #######','   #     # #','  # ##   # #',
      '   #     ##  ####','  #       ###','  #########'])
    dot(80,59,2,4);dot(85,59,2,4);dot(80,62,4);dot(85,62,4)
    for(let i=0;i<15;i++){
      const y=52+rise+Math.sin(i*.55-tick*.5)*i*.14
      dot(79-i,y,1,2)
      if(i>10)dot(79-i,y-2)
    }
    dot(98,61,16);dot(100,56,12,3);dot(100,59,1,2);dot(111,59,1,2)
    dot(105,52,2,4)
    const lean=Math.round(Math.sin(tick*.61))
    dot(105,47,2,3);dot(104,48,4);dot(105+lean,45,1,3)
    dot(105+2*lean,44)
    if(tick%5<3)dot(102+tick%6,41-tick%4)
  }
  draw(start)
}
