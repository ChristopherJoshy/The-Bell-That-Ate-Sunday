export type Action = 'left' | 'right' | 'up' | 'down' | 'jump' | 'dash'
  | 'attack' | 'echo' | 'use' | 'map' | 'pause'

const defaults: Record<Action, string> = {
  left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS', jump: 'Space',
  dash: 'ShiftLeft', attack: 'KeyJ', echo: 'KeyK', use: 'KeyE', map: 'KeyM', pause: 'Escape',
}
const actions = Object.keys(defaults) as Action[]
const arrows = new Map<string, Action>([
  ['ArrowLeft', 'left'], ['ArrowRight', 'right'], ['ArrowUp', 'up'], ['ArrowDown', 'down'],
])
const buttons: [number, Action][] = [
  [0, 'jump'], [1, 'dash'], [2, 'attack'], [3, 'echo'], [5, 'use'], [8, 'map'], [9, 'pause'],
  [12, 'up'], [13, 'down'], [14, 'left'], [15, 'right'],
]
const padLabels: Record<Action, string> = {
  left: '←', right: '→', up: '↑', down: '↓', jump: 'A', dash: 'B', attack: 'X',
  echo: 'Y', use: 'RB', map: 'Back', pause: 'Start',
}
const labels: Record<string, string> = {
  Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'",
  Comma: ',', Period: '.', Slash: '/', Backquote: '`',
}
const allowed = (key: string) => /^(Key[A-Z]|Digit\d|Numpad\d)$/.test(key) || Object.hasOwn(labels, key)
const storage = 'the-bell-that-ate-sunday.controls'

function loadBindings() {
  try {
    const saved = JSON.parse(localStorage.getItem(storage) ?? 'null')
    if (saved?.pause === 'Escape' && actions.every(a => a === 'pause' ||
      (typeof saved[a] === 'string' && allowed(saved[a]))) &&
      new Set(actions.map(a => saved[a])).size === actions.length) {
      return saved as Record<Action, string>
    }
  } catch { /* Storage can be denied or malformed. */ }
  return { ...defaults }
}

function editing(target: EventTarget | null) {
  return target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select, [role="slider"]'))
}

function readPad() {
  const held = new Set<Action>()
  let pads: (Gamepad | null)[]
  try { pads = navigator.getGamepads?.() ?? [] }
  catch { return held } // Some embedded pages disallow Gamepad access.
  for (const pad of pads) {
    if (!pad?.connected) continue
    for (const [i, action] of buttons) if (pad.buttons[i]?.pressed) held.add(action)
    if (pad.axes[0] < -.5) held.add('left')
    if (pad.axes[0] > .5) held.add('right')
    if (pad.axes[1] < -.5) held.add('up')
    if (pad.axes[1] > .5) held.add('down')
  }
  return held
}

export class Input {
  usingPad = false
  private bindings = loadBindings()
  private keys = new Set<string>()
  private pad = new Set<Action>()
  private blocked = new Set<Action>()
  private pending = new Set<Action>()
  private blurred = false

  constructor() {
    window.addEventListener('pointerdown', () => { this.usingPad = false })
    window.addEventListener('keydown', e => {
      this.usingPad = false
      if (this.blurred || document.hidden || e.defaultPrevented || e.isComposing ||
          e.ctrlKey || e.altKey || e.metaKey || editing(e.target)) return
      const action = arrows.get(e.code) ?? actions.find(a => this.bindings[a] === e.code)
      if (!action) return
      if ((e.code === 'Space' || arrows.has(e.code)) && document.body.classList.contains('playing')) {
        e.preventDefault()
      }
      if (e.repeat) return
      if (!this.down(action)) this.pending.add(action)
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', e => this.keys.delete(e.code))
    window.addEventListener('blur', () => { this.blurred = true; this.reset() })
    window.addEventListener('focus', () => { this.blurred = false; this.reset() })
    document.addEventListener('visibilitychange', () => this.reset())
  }

  down(action: Action): boolean {
    if (this.pad.has(action) || this.keys.has(this.bindings[action])) return true
    for (const key of this.keys) if (arrows.get(key) === action) return true
    return false
  }

  take(action: Action): boolean {
    return this.pending.delete(action)
  }

  takePad(action: Action): boolean {
    return this.pad.has(action) && this.take(action)
  }

  poll(): void {
    if (this.blurred || document.hidden) return
    const held = readPad()
    for (const action of this.blocked) {
      if (!held.delete(action)) this.blocked.delete(action)
    }
    for (const action of held) if (!this.down(action)) this.pending.add(action)
    if (held.size) this.usingPad = true
    this.pad = held
  }

  reset(): void {
    this.pending.clear()
    this.keys.clear()
    this.pad.clear()
    // A held pad button on focus or after closing a menu needs a release first.
    this.blocked = readPad()
  }

  code(action: Action, pad = this.usingPad): string {
    if (pad) return padLabels[action]
    const key = this.bindings[action]
    return labels[key] ?? key.replace(/^(Key|Digit)/, '').replace(/^Numpad/, 'Num ')
  }

  bind(action: Action, code: string): boolean {
    if (action === 'pause' || !allowed(code)) return false
    const other = actions.find(a => this.bindings[a] === code)
    if (other) this.bindings[other] = this.bindings[action]
    this.bindings[action] = code
    this.reset()
    try { localStorage.setItem(storage, JSON.stringify(this.bindings)) }
    catch { /* Keep this session's controls if persistence is disabled. */ }
    return true
  }
}
