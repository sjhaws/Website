// The console room's sounds, all synthesized with the Web Audio API: no audio
// files. A low engine hum runs while the room is open; everything else is a
// short effect. Browsers only allow sound after a click or key press, so
// start() must be called from one.

export type SoundName =
  | 'select'
  | 'close'
  | 'doors'
  | 'takeOff'
  | 'exit'
  | 'arcade'
  | 'balloons'
  | 'cheeseCave'
  | 'workbench'
  | 'piano'
  | 'coatStand'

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

export function createRoomSound(initiallyMuted: boolean): RoomSound {
  if (typeof window === 'undefined' || !('AudioContext' in window)) {
    return silent
  }
  let muted = initiallyMuted
  let ctx: AudioContext | null = null
  let master: GainNode
  let sfx: GainNode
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

    noiseBuffer = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate)
    const data = noiseBuffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

    // The hum: a low chord, gently breathing, with a little air on top.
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
    const air = audio.createBufferSource()
    air.buffer = noiseBuffer
    air.loop = true
    const airFilter = audio.createBiquadFilter()
    airFilter.type = 'bandpass'
    airFilter.frequency.value = 900
    airFilter.Q.value = 0.7
    const airGain = audio.createGain()
    airGain.gain.value = 0.01
    air.connect(airFilter).connect(airGain).connect(master)
    air.start()
    hum.push(air)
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
    osc.connect(g).connect(sfx)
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
    src.connect(f).connect(g).connect(sfx)
    src.start(t)
    src.stop(t + duration + 0.05)
  }

  // ---- the sounds

  const sounds: Record<SoundName, (audio: AudioContext, t: number) => void> = {
    select(audio, t) {
      tone(audio, 'sine', 880, t, 0.12, 0.005, 0.09)
      tone(audio, 'sine', 1320, t + 0.07, 0.1, 0.005, 0.14)
    },
    close(audio, t) {
      tone(audio, 'sine', 1320, t, 0.1, 0.005, 0.08)
      tone(audio, 'sine', 880, t + 0.06, 0.1, 0.005, 0.14)
    },
    doors(audio, t) {
      // A slow creak: a buzzy tone wobbling through a narrow filter.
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
      osc.connect(f).connect(g).connect(sfx)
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
      body.connect(bodyFilter).connect(bodyGain).connect(sfx)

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
      roar.connect(roarFilter).connect(roarGain).connect(sfx)

      const whine = audio.createOscillator()
      whine.type = 'triangle'
      whine.frequency.setValueAtTime(180, start)
      whine.frequency.exponentialRampToValueAtTime(640, end - 0.8)
      const whineGain = audio.createGain()
      whineGain.gain.setValueAtTime(0.0001, start)
      whineGain.gain.exponentialRampToValueAtTime(0.05, start + 2)
      whineGain.gain.exponentialRampToValueAtTime(0.0001, end)
      whine.connect(whineGain).connect(sfx)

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
      // An ascending chiptune flourish.
      ;[1047, 1319, 1568, 2093].forEach((f, i) =>
        tone(audio, 'square', f, t + i * 0.06, 0.07, 0.003, 0.09),
      )
    },
    balloons(audio, t) {
      noise(audio, t, 0.03, 'highpass', 2500, 0.5)
      noise(audio, t + 0.03, 0.5, 'lowpass', 5000, 0.45, 300)
    },
    cheeseCave(audio, t) {
      // A small, satisfied "mm-hm".
      tone(audio, 'sine', 330, t, 0.1, 0.02, 0.18, 300)
      tone(audio, 'sine', 392, t + 0.2, 0.1, 0.02, 0.25, 440)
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
      // The swish of a long coat.
      noise(audio, t, 0.35, 'bandpass', 1800, 0.25, 700)
      noise(audio, t + 0.25, 0.3, 'bandpass', 1200, 0.15, 500)
    },
    piano(audio, t) {
      // A rolled chord, with a few harmonics for a piano-ish tone.
      ;[261.6, 329.6, 392, 523.3, 659.3].forEach((f, i) => {
        const at = t + i * 0.11
        tone(audio, 'sine', f, at, 0.12, 0.008, 1.8)
        tone(audio, 'sine', f * 2, at, 0.04, 0.008, 1.0)
        tone(audio, 'sine', f * 3, at, 0.015, 0.008, 0.6)
      })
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
      sounds[name](ctx, ctx.currentTime + 0.01)
    },
    dispose() {
      document.removeEventListener('visibilitychange', onVisibility)
      for (const node of hum) node.stop()
      void ctx?.close()
      ctx = null
    },
  }
}
