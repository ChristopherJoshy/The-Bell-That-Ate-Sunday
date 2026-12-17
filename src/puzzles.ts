import { districtNames } from './district'
import { preferences } from './settings'
import type { Sound } from './sound'
import './puzzles.css'

const hand = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <circle cx="50" cy="50" r="42" fill="none" stroke="currentColor" stroke-width="2.5"
    stroke-dasharray=".55 3.85" opacity=".56"/>
  <g fill="currentColor" font-size="11" text-anchor="middle">
    <text x="50" y="18">XII</text><text x="87" y="54">III</text>
    <text x="50" y="90">VI</text><text x="13" y="54">IX</text>
  </g>
  <g class="needle" fill="currentColor">
    <path d="M50 20 57 35 52 33 51 61 49 61 48 33 43 35Z"/>
    <circle cx="50" cy="61" r="2.5"/>
    <circle cx="50" cy="50" r="5" fill="#693211" stroke="currentColor" stroke-width="1.8"/>
  </g>
</svg>`

export function mountPuzzle(parent:HTMLElement,id:number,audio:Sound,solved:()=>void,close:()=>void) {
  const clocks=id===0||id===3
  const reverse=id===7
  const heading=clocks?'Midnight together':reverse?'Sunday in reverse':'The bell keeper’s tune'
  const rule=clocks?'Point every hand to XII. A turn winds the clock to its right backwards.':
    reverse?'Watch the bells, then play the tune from last to first.':'Watch the bells, then play the tune in the same order.'
  const panel=document.createElement('section')
  panel.className='fountain-lock'+(preferences.motion?'':' still')
  panel.setAttribute('aria-labelledby','lock-heading')
  panel.innerHTML=`
    <div class="lock-origin">${districtNames[id]}</div>
    <h1 id="lock-heading">${heading}</h1>
    <p>${rule}</p>
    <div class="instruments"></div>
    <div class="lock-progress" aria-hidden="true"></div>
    <p role="status" aria-live="polite"></p>
    <div class="lock-controls">
      <button type="button" class="replay">${clocks?'Reset':'Hear again'}</button>
      <button type="button" class="hint">Hint</button>
      <button type="button" data-back>Leave</button>
    </div>`
  parent.replaceChildren(panel)
  const instruments=panel.querySelector<HTMLElement>('.instruments')!
  const progress=panel.querySelector<HTMLElement>('.lock-progress')!
  const status=panel.querySelector<HTMLElement>('[role=status]')!
  const replay=panel.querySelector<HTMLButtonElement>('.replay')!
  const hint=panel.querySelector<HTMLButtonElement>('.hint')!
  const back=panel.querySelector<HTMLButtonElement>('[data-back]')!
  let timer=0
  let finished=false
  function leave(win:boolean) {
    if(finished)return
    finished=true
    clearTimeout(timer)
    if(win)audio.play('bell')
    else audio.play('move')
    if(win)solved()
    else close()
  }
  back.onclick=()=>leave(false)
  panel.onkeydown=e=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
    e.preventDefault()
    const buttons=[...panel.querySelectorAll('button')]
    const index=buttons.indexOf(document.activeElement as HTMLButtonElement)
    buttons[(index+(e.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length].focus()
  }
  function mark(count:number) {
    progress.innerHTML='<i></i>'.repeat(count)
    return [...progress.children]
  }

  if(clocks){
    const start=id===0?[3,3,1]:[2,3,1,3]
    const turns=start.slice()
    const marks=mark(turns.length)
    instruments.innerHTML=turns.map(()=>`<button type="button" class="dial">${hand}</button>`).join('')
    const faces=[...instruments.querySelectorAll('button')]
    function paint() {
      let aligned=0
      turns.forEach((n,i)=>{
        // Keep full turns for smooth 9 → 12 and 12 → 9 transitions.
        const hour=(n%4+4)%4
        faces[i].style.setProperty('--turn',n*90+'deg')
        faces[i].setAttribute('aria-label',`Turn clock ${i+1}. Points to ${hour*3||12}.`)
        faces[i].classList.toggle('lit',hour===0)
        marks[i].classList.toggle('lit',hour===0)
        if(!hour)aligned++
      })
      status.textContent=`${aligned} of ${turns.length} clocks at midnight`
      if(aligned===turns.length)leave(true)
    }
    faces.forEach((face,i)=>{
      face.onclick=()=>{
        turns[i]++
        if(i+1<turns.length)turns[i+1]--
        audio.play(turns[i]%4===0?'chime':'move')
        paint()
      }
    })
    replay.onclick=()=>{
      turns.splice(0,turns.length,...start)
      paint()
      audio.play('move')
    }
    hint.onclick=()=>{
      const next=turns.findIndex(n=>n%4!==0)
      const count=(4-turns[next]%4)%4
      status.textContent=`Work left to right. Turn clock ${next+1} ${['','once','twice','three times'][count]}.`
      faces[next].focus()
    }
    paint()
  }else{
    const tune=reverse?[1,0,2,0,1,2]:[0,2,1,0]
    const answer=reverse?tune.slice().reverse():tune
    const notes=['Low','Middle','High']
    const cues=['echo','move','chime'] as const
    const marks=mark(tune.length)
    instruments.innerHTML=notes.map(name=>`<button type="button" class="note">
      <img src="/scene/bell.webp" draggable="false" alt="">${name}
    </button>`).join('')
    const bells=[...instruments.querySelectorAll('button')]
    let matched=0
    function ring(note:number){
      bells.forEach((b,i)=>b.classList.toggle('lit',i===note))
      audio.play(cues[note],(note-1)*.55)
    }
    function ready(){
      clearTimeout(timer)
      timer=0
      bells.forEach(b=>b.classList.remove('lit'))
      marks.forEach((m,i)=>m.classList.toggle('lit',i<matched))
    }
    function listen(){
      ready()
      let beat=0
      function next(){
        if(!panel.isConnected)return
        if(beat===tune.length){
          ready()
          status.textContent=matched?`Your turn. Pick up at note ${matched+1}.`:
            reverse?'Your turn. Start with the last bell.':'Your turn. Start with the first bell.'
          return
        }
        const note=tune[beat++]
        marks.forEach((m,i)=>m.classList.toggle('lit',i===beat-1))
        status.textContent=`${beat} of ${tune.length} · ${notes[note]}`
        ring(note)
        timer=window.setTimeout(next,760)
      }
      status.textContent='Listen for the first bell…'
      timer=window.setTimeout(next,450)
    }
    bells.forEach((bell,i)=>{
      bell.onclick=()=>{
        if(timer)return
        ring(i)
        if(i!==answer[matched]){
          status.textContent=matched?`Try note ${matched+1} again. Your earlier notes are safe.`:
            'Try the first note again, or choose Hint to see the tune.'
          return
        }
        marks[matched++].classList.add('lit')
        status.textContent=`${matched} of ${answer.length} notes matched`
        if(matched===answer.length)leave(true)
      }
    })
    replay.onclick=listen
    hint.onclick=()=>{
      ready()
      status.textContent='Play  '+answer.slice(matched).map(i=>notes[i]).join('  ·  ')
      bells[answer[matched]].focus()
    }
    listen()
  }
  instruments.querySelector('button')!.focus({preventScroll:true})
}
