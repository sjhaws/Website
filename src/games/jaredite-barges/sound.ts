// Music and chimes for Jaredite Barges, made in code with the Web Audio API,
// so the game needs no sound files. They play through Phaser's sound manager,
// so its mute switch applies to them, and they pause with it when the tab is
// hidden.
//
// The tune (music.ts) plays on a retro square-wave lead over soft chords, a
// bass and the swell of waves. A glowing stone fades it out for a few
// seconds while chimes ring, then brings it back.
//
// To use recorded music instead, load the file in BootScene (screens.ts) and
// play it with Phaser's sound manager in Soundtrack.play().

import * as Phaser from 'phaser'
import {
  CHIME_GAP,
  CHIMES,
  CHORDS,
  MELODY,
  midi,
  PROGRESSION,
  STEPS_PER_BAR,
} from './music.ts'

/** Seconds per eighth note. Six to a bar. */
const EIGHTH = 0.2
const MUSIC_VOLUME = 0.55
const LOOKAHEAD = 0.3 // seconds of music scheduled ahead
const TICK_MS = 50 // how often more is scheduled

const CHIME_FADE_OUT = 0.4
const CHIME_HOLD = 2.4 // seconds of quiet for the chimes
const CHIME_FADE_IN = 1.2

const LOOP_STEPS = PROGRESSION.length * STEPS_PER_BAR

type Voice = (time: number) => void

const frequency = (note: number) => 440 * 2 ** ((note - 69) / 12)

const SOUNDTRACK = 'soundtrack'
const MUTED_KEY = 'hawsfun.jaredite-barges.muted'

/** Whether the player turned the sound off last time. */
export function savedMute(): boolean {
  try {
    return JSON.parse(localStorage.getItem(MUTED_KEY) ?? 'false') === true
  } catch {
    // Storage can be blocked (private browsing) or hold malformed JSON.
    return false
  }
}

function saveMute(muted: boolean) {
  try {
    localStorage.setItem(MUTED_KEY, JSON.stringify(muted))
  } catch {
    // Not saved; the setting still holds for this visit.
  }
}

/**
 * Whether the sound is off. Phaser only applies `sound.mute` a moment after
 * it's set (reading it straight back gives the old value), so the game keeps
 * its own copy.
 */
export function isMuted(game: Phaser.Game): boolean {
  return game.registry.get(MUTED_KEY) === true
}

/** Turns the sound off or on, and remembers it (`save`) for next visit. */
export function setMuted(game: Phaser.Game, muted: boolean, save = true) {
  game.registry.set(MUTED_KEY, muted)
  game.sound.mute = muted
  if (save) saveMute(muted)
}

/** The game's one Soundtrack, made by BootScene. */
export function soundtrackOf(scene: Phaser.Scene): Soundtrack {
  return scene.registry.get(SOUNDTRACK) as Soundtrack
}

export class Soundtrack {
  private context: AudioContext | null = null
  /** The sound manager's input: chimes go straight here. */
  private output: AudioNode | null = null
  /** The music goes through this, to fade it. */
  private music: GainNode | null = null
  private noise: AudioBuffer | null = null
  /** What starts on each eighth of the loop. */
  private score: Voice[][] = []
  private step = 0
  private nextTime = 0
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(game: Phaser.Game) {
    game.registry.set(SOUNDTRACK, this)
    game.events.once(Phaser.Core.Events.DESTROY, () => this.destroy())
    // Only Web Audio can make sounds in code. Without it, stay silent.
    const manager = game.sound
    if (!(manager instanceof Phaser.Sound.WebAudioSoundManager)) return
    const context = manager.context
    this.context = context
    this.output = manager.destination
    this.music = context.createGain()
    this.music.gain.value = MUSIC_VOLUME
    this.music.connect(this.output)
    this.noise = makeNoise(context)
    this.score = this.writeScore()
  }

  /** Starts the music, unless it's already playing. */
  play() {
    const { context, music } = this
    if (!context || !music || this.timer !== null) return
    const now = context.currentTime
    music.gain.cancelScheduledValues(now)
    music.gain.setValueAtTime(MUSIC_VOLUME, now)
    this.step = 0
    this.nextTime = now + 0.1
    this.timer = setInterval(() => this.schedule(), TICK_MS)
    this.schedule()
  }

  /** Fades the music out and stops it. */
  stop() {
    const { context, music } = this
    if (!context || !music || this.timer === null) return
    clearInterval(this.timer)
    this.timer = null
    const now = context.currentTime
    music.gain.cancelScheduledValues(now)
    music.gain.setValueAtTime(music.gain.value, now)
    music.gain.linearRampToValueAtTime(0, now + 0.6)
  }

  /** Chimes for a glowing stone, with the music stepping aside for them. */
  chime() {
    const { context, music } = this
    if (!context || !music) return
    const now = context.currentTime
    const gain = music.gain
    gain.cancelScheduledValues(now)
    gain.setValueAtTime(gain.value, now)
    gain.linearRampToValueAtTime(0, now + CHIME_FADE_OUT)
    gain.setValueAtTime(0, now + CHIME_HOLD)
    gain.linearRampToValueAtTime(MUSIC_VOLUME, now + CHIME_HOLD + CHIME_FADE_IN)
    CHIMES.forEach((note, i) =>
      this.bell(midi(note), now + 0.15 + i * CHIME_GAP),
    )
  }

  destroy() {
    if (this.timer !== null) clearInterval(this.timer)
    this.timer = null
    this.music?.disconnect()
    this.music = null
    this.output = null
    this.context = null
  }

  // Schedules every note due before the lookahead runs out.
  private schedule() {
    const { context } = this
    if (!context) return
    const now = context.currentTime
    // Fell behind (say, the browser throttled the timer): skip ahead rather
    // than playing everything missed at once.
    if (this.nextTime < now) this.nextTime = now + 0.05
    while (this.nextTime < now + LOOKAHEAD) {
      for (const voice of this.score[this.step]) voice(this.nextTime)
      this.step = (this.step + 1) % LOOP_STEPS
      this.nextTime += EIGHTH
    }
  }

  private writeScore(): Voice[][] {
    const score: Voice[][] = Array.from({ length: LOOP_STEPS }, () => [])
    let step = 0
    for (const bar of MELODY) {
      for (const written of bar.split(' ')) {
        const [name, eighths] = written.split(':')
        const note = midi(name)
        const length = Number(eighths) * EIGHTH
        score[step].push((time) => this.lead(note, time, length))
        step += Number(eighths)
      }
    }
    PROGRESSION.forEach((name, bar) => {
      const pad = CHORDS[name].pad.split(' ').map(midi)
      const root = midi(CHORDS[name].root)
      const start = bar * STEPS_PER_BAR
      const length = STEPS_PER_BAR * EIGHTH
      score[start].push((time) => {
        for (const note of pad) this.pad(note, time, length)
        this.bass(root, time, length / 2)
      })
      // The fifth above, on the bar's second beat.
      score[start + 3].push((time) => this.bass(root + 7, time, length / 2))
      if (bar % 2 === 0) score[start].push((time) => this.waves(time))
    })
    return score
  }

  /** A note that rises to `peak` and fades over `length` seconds. */
  private tone(
    type: OscillatorType,
    note: number,
    time: number,
    length: number,
    peak: number,
    attack: number,
    cutoff: number,
  ) {
    const { context, music } = this
    if (!context || !music) return
    const oscillator = context.createOscillator()
    oscillator.type = type
    oscillator.frequency.value = frequency(note)
    const filter = context.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = cutoff
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(peak, time + attack)
    envelope.gain.setTargetAtTime(peak * 0.6, time + attack, length / 3)
    envelope.gain.setTargetAtTime(0, time + length * 0.85, 0.05)
    oscillator.connect(filter).connect(envelope).connect(music)
    oscillator.start(time)
    oscillator.stop(time + length + 0.3)
  }

  private lead(note: number, time: number, length: number) {
    this.tone('square', note, time, length, 0.05, 0.01, 2200)
  }

  private pad(note: number, time: number, length: number) {
    this.tone('triangle', note, time, length + 0.1, 0.035, 0.25, 900)
  }

  private bass(note: number, time: number, length: number) {
    this.tone('triangle', note, time, length, 0.12, 0.01, 600)
  }

  /** The sea: a soft rush of noise swelling and falling away. */
  private waves(time: number) {
    const { context, music, noise } = this
    if (!context || !music || !noise) return
    const source = context.createBufferSource()
    source.buffer = noise
    source.loop = true
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 500
    filter.Q.value = 0.7
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(0.05, time + 1.2)
    envelope.gain.linearRampToValueAtTime(0, time + 2.4)
    source.connect(filter).connect(envelope).connect(music)
    source.start(time)
    source.stop(time + 2.5)
  }

  /** A bell: a pure tone and a higher, out-of-tune partial, ringing out. */
  private bell(note: number, time: number) {
    const { context, output } = this
    if (!context || !output) return
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(0.16, time + 0.005)
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 1.8)
    envelope.connect(output)
    for (const [ratio, level] of [
      [1, 1],
      [2.76, 0.35],
    ]) {
      const oscillator = context.createOscillator()
      oscillator.frequency.value = frequency(note) * ratio
      const gain = context.createGain()
      gain.gain.value = level
      oscillator.connect(gain).connect(envelope)
      oscillator.start(time)
      oscillator.stop(time + 1.9)
    }
  }
}

/** Two seconds of white noise, to filter into waves. */
function makeNoise(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 2,
    context.sampleRate,
  )
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  return buffer
}
