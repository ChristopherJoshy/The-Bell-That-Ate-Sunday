import type { Action, Input } from './input'
import type { Sound } from './sound'
import './settings.css'

const storage = 'the-bell-that-ate-sunday.preferences'
export const preferences = { music: .65, sfx: .8, motion: true, flash: true, subtitles: true }

try {
  const saved = JSON.parse(localStorage.getItem(storage) ?? 'null')
  for (const key of ['music', 'sfx'] as const) {
    const level = saved?.[key]
    if (Number.isFinite(level) && level >= 0 && level <= 1) preferences[key] = level
  }
  for (const key of ['motion', 'flash', 'subtitles'] as const) {
    if (typeof saved?.[key] === 'boolean') preferences[key] = saved[key]
  }
} catch { /* Keep the defaults when browser storage is unavailable. */ }

function persist() {
  try { localStorage.setItem(storage, JSON.stringify(preferences)) }
  catch { /* The controls still work for this session. */ }
}

const controls: [Action, string, string][] = [
  ['left', 'Move left', '←'], ['right', 'Move right', '→'], ['up', 'Up', '↑'], ['down', 'Down', '↓'],
  ['jump', 'Jump', 'A'], ['dash', 'Dash', 'B'], ['attack', 'Attack', 'X'], ['echo', 'Echo', 'Y'],
  ['use', 'Interact', 'RB'], ['map', 'Map', 'Back'], ['pause', 'Pause', 'Start'],
]

const pad = `<td rowspan="4" class="settings-stick">
  <svg viewBox="0 0 56 56" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5">
    <path d="M20 3H36V20H53V36H36V53H20V36H3V20H20Z"/>
    <path d="M24 14L28 10 32 14M24 42L28 46 32 42M14 24L10 28 14 32M42 24L46 28 42 32"/>
  </svg>D-pad or left stick</td>`

export function mountSettings(parent: HTMLElement, audio: Sound, input: Input, close: () => void): void {
  const panel = document.createElement('section')
  panel.className = 'settings'
  panel.setAttribute('aria-label', 'Settings')
  const sliders = [['music', 'Music'], ['sfx', 'Sound effects']] as const
  const switches = [['motion', 'Camera motion'], ['flash', 'Bright flashes'], ['subtitles', 'Captions']] as const
  panel.innerHTML = `
    <h1>Settings</h1>
    <div class="settings-mix">
      <h2>Audio</h2>
      ${sliders.map(([key, label]) => `<label>
        <span>${label}</span><output></output>
        <input type="range" aria-label="${label}" min="0" max="100" value="${Math.round(100 * preferences[key])}">
      </label>`).join('')}
      <h2>Accessibility</h2>
      ${switches.map(([key, label]) => `<button type="button" role="switch" aria-checked="${preferences[key]}">
        ${label}<span aria-hidden="true"></span></button>`).join('')}
    </div>
    <div class="settings-controls">
      <table aria-label="Keyboard and gamepad controls">
        <thead><tr><th>Action</th><th>Keyboard</th><th>Gamepad</th></tr></thead>
        <tbody>${controls.map(([action, label, key], i) => `<tr>
          <th scope="row">${label}</th>
          <td>${action === 'pause' ? 'Escape' : `<button type="button" aria-describedby="binding-hint"></button>`}</td>
          ${i === 0 ? pad : i < 4 ? '' : `<td>${key}</td>`}
        </tr>`).join('')}</tbody>
      </table>
      <p role="status" id="binding-hint"></p>
    </div>
    <button type="button" data-back>← Back</button>`
  parent.replaceChildren(panel)

  panel.querySelectorAll('input').forEach((slider, i) => {
    const key = sliders[i][0]
    const output = slider.parentElement!.querySelector('output')!
    const display = () => {
      output.value = slider.value + '%'
      slider.setAttribute('aria-valuetext', output.value)
      slider.style.setProperty('--volume', output.value)
    }
    display()
    slider.oninput = () => {
      preferences[key] = slider.valueAsNumber / 100
      display()
      audio.mix(preferences.music, preferences.sfx)
      persist()
    }
    if (key === 'sfx') slider.onchange = () => audio.play('move')
  })

  panel.querySelectorAll<HTMLButtonElement>('[role=switch]').forEach((button, i) => {
    const key = switches[i][0]
    button.onclick = () => {
      preferences[key] = !preferences[key]
      button.setAttribute('aria-checked', String(preferences[key]))
      audio.play('move')
      persist()
    }
  })

  const hint = panel.querySelector('#binding-hint')!
  const bindings = panel.querySelectorAll<HTMLButtonElement>('table button')
  let waiting = -1
  function listen(index: number) {
    waiting = index
    hint.textContent = waiting < 0 ? 'Choose a key. If it’s taken, the two actions swap.' : 'Press a new key or Escape to cancel.'
    bindings.forEach((button, i) => {
      const [action, label, arrow] = controls[i]
      const key = input.code(action, false) + (i < 4 ? '  /  ' + arrow : '')
      button.textContent = i === waiting ? 'Press a key' : key
      button.setAttribute('aria-label', `${label}, ${button.textContent}`)
      button.classList.toggle('listening', i === waiting)
    })
  }
  bindings.forEach((button, i) => {
    button.onclick = () => {
      button.focus({ preventScroll: true })
      listen(waiting === i ? -1 : i)
    }
    button.onblur = () => { if (waiting === i) listen(-1) }
  })
  // Consume a rebinding keystroke before gameplay or the overlay sees it.
  panel.addEventListener('keydown', e => {
    if (waiting < 0 && !(e.repeat && e.code === 'Escape')) return
    e.preventDefault()
    e.stopPropagation()
    if (e.repeat || e.isComposing) return
    if (e.code === 'Escape') {
      listen(-1)
    } else if (!e.ctrlKey && !e.altKey && !e.metaKey && input.bind(controls[waiting][0], e.code)) {
      listen(-1)
      audio.play('select')
    } else {
      hint.textContent = 'Reserved key. Try another or press Escape.'
    }
  }, true)
  panel.querySelector<HTMLButtonElement>('[data-back]')!.onclick = close
  listen(-1)
}
