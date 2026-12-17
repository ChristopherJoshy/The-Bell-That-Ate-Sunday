import type { Save } from './save'
import type { Sound } from './sound'
import { districtNames, marketId } from './district'
import './shop.css'

const stock = [
  { id: 0, image: 'bell', name: 'Heart Bell', cost: 60, effect: 'Gain a sixth heart.', line: 'A little more room for courage.' },
  { id: 1, image: 'watch', name: 'Lodestone Watch', cost: 35, effect: 'Draw gears in from farther away.', line: 'Never could keep it near my keys.' },
  { id: 2, image: 'vial', name: 'Swallow’s Tonic', cost: 80, effect: 'Swing again a third sooner.', line: 'One sip. No more. I’d like to keep my shelves.' },
  { id: 3, image: 'gear', name: 'Mercy Wheel', cost: 95, effect: 'Stay safe longer after a hit.', line: 'Even a clock can spare a second.' },
  { id: 5, image: 'cake', name: 'Honey Cake', cost: 20, effect: 'Restore every heart now. One slice only.', line: 'Nell’s recipe. I added the candle.' },
  { id: 4, image: 'crystal', name: 'Twin Quartz', cost: 120, effect: 'Each gear you find is worth twice as much.', line: 'Two for one. Don’t tell my accountant.' },
]

// Engrave one side of the brass surround, then reflect the scrolls and leaves.
const flank = `
  <path d="M240 15C167 15 215 49 125 49H43Q10 49 10 86V473Q10 510 49 510H156Q211 510 240 533" fill="none" stroke-width="3"/>
  <path d="M221 14C186 3 168 37 107 37Q35 37 12 65Q24 39 47 35Q78 29 104 31Q153 34 181 16Q206 3 221 14Z"/>
  <path d="M15 55C25 34 47 25 69 24M54 27Q79 5 104 15M134 33Q161 28 164 10M193 39Q192 20 209 23Q220 28 210 36Q205 38 205 32M13 483Q30 512 84 517M71 515Q110 532 150 514M125 515Q168 506 206 526" fill="none" stroke-width="1.7"/>
  <path d="M20 49Q7 32 24 15Q23 33 29 38ZM34 35Q27 10 51 7Q39 18 43 28ZM50 27Q53 5 72 7Q59 12 60 24ZM69 22Q81 13 99 23Q80 27 69 22ZM80 15Q94 2 114 15Q103 19 80 15ZM114 30Q128 13 148 16Q136 26 114 30ZM153 23Q147 11 167 7Q166 18 153 23Z"/>
  <path d="M12 473Q14 491 46 498Q22 502 12 473ZM32 498Q50 508 67 496Q43 492 32 498ZM48 511Q67 529 90 520Q78 511 48 511ZM83 515Q95 529 126 516Q107 520 83 515ZM167 513Q182 529 202 526Q186 517 167 513ZM10 91L16 104 10 117 4 104ZM10 441L16 454 10 467 4 454Z"/>
`
const frame = `<svg class="shop-frame" viewBox="0 0 480 540" aria-hidden="true">
  <defs><linearGradient id="shop-brass" x1="0" y1="0" x2=".8" y2="1">
    <stop stop-color="#ffdf85"/><stop offset=".19" stop-color="#9c5f20"/><stop offset=".36" stop-color="#f7cc6d"/>
    <stop offset=".57" stop-color="#b27830"/><stop offset=".76" stop-color="#ffdf94"/><stop offset="1" stop-color="#a26b26"/>
  </linearGradient></defs>
  <g fill="url(#shop-brass)" stroke="url(#shop-brass)" stroke-linejoin="round">
    ${flank}<g transform="translate(480) scale(-1 1)">${flank}</g>
    <path d="M240 2L252 12 240 22 228 12ZM240 512L249 525 240 539 231 525Z"/>
    <path d="M229 34Q230 21 240 21T251 34Q251 44 258 48Q240 53 222 48Q229 44 229 34Z"/>
    <circle cx="240" cy="53" r="3"/>
  </g>
</svg>`

export function mountShop(parent: HTMLElement, data: Save, audio: Sound, onPurchase: () => void, close: () => void): void {
  const shop = document.createElement('section')
  shop.className = 'shop'
  shop.setAttribute('aria-label', districtNames[marketId])
  shop.innerHTML = `
    <img class="shop-owl" src="/scene/owl.webp" alt="" draggable="false">
    <p class="shop-quote" role="status">“Pip! You’re just in time. Give or take a day.”</p>
    <div class="shop-case">
      ${frame}
      <div class="shop-stock">
        ${stock.map(item => `<button type="button">
          <img src="/scene/${item.image}.webp" alt="" draggable="false">
          <span></span>
        </button>`).join('')}
      </div>
      <div class="shop-description"><strong></strong><span></span></div>
    </div>
    <button type="button" data-back><span aria-hidden="true">←</span> Leave</button>
    <div class="shop-purse"><img src="/scene/gear.webp" alt="Gears"><span></span></div>`
  parent.replaceChildren(shop)

  const buttons = shop.querySelectorAll<HTMLButtonElement>('.shop-stock button')
  const quote = shop.querySelector<HTMLElement>('.shop-quote')!
  const purse = shop.querySelector<HTMLElement>('.shop-purse span')!
  const name = shop.querySelector<HTMLElement>('.shop-description strong')!
  const effect = shop.querySelector<HTMLElement>('.shop-description span')!
  const maxHp = () => data.bought.includes(0) ? 6 : 5

  function refresh() {
    purse.textContent = String(data.coins)
    buttons.forEach((button, i) => {
      const item = stock[i]
      const sold = data.bought.includes(item.id)
      const unavailable = sold || data.coins < item.cost || (item.id === 5 && data.hp >= maxHp())
      button.classList.toggle('sold', sold)
      button.setAttribute('aria-disabled', String(unavailable))
      button.setAttribute('aria-label', `${item.name}, ${sold ? 'purchased' : item.cost + ' gears'}. ${item.effect}`)
      button.querySelector('span')!.innerHTML = sold
        ? 'Sold' : `<img src="/scene/gear.webp" alt=""> ${item.cost}`
    })
  }

  function select(index: number) {
    buttons.forEach((button, i) => button.classList.toggle('chosen', i === index))
    name.textContent = stock[index].name
    effect.textContent = stock[index].effect
  }

  buttons.forEach((button, i) => {
    const item = stock[i]
    button.onpointerenter = button.onfocus = () => select(i)
    button.onclick = () => {
      select(i)
      let line: string
      if (data.bought.includes(item.id)) line = 'You’ve got the only one, Pip.'
      else if (item.id === 5 && data.hp >= maxHp()) line = 'Full of heart already. I’ll keep it warm.'
      else if (data.coins < item.cost) {
        const short = item.cost - data.coins
        line = `Just ${short} more ${short === 1 ? 'gear' : 'gears'}. I’ll hold it for you.`
      } else {
        data.coins -= item.cost
        data.bought.push(item.id)
        if (item.id === 0) data.hp++
        if (item.id === 5) data.hp = maxHp()
        line = item.line
        refresh()
        audio.play('chime')
        onPurchase()
      }
      quote.textContent = `“${line}”`
    }
  })
  shop.querySelector<HTMLButtonElement>('[data-back]')!.onclick = close
  refresh()
  select(0)
}
