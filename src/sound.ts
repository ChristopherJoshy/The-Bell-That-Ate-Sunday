import type { Game } from './game'

type Scene = 'title' | 'city' | 'depths' | 'boss' | 'garden' | 'ending'
type Surface = 'tile' | 'wet' | 'brass' | 'leaves'
type Situation = 'opening' | 'explore' | 'puzzle' | 'dialogue' | 'danger'
  | 'guard' | 'charge' | 'wave' | 'exposed' | 'victory' | 'defeat'
type Section = 'bass' | 'bow' | 'horn'
type Cue = 'move' | 'select' | 'jump' | 'dash' | 'land' | 'step' | 'hit' | 'hurt'
  | 'swing' | 'echo' | 'bell' | 'chime' | 'warn' | 'wave' | 'victory' | 'crow' | 'splash'

// Six eighth notes per bar. The opening question, D–A–F–E, resolves to F major
// when Sunday returns. Zero leaves space for the previous note to ring.
const chords = [
  [38, 53, 57, 64], [34, 53, 57, 62], [41, 53, 57, 60], [36, 52, 55, 62],
  [43, 50, 58, 65], [38, 53, 57, 62], [34, 53, 60, 62], [36, 52, 55, 60],
]
const melody = [
  [74, 0, 69, 77, 0, 76], [74, 0, 0, 0, 72, 69], [67, 0, 69, 72, 0, 0], [0, 0, 0, 67, 0, 72],
  [70, 0, 65, 74, 0, 72], [69, 0, 0, 65, 0, 0], [62, 0, 65, 72, 0, 70], [67, 0, 0, 0, 0, 0],
]
// Nell answers Pip's first four notes. The two lines finally land together.
const sunday = [
  [69, 0, 72, 77, 0, 76], [74, 0, 72, 70, 0, 69], [67, 0, 69, 72, 0, 74], [76, 0, 0, 72, 0, 0],
  [74, 0, 70, 67, 0, 69], [65, 0, 69, 74, 0, 72], [70, 0, 69, 67, 0, 64], [65, 0, 0, 0, 0, 0],
]
const tempo: Record<Scene, number> = { title: 55, city: 70, depths: 46, garden: 61, boss: 100, ending: 50 }
// "The Thirteenth Stroke". The heavy clock divides twelve eighths into
// 3 + 3 + 2 + 2 + 2, pulling against the familiar lilting six of the town.
// Bass, low strings, viola, horn, and its answering note in the next measure.
const warden = [
  [38, 50, 53, 62, 57], [34, 46, 53, 65, 64],
  [31, 43, 50, 58, 62], [33, 45, 52, 61, 64],
  [38, 50, 57, 69, 65], [36, 48, 55, 64, 60],
  [34, 46, 53, 62, 65], [33, 45, 52, 64, 61],
]
const violin = [
  [74, 77, 76, 69, 74, 76], [77, 74, 70, 65, 72, 74],
  [70, 74, 79, 77, 74, 70], [69, 73, 76, 81, 76, 73],
  [81, 77, 76, 74, 69, 74], [79, 76, 74, 72, 67, 72],
  [77, 74, 70, 77, 76, 74], [73, 69, 76, 73, 69, 73],
]
// Short reflections off the pavement and a longer, darker vault. Fading the
// two returns lets the last sounds linger when Pip steps through a doorway.
const rooms: Record<Scene, { surface: Surface; early: number; late: number }> = {
  title:  { surface: 'tile',   early: .21, late: .23 },
  city:   { surface: 'tile',   early: .31, late: .085 },
  depths: { surface: 'wet',    early: .18, late: .48 },
  boss:   { surface: 'brass',  early: .35, late: .26 },
  garden: { surface: 'leaves', early: .14, late: 0 },
  ending: { surface: 'leaves', early: .14, late: 0 },
}
const cooldown: Partial<Record<Cue, number>> = {
  step: .115, hurt: .18, echo: .36, chime: .12, bell: .6, victory: 2, crow: .5,
}
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const clamp = (v: number, min = 0) => Number.isFinite(v) ? Math.max(min, Math.min(1, v)) : 0

export class Sound {
  private ctx?: AudioContext
  private music!: GainNode
  private fx!: GainNode
  private score!: GainNode
  private ensemble!: GainNode
  private timbre!: Record<Section, PeriodicWave>
  private early!: GainNode
  private late!: GainNode
  private noise!: AudioBuffer
  private strings!: PeriodicWave
  private levels = [.72, .84]
  private region: Scene = 'title'
  private mode: Situation = 'opening'
  private phase = 1
  private critical = false
  private opponent?: Game['enemies'][number]
  private surface: Surface = 'tile'
  private nextTick = 0
  private paused = false
  private pulse = 0
  private next = 0
  private last: Partial<Record<Cue, number>> = {}

  unlock(): void {
    if (!this.ctx) {
      let ctx: AudioContext
      try { ctx = new AudioContext({ latencyHint: 'interactive' }) }
      catch { return } // Audio can be unavailable on locked-down browsers.
      this.ctx = ctx
      const master = ctx.createGain()
      master.gain.value = 1.36
      const compressor = ctx.createDynamicsCompressor()
      compressor.threshold.value = -10
      compressor.ratio.value = 8
      compressor.knee.value = 6
      master.connect(compressor).connect(ctx.destination)
      this.music = ctx.createGain()
      this.fx = ctx.createGain()
      this.score = ctx.createGain()
      this.score.connect(this.music)
      this.restartPhrase()
      this.music.gain.value = this.levels[0] ** 2
      this.fx.gain.value = this.levels[1] ** 2

      this.music.connect(master)
      this.fx.connect(master)
      const room = rooms[this.region]
      this.early = this.reflections(master, .61, .016, .42, room.early)
      this.late = this.reflections(master, 3.1, .058, .19, room.late)
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 5, ctx.sampleRate)
      const data = this.noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.strings = ctx.createPeriodicWave(new Float32Array(6), new Float32Array([0, 1, .28, .16, .05, .04]))
      const partials = (...amplitudes: number[]) =>
        ctx.createPeriodicWave(new Float32Array(amplitudes.length + 1), new Float32Array([0, ...amplitudes]))
      this.timbre = {
        bass: partials(1, .57, .32, .13, .09, .12, .04, .02),
        bow: partials(.91, .46, .48, .24, .31, .23, .16, .19, .084, .072, .08, .05, .046, .026, .017),
        horn: partials(.73, 1, .66, .49, .21, .088, .068, .049, .029, .015),
      }
      document.addEventListener('visibilitychange', () => this.sync())
      window.setInterval(() => this.schedule(), 50)
    }
    if (this.ctx.state !== 'running' || this.paused || document.hidden) this.sync()
  }

  private reflections(master: AudioNode, length: number, delay: number, brightness: number, amount: number) {
    const ctx = this.ctx!
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * length), ctx.sampleRate)
    for (let side = 0; side < 2; side++) {
      const data = ir.getChannelData(side)
      let low = 0
      for (let i = Math.floor(ctx.sampleRate * delay); i < data.length; i++) {
        low += (Math.random() * 2 - 1 - low) * brightness
        data[i] = low * (1 - i / data.length) ** 4
      }
    }
    const hall = ctx.createConvolver()
    hall.buffer = ir
    const wet = ctx.createGain()
    wet.gain.value = amount
    this.music.connect(hall)
    this.fx.connect(hall)
    hall.connect(wet).connect(master)
    return wet
  }

  private sync() {
    const ctx = this.ctx!
    const change = this.paused || document.hidden ? ctx.suspend() : ctx.resume()
    void change.catch(() => {}) // A new user gesture can retry a denied resume.
  }

  pause(value: boolean): void {
    this.paused = value
    if (this.ctx) this.sync()
  }

  mix(music: number, sfx: number): void {
    this.levels = [clamp(music), clamp(sfx)]
    if (!this.ctx) return
    const now = this.ctx.currentTime
    this.music.gain.setTargetAtTime(this.levels[0] ** 2, now, .018)
    this.fx.gain.setTargetAtTime(this.levels[1] ** 2, now, .018)
  }

  private restartPhrase() {
    this.pulse = this.next = 0
    if (!this.ctx) return
    // Fade the old notes, including any scheduled just ahead of a room cut.
    const t = this.ctx.currentTime
    this.ensemble?.gain.cancelScheduledValues(t).setTargetAtTime(0, t, .052)
    this.ensemble = this.ctx.createGain()
    this.ensemble.connect(this.score)
    this.ensemble.gain.value = this.dynamics()
  }

  scene(name: Scene, surface: Surface = rooms[name].surface): void {
    this.surface = surface
    const retry = this.mode === 'defeat'
    if (this.region === name && !retry) return
    if (retry || this.region === 'boss' || name === 'boss' || name === 'ending' || name === 'title') {
      this.restartPhrase()
    }
    this.region = name
    if (name === 'title') this.opponent = undefined
    this.situation(name === 'boss' ? 'guard' : name === 'title' ? 'opening' : 'explore')
    if (name === 'city') this.nextTick = (this.ctx?.currentTime ?? 0) + 4 + Math.random() * 4
    if (this.ctx) {
      const t = this.ctx.currentTime
      this.early.gain.setTargetAtTime(rooms[name].early, t, .15)
      this.late.gain.setTargetAtTime(rooms[name].late, t, .22)
    }
  }

  follow({ room, data, player, enemies }: Game): void {
    const warden = enemies[0]
    if (warden?.kind === 'warden') {
      if (!warden.hp) {
        // A previously cleared room loaded from a save must stay quiet.
        if (this.opponent === warden) {
          this.opponent = undefined
          this.situation('victory')
        }
        return
      }
      this.opponent = warden
      const mode = warden.exposed ? 'exposed' : warden.state !== 'warn' ? 'guard'
        : warden.intent === 'wave' ? 'wave' : 'charge'
      this.situation(mode, warden.phase, data.hp === 1)
      return
    }
    this.opponent = undefined
    if (room.nell !== undefined && data.ended) {
      this.scene('ending')
      return
    }
    const danger = enemies.some(e => e.hp && (e.state === 'warn' || e.state === 'strike'
      || Math.abs(e.x - player.x) < 7))
    const puzzle = room.gate && player.x > room.gate[0] - 5 && !data.gates.includes(data.room)
    this.situation(danger ? 'danger' : puzzle ? 'puzzle' : 'explore', 1, data.hp === 1)
  }

  private dynamics() {
    switch (this.mode) {
      case 'dialogue': return .46
      case 'charge': case 'wave': return .74
      case 'exposed': return .84
      case 'puzzle': return .81
      default: return 1
    }
  }

  // This can be called on every gameplay tick. The pulse continues through
  // guard changes, so a late strike or short exposure never restarts the bar.
  situation(mode: Situation, phase = 1, critical = false): void {
    phase = Math.min(3, Math.max(1, Math.round(phase)))
    if (this.mode === mode && this.phase === phase && this.critical === critical) return
    const previous = this.mode, rising = this.phase < phase
    this.mode = mode
    this.phase = phase
    this.critical = critical
    if (!this.ctx) return
    const t = this.ctx.currentTime + .008
    if (mode === 'defeat') {
      this.restartPhrase()
      // The four notes unwind as the clock turns back. Wait for a retry.
      for (const [i, note] of [64, 65, 57, 50].entries()) {
        this.bell(this.ensemble, t + [.08, .25, .52, .96][i], note, .124, .39 - i * .26, 3.3)
      }
      this.air(this.ensemble, t, 146, .98, .27, 0, 2380, .91)
      return
    }
    this.ensemble.gain.setTargetAtTime(this.dynamics(), t, mode === 'dialogue' ? .11 : .052)
    if (mode === 'victory') {
      this.pulse = 0
      this.next = t + 3.6
      this.cadence(t)
      return
    }
    if (this.region !== 'boss') return
    if (rising) {
      this.drum(t, 1.1, 0)
      this.air(this.ensemble, t, 800, .98, .16, -.33, 3250, .14)
    }
    if (mode === previous) return
    // Keep the centre and the first 200ms clear for the gameplay warning.
    if (mode === 'charge') {
      this.section('bass', t + .09, 33, .65, .093, -.38, .4)
      this.air(this.ensemble, t, 140, .68, .19, .45, 1910, .57)
    } else if (mode === 'wave') {
      this.section('bow', t + .13, 76, .72, .042, .53, .37)
      this.section('bow', t + .19, 77, .58, .04, -.53, .28)
    } else if (mode === 'exposed') {
      this.bell(this.ensemble, t, 81, .081, .48, 1.48)
      this.bell(this.ensemble, t + .122, 77, .067, -.36, 1.38)
    }
  }

  // Pairs of slightly detuned desks swell through a shared, moving filter.
  // Harmonics brighten before the attack peaks and soften through the release.
  private section(kind: Section, t: number, note: number, length: number,
                  level: number, pan: number, rise: number) {
    const ctx = this.ctx!, pitch = hz(note)
    const filter = ctx.createBiquadFilter()
    const cutoff = kind === 'horn' ? 7.9 : kind === 'bow' ? 5.8 : 6.8
    filter.type = 'lowpass'
    filter.Q.value = -.8
    filter.frequency.setValueAtTime(pitch * 1.85, t)
    filter.frequency.exponentialRampToValueAtTime(pitch * cutoff, t + rise)
    filter.frequency.exponentialRampToValueAtTime(pitch * 2.2, t + length)
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(level, t + rise)
    env.gain.linearRampToValueAtTime(level * .71, t + length * .72)
    env.gain.exponentialRampToValueAtTime(.00001, t + length)
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = pan
    filter.connect(env).connect(stereo).connect(this.ensemble)
    for (const sign of [-1, 1]) {
      const osc = ctx.createOscillator()
      osc.setPeriodicWave(this.timbre[kind])
      osc.frequency.value = pitch
      const cents = sign * (kind === 'bass' ? 2.5 : 5)
      osc.detune.setValueAtTime(cents - (kind === 'horn' ? 28 : 6), t)
      osc.detune.linearRampToValueAtTime(cents, t + rise)
      osc.detune.linearRampToValueAtTime(cents * 1.61, t + length)
      osc.connect(filter)
      osc.start(t)
      osc.stop(t + length)
    }
  }

  private drum(t: number, strength: number, pan: number) {
    const bus = this.ensemble
    this.tone(bus, t, 116, .78, strength * .186, pan * .28, 45, .006)
    this.tone(bus, t, 173, .4, strength * .078, pan, 85, .004)
    this.air(bus, t, 1100, .35, strength * .21, pan, 284, .007)
  }

  private cadence(t: number) {
    // The minor second in the warning opens outward to an F-major sixth.
    this.drum(t, .74, .08)
    for (const [i, note] of [41, 48, 57, 62, 65].entries()) {
      this.section(i < 2 ? 'bass' : 'bow', t + .085 * i, note, 3.42, i ? .042 : .073,
        (i - 2) * .24, .69)
    }
    for (const [i, note] of [74, 69, 77, 76, 81].entries()) {
      this.bell(this.ensemble, t + .24 + [0, .31, .55, 1.02, 1.61][i], note, .092, (i - 2) * .21, 3.15)
    }
  }

  private voice(source: AudioScheduledSourceNode, input: AudioNode, bus: AudioNode,
                t: number, length: number, volume: number, pan: number, attack: number) {
    const ctx = this.ctx!
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + attack)
    env.gain.exponentialRampToValueAtTime(.00001, t + length)
    const stereo = ctx.createStereoPanner()
    stereo.pan.value = clamp(pan, -1)
    input.connect(env).connect(stereo).connect(bus)
    source.start(t)
    source.stop(t + length)
  }

  private tone(bus: AudioNode, t: number, pitch: number, length: number, volume: number,
               pan = 0, end = pitch, attack = .007, bowed = false) {
    const osc = this.ctx!.createOscillator()
    if (bowed) osc.setPeriodicWave(this.strings)
    osc.frequency.setValueAtTime(pitch, t)
    if (end !== pitch) osc.frequency.exponentialRampToValueAtTime(end, t + length * .68)
    this.voice(osc, osc, bus, t, length, volume, pan, attack)
  }

  private air(bus: AudioNode, t: number, pitch: number, length: number, volume: number,
              pan: number, end = pitch, attack = .008) {
    const ctx = this.ctx!
    const wind = ctx.createBufferSource()
    wind.buffer = this.noise
    wind.loop = true
    wind.playbackRate.value = .9 + Math.random() * .2
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1.4
    filter.frequency.setValueAtTime(pitch, t)
    filter.frequency.exponentialRampToValueAtTime(end, t + length * .65)
    wind.connect(filter)
    this.voice(wind, filter, bus, t, length, volume, pan, attack)
  }

  private bell(bus: AudioNode, t: number, note: number, level: number, pan: number, length = 2.8) {
    const pitch = hz(note)
    this.tone(bus, t, pitch, length, level, pan)
    this.tone(bus, t, pitch * 2.008, length * .59, level * .32, pan)
    this.tone(bus, t, pitch * 4.17, length * .21, level * .133, pan)
  }

  private schedule() {
    const ctx = this.ctx!
    if (this.paused || this.mode === 'defeat' || document.hidden || ctx.state !== 'running') return
    if (this.region === 'city' && this.nextTick < ctx.currentTime + .16) {
      // A single distant escapement, heard in gaps between rooftops.
      const t = Math.max(this.nextTick, ctx.currentTime + .012)
      const pan = Math.random() < .5 ? -.64 : .64
      this.air(this.fx, t, 3640, .046, .092, pan, 1200, .002)
      this.tone(this.fx, t, 1310, .112, .028, pan, 1240, .002)
      this.tone(this.fx, t + .5, 955, .087, .022, pan, 813, .002)
      this.nextTick = t + 9 + Math.random() * 8
    }
    // Schedule against the audio clock. Skip missed time after a long frame.
    this.next = Math.max(this.next, ctx.currentTime + .012)
    while (this.next < ctx.currentTime + .16) {
      const step = 20 / (tempo[this.region] + (this.region === 'boss' ? (this.phase - 1) * 6 : 0))
      this.beat(this.next, step)
      this.next += step
      this.pulse++
    }
  }

  private wardenBeat(t: number, step: number) {
    const i = this.pulse % 12, bar = Math.floor(this.pulse / 12) % 8
    const [root, low, mid, call, answer] = warden[bar]
    const side = bar % 2 ? 1 : -1
    const open = this.mode === 'exposed'
    const alarm = this.mode === 'wave' || this.mode === 'charge'
    const accent = i === 0 || i === 6 || i === 10
    const fill = i === 3 || i === 8
    const bus = this.ensemble

    if (i === 0 || i === 6) {
      this.section('bass', t, root, step * 6.38, open ? .047 : .092, -.07, step * .38)
      this.section('bow', t, mid, step * 7.1, open ? .031 : .047, -.53, step * 2.59)
      if (!open && !alarm) {
        this.section('horn', t, i ? answer : call, step * (i ? 3.8 : 5.2), .069, .21 * side, step * .78)
        if (this.phase > 1) this.section('horn', t + .028, low, step * 3.8, .046, -.34 * side, .084)
      }
    }
    if (open) {
      // The shield opening leaves a pocket of space in the orchestra.
      if (i % 2 === 0) this.bell(bus, t, violin[bar][i / 2], .059, side * .42, 1.68)
      return
    }
    if (!alarm && (accent || fill)) {
      this.drum(t, i === 0 ? 1 : accent ? .76 : .44, (i % 4 ? -.3 : .3))
      if (i === 10 && this.phase === 3) this.drum(t + 1.5 * step, .51, .4)
    }
    if (this.phase >= 2 && !alarm && (i === 3 || i === 8 || i === 11)) {
      this.air(bus, t, 3270, .154, .104, .38 * side, 1540, .004)
      this.tone(bus, t, 215, .181, .073, .27, 154)
    }
    if (i === 0 || i === 8) this.bell(bus, t, i ? answer + 12 : low, .079, -.38 * side, step * 9)
    if (i === 9 && bar % 2 === 1) this.air(bus, t, 610, step * 4, .14, -.4, 5040, step * 2.9)
    // A dry, alternating escapement. Higher phases introduce the violins
    // above it, then a sixteenth-note response on the other side of the room.
    const bassNote = [low, mid, low, low, low + 7, mid, low, mid, low + 7, mid, low, mid][i]
    this.section('bow', t, bassNote, step * 1.07, accent ? .067 : .042, i % 2 ? .35 : -.35, .023)
    if (this.phase >= 2 && i % 2 === 0) {
      this.section('bow', t, violin[bar][i / 2], step * 2.43, alarm ? .025 : .039, -.48, step * .41)
    }
    if (this.phase === 3 && !alarm) {
      this.section('bow', t + step * .5, i % 3 === 0 ? mid + 12 : low + 12,
        step * .83, .026, .49, .018)
    }
  }

  private beat(t: number, step: number) {
    const region = this.region
    const deep = region === 'depths'
    const beat = this.pulse % 6
    const bar = Math.floor(this.pulse / 6) % 8
    const phrase = Math.floor(this.pulse / 48) % 4
    const finale = region === 'ending'
    const chord = chords[finale ? [2, 1, 4, 3, 4, 5, 3, 2][bar] : bar]
    const bus = this.ensemble
    const side = bar % 2 ? -.46 : .46
    const spread = Math.random() * 1.5 - .75
    if (this.critical && beat % 3 === 0) {
      this.tone(bus, t, 94, .39, .128, 0, 47)
      this.tone(bus, t + .151, 79, .29, .079, 0, 53)
    }
    if (region === 'boss') return this.wardenBeat(t, step)

    if (this.mode === 'opening' || this.mode === 'dialogue') {
      const talking = this.mode === 'dialogue'
      if (beat === 0) {
        this.section('bow', t, chord[0] + 12, step * 8, .048, -.33, step * 2)
        this.section('bow', t, chord[2], step * 9, .031, .36, step * 2.8)
        this.air(this.fx, t, 330, step * 10, .053, spread, 940, step * 4)
      }
      const note = melody[bar][beat]
      if (note && (!talking || beat % 3 === 0)) {
        this.bell(bus, t, note - (talking ? 12 : 0), .087, side, 3.27)
        if (!talking && beat === 0) this.bell(bus, t + step * .73, note + 12, .035, -side, 2.3)
      }
      return
    }
    if (this.mode === 'puzzle') {
      // Two complementary lines mark the real plate and the echo's answer.
      const n = chord[[1, 2, 3, 2, 1, 3][beat]]
      this.tone(bus, t, hz(n + 12), 1.22, .085, -.54, undefined, .011, true)
      this.bell(bus, t + step * .62, n, .054, .54, 1.74)
      if (!beat) this.section('bass', t, chord[0], step * 7, .051, 0, step * 1.96)
      return
    }
    if (this.mode === 'danger') {
      this.section('bow', t, chord[beat % 3], step * 1.12, .069, -.32, .027)
      this.section('bow', t + .5 * step, chord[1 + beat % 2], step * .75, .038, .32, .016)
      if (beat % 3 === 0) this.drum(t, .53, side)
      if (beat === 5) this.bell(bus, t, chord[3] + 12, .067, side, .91)
      return
    }
    if (beat === 0) {
      // Warm bowed fifths, with slow contrary pitch drift in the upper voices.
      chord.forEach((note, i) => {
        if (deep && i === 3) return
        const f = hz(note)
        this.tone(bus, t, f, 15 * step, i ? .052 : .094, (i - 1.5) * .32,
          f * (i % 2 ? .997 : 1.003), step * 1.7, true)
      })
      this.air(this.fx, t, deep ? 810 : 370, 12 * step, deep ? .068 : .056,
        spread, deep ? 1480 : 720, 3 * step)
    }
    const lead = (finale ? sunday : melody)[bar][beat]
    if (finale && beat === 0) {
      this.section('bow', t, chord[2], step * 6.8, .049, -.36, step * 1.34)
      if (melody[bar][0]) this.bell(bus, t + step * 1.5, melody[bar][0] - 12, .063, -side, 2.46)
    }
    if (lead && (!deep || beat === 0) && (phrase !== 2 || beat === 0 || region === 'ending')) {
      const low = deep || phrase === 1
      this.bell(bus, t, lead - (low ? 12 : 0), beat ? .075 : .098, side * .55, deep ? 4.8 : 3.7)
    }
    if (deep) {
      if (this.surface === 'brass') {
        // The Sugarworks and Pendulum Walk trade the drips for a brass escapement.
        const pan = beat % 2 ? -.48 : .48
        this.air(this.fx, t, 3200, .077, .083, pan, 1160, .002)
        this.tone(this.fx, t, beat % 2 ? 996 : 748, .122, .026, pan, undefined, .002)
        if (beat % 3 === 0) this.section('bass', t, chord[0], step * 2.18, .065, 0, .05)
      } else if (Math.random() < .39) {
        const f = 460 + Math.random() * 640
        const drop = t + Math.random() * .2
        this.tone(this.fx, drop, f, .15, .041, spread, f * 1.85)
        this.air(this.fx, drop, 1480, .39, .048, spread, 3100)
        this.tone(this.fx, drop + .136, f, .22, .012, -spread, f * 1.85)
      }
    } else {
      if (region === 'garden' || region === 'city' || phrase === 3) {
        const pluck = hz(chord[[1, 2, 3, 1, 3, 2][beat]])
        if (beat !== 4 || phrase % 2) this.tone(bus, t, pluck, .96, .064, -side, pluck, .012, true)
      }
      if (beat === 4 && bar % 2 && Math.random() < (region === 'garden' ? .58 : .2)) {
        const f = 1640 + Math.random() * 410
        this.tone(this.fx, t, f, .18, .018, spread, f * 1.34, .035)
        this.tone(this.fx, t + .17, f * 1.3, .21, .014, spread, f * .9, .025)
      }
    }
  }

  private footfall(t: number, landing: boolean, pan: number, pitch: number) {
    const bus = this.fx
    const weight = landing ? 1.8 : 1
    const length = landing ? .26 : .105
    const soft = this.surface === 'leaves'
    this.tone(bus, t, (soft ? 127 : 175) * pitch, length, .072 * weight, pan, landing ? 67 : 94)
    switch (this.surface) {
      case 'tile':
        this.air(bus, t, 1420 * pitch, length, .21 * weight, pan, 570)
        this.tone(bus, t + .012, 823 * pitch, .084, .028 * weight, pan, 732, .003)
        break
      case 'wet':
        this.air(bus, t, 820 * pitch, length, .19 * weight, pan, 2410)
        this.tone(bus, t + .027, 428 * pitch, .105, .036 * weight, pan, 940)
        if (landing) this.air(bus, t + .047, 1450, .28, .14, -.27, 3620)
        break
      case 'brass':
        this.air(bus, t, 2280 * pitch, length, .15 * weight, pan, 1080)
        this.tone(bus, t, 565 * pitch, .27, .047 * weight, pan, undefined, .003)
        this.tone(bus, t, 1357 * pitch, .19, .022 * weight, pan, undefined, .003)
        break
      case 'leaves':
        this.air(bus, t, 655 * pitch, length, .14 * weight, pan, 320)
        this.air(bus, t + .032, 1960 * pitch, length * 1.5, .109 * weight, pan, 3650)
        break
    }
  }

  play(name: Cue, pan = 0): void {
    const ctx = this.ctx
    if (!ctx || this.paused || document.hidden || !this.levels[1]) return
    const t = ctx.currentTime
    if (t - (this.last[name] ?? -10) < (cooldown[name] ?? .065)) return
    this.last[name] = t
    const bus = this.fx
    const v = .93 + Math.random() * .14
    const ring = (note: number, gain: number, delay = 0, tail = 1) =>
      this.bell(bus, t + delay, note, gain, pan, tail)
    const sweep = (from: number, to: number, length: number, gain: number) =>
      this.tone(bus, t, from * v, length, gain, pan, to * v)
    const wind = (from: number, to: number, length: number, gain: number) =>
      this.air(bus, t, from * v, length, gain, pan, to, length * .11)
    if (name === 'hurt' || name === 'bell' || name === 'victory' || name === 'warn' || name === 'wave') {
      const duck = this.score.gain
      duck.cancelScheduledValues(t)
      duck.setTargetAtTime(.42, t, .016)
      duck.setTargetAtTime(1, t + .19, .32)
    }
    switch (name) {
      case 'move': ring(74, .075, 0, .28); break
      case 'select': ring(69, .104); ring(76, .086, .074); break
      case 'jump': wind(470, 1760, .31, .23); sweep(230, 525, .23, .069); break
      case 'dash': wind(1750, 270, .52, .51); sweep(340, 66, .4, .12); break
      case 'land':
      case 'step': this.footfall(t, name === 'land', pan, v); break
      case 'hit': wind(2650, 380, .3, .55); sweep(224, 59, .33, .25); ring(67, .08, 0, .33); break
      case 'hurt': wind(820, 230, .58, .41); sweep(213, 42, .63, .32); sweep(274, 54, .49, .15); break
      case 'swing': wind(560, 2310, .31, .4); break
      case 'echo': ring(62, .17, 0, 2.8); ring(69, .104, .124, 2.5); ring(76, .066, .24, 2.2); break
      case 'bell': ring(50, .25, 0, 5); ring(38, .16, 0, 5.8); ring(69, .084, .05, 3.8); break
      case 'chime': ring(81, .106); ring(86, .089, .12); break
      case 'warn':
        // Keep both calls audible in the far ear even at the arena walls.
        this.tone(bus, t, 339 * v, .39, .21, pan * .72, 424 * v)
        this.tone(bus, t, 678 * v, .32, .065, pan * .72, 848 * v)
        this.tone(bus, t + .19, 421, .31, .17, pan * .72, 334)
        break
      case 'wave':
        // Three pulses through the floor, all within the shortest .7s windup.
        this.air(bus, t, 180, .61, .29, 0, 610, .26)
        for (let i = 0; i < 3; i++) {
          const pitch = [131, 147, 196][i]
          this.tone(bus, t + i * .16, pitch, .26, .2, pan * .72, pitch * .8, .012, true)
        }
        break
      case 'victory': [62, 69, 77, 76, 81].forEach((n, i) => ring(n, .164, i * .177, 3.6)); break
      case 'crow':
        wind(870, 540, .49, .27)
        this.tone(bus, t, 464 * v, .46, .096, pan, 319, .066, true)
        this.tone(bus, t, 608 * v, .43, .058, pan, 347, .072, true)
        break
      case 'splash':
        wind(650, 2120, .78, .48)
        for (let i = 0; i < 5; i++) {
          const f = 264 + Math.random() * 560
          this.tone(bus, t + i * .054, f, .135, .065, pan, f * 1.89)
        }
    }
  }
}
