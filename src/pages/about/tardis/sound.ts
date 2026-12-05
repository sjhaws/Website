import type { SpotId } from '../content.tsx'

// The console room's sounds, all synthesized with the Web Audio API: no audio
// files. A low engine hum runs while the room is open; everything else is a
// short effect, and every area and prop has its own. Browsers only allow sound
// after a click or key press, so start() must be called from one.

/** Each area and prop's own sound, plus the room's other effects. */
export type SoundName = SpotId | 'close' | 'takeOff' | 'exit' | 'arcadeStart'

export type RoomSound = {
  /** Call from a click: creates or resumes audio and starts the hum. */
  start: () => void
  setMuted: (muted: boolean) => void
  play: (name: SoundName) => void
  dispose: () => void
}

/** Seconds the take-off sound lasts; matches the scene's take-off. */
export const TAKE_OFF_SECONDS = 5

const silent: RoomSound = {
  start() {},
  setMuted() {},
  play() {},
  dispose() {},
}

// The tune line by line, as MIDI notes (G major), with bass notes under the
// first and last notes of each line, and before the closing cadences.
const OLD_HUNDREDTH: { melody: number[]; bass: Record<number, number> }[] = [
  { melody: [67, 67, 66, 64, 62, 67, 69, 71], bass: { 0: 43, 7: 55 } },
  { melody: [71, 71, 71, 69, 67, 72, 71, 69], bass: { 0: 55, 7: 50 } },
  { melody: [67, 69, 71, 69, 67, 64, 66, 67], bass: { 0: 52, 6: 50, 7: 43 } },
  { melody: [74, 71, 67, 69, 72, 71, 69, 67], bass: { 0: 55, 6: 50, 7: 43 } },
]

export function createRoomSound(initiallyMuted: boolean): RoomSound {
  if (typeof window === 'undefined' || !('AudioContext' in window)) {
    return silent
  }
  let muted = initiallyMuted
  let ctx: AudioContext | null = null
  let master: GainNode
  let sfx: GainNode
  // Where the sound being scheduled goes: its own voice, or the echo.
  let out: AudioNode
  // The last sound played, so the next one can cut it short.
  let voice: GainNode | null = null
  let echo: AudioNode
  let humGain: GainNode
  let noiseBuffer: AudioBuffer
  const hum: AudioScheduledSourceNode[] = []

  const setup = (audio: AudioContext) => {
    const compressor = audio.createDynamicsCompressor()
    compressor.connect(audio.destination)
    master = audio.createGain()
    master.gain.value = muted ? 0 : 0.8
    master.connect(compressor)
    sfx = audio.createGain()
    sfx.connect(master)
    out = sfx

    // A cave echo: the dry sound plus fading, darkening repeats.
    const echoIn = audio.createGain()
    echoIn.connect(sfx)
    const delay = audio.createDelay(1)
    delay.delayTime.value = 0.27
    const feedback = audio.createGain()
    feedback.gain.value = 0.4
    const darken = audio.createBiquadFilter()
    darken.type = 'lowpass'
    darken.frequency.value = 1800
    echoIn.connect(delay).connect(darken).connect(feedback).connect(delay)
    darken.connect(sfx)
    echo = echoIn

    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    // The hum: a low chord, gently breathing. No noise layer: it hissed.
    humGain = audio.createGain()
    humGain.gain.value = 0.05
    const lowpass = audio.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 420
    humGain.connect(lowpass).connect(master)
    for (const [freq, type, level] of [
      [55, 'sine', 1],
      [82.6, 'sine', 0.6],
      [110.4, 'triangle', 0.25],
    ] as const) {
      const osc = audio.createOscillator()
      osc.type = type
      osc.frequency.value = freq
      const g = audio.createGain()
      g.gain.value = level
      osc.connect(g).connect(humGain)
      osc.start()
      hum.push(osc)
    }
    const lfo = audio.createOscillator()
    lfo.frequency.value = 0.12
    const lfoDepth = audio.createGain()
    lfoDepth.gain.value = 0.018
    lfo.connect(lfoDepth).connect(humGain.gain)
    lfo.start()
    hum.push(lfo)
  }

  // ---- building blocks

  const envelope = (
    gain: AudioParam,
    t: number,
    peak: number,
    attack: number,
    decay: number,
  ) => {
    gain.setValueAtTime(0.0001, t)
    gain.exponentialRampToValueAtTime(peak, t + attack)
    gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  }

  const tone = (
    audio: AudioContext,
    type: OscillatorType,
    freq: number,
    t: number,
    peak: number,
    attack: number,
    decay: number,
    endFreq?: number,
  ) => {
    const osc = audio.createOscillator()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, t + attack + decay)
    }
    const g = audio.createGain()
    envelope(g.gain, t, peak, attack, decay)
    osc.connect(g).connect(out)
    osc.start(t)
    osc.stop(t + attack + decay + 0.05)
    return osc
  }

  const noise = (
    audio: AudioContext,
    t: number,
    duration: number,
    filter: BiquadFilterType,
    freq: number,
    peak: number,
    endFreq?: number,
  ) => {
    const src = audio.createBufferSource()
    src.buffer = noiseBuffer
    const f = audio.createBiquadFilter()
    f.type = filter
    f.frequency.setValueAtTime(freq, t)
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + duration)
    const g = audio.createGain()
    envelope(g.gain, t, peak, Math.min(0.01, duration / 4), duration)
    src.connect(f).connect(g).connect(out)
    src.start(t)
    src.stop(t + duration + 0.05)
  }

  /** Plays what `play` schedules through the cave echo. */
  const withEcho = (play: () => void) => {
    const dry = out
    out = echo
    try {
      play()
    } finally {
      out = dry
    }
  }

  /** One piano note: a sine with a few fading harmonics. */
  const pianoNote = (
    audio: AudioContext,
    freq: number,
    t: number,
    peak: number,
    length: number,
  ) => {
    tone(audio, 'sine', freq, t, peak, 0.008, length)
    tone(audio, 'sine', freq * 2, t, peak / 3, 0.008, length * 0.55)
    tone(audio, 'sine', freq * 3, t, peak / 8, 0.008, length * 0.3)
  }

  /** A drop of water: a quick upward "plip". */
  const drip = (audio: AudioContext, t: number, freq: number, peak: number) =>
    tone(audio, 'sine', freq, t, peak, 0.003, 0.06, freq * 2.2)

  /** A plucked string: a bright buzz that mellows as it dies away. */
  const pluck = (
    audio: AudioContext,
    freq: number,
    t: number,
    peak: number,
  ) => {
    const osc = audio.createOscillator()
    osc.type = 'sawtooth'
    osc.frequency.value = freq
    const f = audio.createBiquadFilter()
    f.type = 'lowpass'
    f.frequency.setValueAtTime(3200, t)
    f.frequency.exponentialRampToValueAtTime(350, t + 0.9)
    const g = audio.createGain()
    envelope(g.gain, t, peak, 0.004, 1.6)
    osc.connect(f).connect(g).connect(out)
    osc.start(t)
    osc.stop(t + 1.7)
  }

  // ---- the sounds

  const sounds: Record<SoundName, (audio: AudioContext, t: number) => void> = {
    close(audio, t) {
      tone(audio, 'sine', 1320, t, 0.1, 0.005, 0.08)
      tone(audio, 'sine', 880, t + 0.06, 0.1, 0.005, 0.14)
    },
    console(audio, t) {
      // Career: a toggle switch, then the console chattering back.
      noise(audio, t, 0.015, 'highpass', 2500, 0.3)
      tone(audio, 'sine', 180, t, 0.25, 0.003, 0.06, 90)
      ;[1180, 880, 1560, 700, 1760, 1320, 990].forEach((f, i) =>
        tone(
          audio,
          i % 2 ? 'sine' : 'square',
          f,
          t + 0.1 + i * 0.065,
          i % 2 ? 0.09 : 0.04,
          0.003,
          0.045,
        ),
      )
    },
    library(audio, t) {
      // Education: a book slides out with a soft thump, then its pages
      // riffle.
      noise(audio, t, 0.12, 'bandpass', 900, 0.12, 500)
      tone(audio, 'sine', 140, t + 0.12, 0.35, 0.004, 0.14, 70)
      let at = t + 0.32
      for (let i = 0; i < 16; i++) {
        noise(audio, at, 0.012, 'bandpass', 3600 + (i % 3) * 700, 0.16)
        at += 0.05 - i * 0.002
      }
    },
    chalkboard(audio, t) {
      // Toolkit: chalk scratching out a few quick strokes, then a dot.
      ;[
        [0, 0.16, 3400],
        [0.22, 0.1, 4100],
        [0.38, 0.22, 3000],
      ].forEach(([at, length, freq]) => {
        const src = audio.createBufferSource()
        src.buffer = noiseBuffer
        const f = audio.createBiquadFilter()
        f.type = 'bandpass'
        f.frequency.value = freq
        f.Q.value = 4
        // The grain of the chalk: the stroke stutters as it drags.
        const grain = audio.createGain()
        grain.gain.value = 0.5
        const stutter = audio.createOscillator()
        stutter.type = 'square'
        stutter.frequency.value = 34
        const depth = audio.createGain()
        depth.gain.value = 0.5
        stutter.connect(depth).connect(grain.gain)
        const g = audio.createGain()
        envelope(g.gain, t + at, 0.35, 0.01, length)
        src.connect(f).connect(grain).connect(g).connect(out)
        for (const node of [src, stutter]) {
          node.start(t + at)
          node.stop(t + at + length + 0.05)
        }
      })
      tone(audio, 'sine', 900, t + 0.72, 0.15, 0.002, 0.04, 500)
      noise(audio, t + 0.72, 0.02, 'bandpass', 2000, 0.25)
    },
    hobbies(audio, t) {
      // Hobbies: a strum on the guitar, and the trike's bell.
      ;[98, 123.5, 146.8, 196, 246.9, 392].forEach((f, i) =>
        pluck(audio, f, t + i * 0.018, 0.07),
      )
      for (const at of [t + 0.85, t + 1.05]) {
        tone(audio, 'sine', 2350, at, 0.07, 0.002, 0.6)
        tone(audio, 'sine', 3430, at, 0.035, 0.002, 0.4)
        tone(audio, 'sine', 5450, at, 0.015, 0.002, 0.25)
      }
    },
    family(audio, t) {
      // Family: a camera shutter, the film winding on, and a warm chord.
      noise(audio, t, 0.012, 'highpass', 2500, 0.45)
      tone(audio, 'square', 1400, t, 0.04, 0.002, 0.02)
      noise(audio, t + 0.06, 0.015, 'highpass', 1800, 0.35)
      for (let i = 0; i < 5; i++) {
        noise(audio, t + 0.22 + i * 0.045, 0.02, 'bandpass', 1300, 0.14)
      }
      ;[261.6, 329.6, 392, 523.3].forEach((f) =>
        tone(audio, 'triangle', f, t + 0.55, 0.035, 0.25, 1.2),
      )
    },
    garage(audio, t) {
      // The roller door rattling up, then the car waking with a rising
      // electric whine and a soft two-note chime.
      noise(audio, t, 1.0, 'lowpass', 260, 0.18, 160)
      for (let i = 0; i < 14; i++) {
        const at = t + i * 0.065 * (1 - i / 30)
        noise(audio, at, 0.025, 'bandpass', 900 + i * 40, 0.2)
      }
      tone(audio, 'sine', 160, t + 1.0, 0.07, 0.25, 1.2, 760)
      tone(audio, 'triangle', 240, t + 1.0, 0.025, 0.25, 1.2, 1140)
      tone(audio, 'sine', 1318.5, t + 1.9, 0.08, 0.01, 0.6)
      tone(audio, 'sine', 1975.5, t + 2.08, 0.07, 0.01, 0.9)
    },
    doors(audio, t) {
      // The latch, then a slow creak: a buzzy tone wobbling through a narrow filter.
      const osc = audio.createOscillator()
      osc.type = 'sawtooth'
      osc.frequency.setValueAtTime(130, t)
      osc.frequency.linearRampToValueAtTime(85, t + 1.1)
      const wobble = audio.createOscillator()
      wobble.frequency.value = 11
      const depth = audio.createGain()
      depth.gain.value = 30
      wobble.connect(depth).connect(osc.frequency)
      const f = audio.createBiquadFilter()
      f.type = 'bandpass'
      f.frequency.value = 750
      f.Q.value = 5
      const g = audio.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.15)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2)
      noise(audio, t, 0.025, 'bandpass', 1500, 0.3)
      tone(audio, 'sine', 320, t, 0.12, 0.002, 0.05)
      osc.connect(f).connect(g).connect(out)
      for (const node of [osc, wobble]) {
        node.start(t)
        node.stop(t + 1.25)
      }
    },
    takeOff(audio, t) {
      // The lever: a ratchet, then a clunk.
      for (let i = 0; i < 4; i++) {
        noise(audio, t + i * 0.035, 0.02, 'highpass', 3000, 0.25)
      }
      noise(audio, t + 0.15, 0.08, 'lowpass', 1200, 0.6)
      tone(audio, 'sine', 95, t + 0.15, 0.6, 0.005, 0.2, 45)

      // The engines: a deep grind, a breathing roar and a rising whine.
      const start = t + 0.3
      const end = t + TAKE_OFF_SECONDS
      const body = audio.createOscillator()
      body.type = 'sawtooth'
      body.frequency.setValueAtTime(38, start)
      body.frequency.linearRampToValueAtTime(52, end)
      const bodyFilter = audio.createBiquadFilter()
      bodyFilter.type = 'lowpass'
      bodyFilter.frequency.value = 260
      const bodyGain = audio.createGain()
      bodyGain.gain.setValueAtTime(0.0001, start)
      bodyGain.gain.exponentialRampToValueAtTime(0.22, start + 1)
      bodyGain.gain.setValueAtTime(0.22, end - 1.5)
      bodyGain.gain.exponentialRampToValueAtTime(0.0001, end)
      body.connect(bodyFilter).connect(bodyGain).connect(out)

      const roar = audio.createBufferSource()
      roar.buffer = noiseBuffer
      roar.loop = true
      const roarFilter = audio.createBiquadFilter()
      roarFilter.type = 'bandpass'
      roarFilter.Q.value = 4
      roarFilter.frequency.value = 700
      const sweep = audio.createOscillator()
      sweep.frequency.value = 0.85
      const sweepDepth = audio.createGain()
      sweepDepth.gain.value = 450
      sweep.connect(sweepDepth).connect(roarFilter.frequency)
      const roarGain = audio.createGain()
      roarGain.gain.setValueAtTime(0.0001, start)
      roarGain.gain.exponentialRampToValueAtTime(0.35, start + 0.8)
      roarGain.gain.setValueAtTime(0.35, end - 1.5)
      roarGain.gain.exponentialRampToValueAtTime(0.0001, end)
      roar.connect(roarFilter).connect(roarGain).connect(out)

      const whine = audio.createOscillator()
      whine.type = 'triangle'
      whine.frequency.setValueAtTime(180, start)
      whine.frequency.exponentialRampToValueAtTime(640, end - 0.8)
      const whineGain = audio.createGain()
      whineGain.gain.setValueAtTime(0.0001, start)
      whineGain.gain.exponentialRampToValueAtTime(0.05, start + 2)
      whineGain.gain.exponentialRampToValueAtTime(0.0001, end)
      whine.connect(whineGain).connect(out)

      for (const node of [body, roar, sweep, whine]) {
        node.start(start)
        node.stop(end + 0.1)
      }
      // The hum swells with the engines, and a thump as we land.
      humGain.gain.setTargetAtTime(0.12, start, 0.4)
      humGain.gain.setTargetAtTime(0.05, end - 1, 0.5)
      tone(audio, 'sine', 70, end - 0.2, 0.7, 0.01, 0.6, 38)
      noise(audio, end - 0.2, 0.25, 'lowpass', 600, 0.3)
    },
    exit(audio, t) {
      // A rising rush of air as we step out into space.
      noise(audio, t, 1.2, 'bandpass', 250, 0.4, 2600)
      tone(audio, 'sine', 220, t, 0.06, 0.4, 0.8, 660)
    },
    arcade(audio, t) {
      // A coin clinks into the slot, rolls down, and the machine gives a
      // credit.
      for (const [at, peak] of [
        [0, 0.09],
        [0.11, 0.05],
      ]) {
        tone(audio, 'sine', 2480, t + at, peak, 0.002, 0.22)
        tone(audio, 'sine', 3710, t + at, peak * 0.7, 0.002, 0.16)
        tone(audio, 'sine', 5230, t + at, peak * 0.4, 0.002, 0.1)
      }
      noise(audio, t + 0.18, 0.3, 'bandpass', 2200, 0.05, 900)
      tone(audio, 'square', 523, t + 0.55, 0.05, 0.003, 0.07)
      tone(audio, 'square', 1046, t + 0.63, 0.05, 0.003, 0.14)
    },
    arcadeStart(audio, t) {
      // An ascending chiptune flourish.
      ;[1047, 1319, 1568, 2093].forEach((f, i) =>
        tone(audio, 'square', f, t + i * 0.06, 0.07, 0.003, 0.09),
      )
    },
    balloons(audio, t) {
      // A water balloon bursts, splashes, and drips.
      noise(audio, t, 0.03, 'highpass', 2500, 0.5)
      tone(audio, 'sine', 160, t, 0.3, 0.003, 0.1, 60)
      noise(audio, t + 0.03, 0.4, 'lowpass', 4000, 0.4, 300)
      ;[
        [0.3, 900],
        [0.42, 1250],
        [0.5, 760],
        [0.66, 1100],
        [0.9, 980],
      ].forEach(([at, f]) => drip(audio, t + at, f, 0.12))
    },
    cheeseCave(audio, t) {
      // Water dripping in a cool, echoing cave.
      withEcho(() => {
        drip(audio, t, 1050, 0.2)
        drip(audio, t + 0.62, 820, 0.16)
        drip(audio, t + 1.0, 1240, 0.12)
        tone(audio, 'sine', 65, t, 0.12, 0.3, 1.4)
      })
    },
    workbench(audio, t) {
      // Keyboard clacks, then a printer's stepper motors singing.
      for (let i = 0; i < 6; i++) {
        noise(
          audio,
          t + i * 0.07 + Math.random() * 0.02,
          0.02,
          'bandpass',
          2500,
          0.3,
        )
      }
      ;[220, 247, 196, 262, 220, 294].forEach((f, i) =>
        tone(audio, 'square', f, t + 0.5 + i * 0.11, 0.03, 0.005, 0.1),
      )
    },
    coatStand(audio, t) {
      // The swish of a long coat, and its wooden hanger knocking the pole.
      noise(audio, t, 0.35, 'bandpass', 1800, 0.25, 700)
      noise(audio, t + 0.25, 0.3, 'bandpass', 1200, 0.15, 500)
      for (const [at, f] of [
        [0.5, 620],
        [0.68, 560],
      ]) {
        tone(audio, 'sine', f, t + at, 0.18, 0.002, 0.07)
        tone(audio, 'triangle', f * 2.7, t + at, 0.04, 0.002, 0.03)
      }
    },
    piano(audio, t) {
      // A verse of the hymn "Old Hundredth" ("Praise God, from Whom All
      // Blessings Flow", 1551, public domain), with a simple bass.
      const beat = 0.42
      const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
      let at = t
      for (const { melody, bass } of OLD_HUNDREDTH) {
        melody.forEach((note, i) => {
          // Each line opens and closes on a held note.
          const beats = i === 0 || i === melody.length - 1 ? 2 : 1
          pianoNote(audio, hz(note), at, 0.11, beats * beat + 0.5)
          const low = bass[i]
          if (low) pianoNote(audio, hz(low), at, 0.07, beats * beat + 0.8)
          at += beats * beat
        })
      }
    },
  }

  // ---- the controls

  const onVisibility = () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend()
    else if (!muted) void ctx.resume()
  }
  document.addEventListener('visibilitychange', onVisibility)

  return {
    start() {
      if (!ctx) {
        ctx = new AudioContext()
        setup(ctx)
      }
      if (!muted) void ctx.resume()
    },
    setMuted(next) {
      muted = next
      if (!ctx) return
      master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05)
      if (!muted) void ctx.resume()
    },
    play(name) {
      if (!ctx || muted) return
      // A new sound cuts the last one short, so the hymn stops when you
      // move on.
      const now = ctx.currentTime
      const last = voice
      if (last) {
        last.gain.setTargetAtTime(0, now, 0.08)
        setTimeout(() => last.disconnect(), 1000)
      }
      voice = ctx.createGain()
      voice.connect(sfx)
      out = voice
      try {
        sounds[name](ctx, now + 0.01)
      } finally {
        out = sfx
      }
    },
    dispose() {
      document.removeEventListener('visibilitychange', onVisibility)
      for (const node of hum) node.stop()
      void ctx?.close()
      ctx = null
    },
  }
}
