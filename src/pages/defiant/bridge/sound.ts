// The bridge's sounds, synthesized with the Web Audio API like the TARDIS's:
// a deep engine rumble underneath, and short console chirps and effects.
// Browsers only allow sound after a click, so start() must be called from one.

export type BridgeSound =
  | 'select'
  | 'close'
  | 'diagnose'
  | 'switch'
  | 'overload'
  | 'powerUp'
  | 'scan'
  | 'dial'
  | 'key'
  | 'denied'
  | 'shieldsDown'
  | 'energize'
  | 'arrive'

export type BridgeAudio = {
  start: () => void
  setMuted: (muted: boolean) => void
  play: (name: BridgeSound) => void
  dispose: () => void
}

const silent: BridgeAudio = {
  start() {},
  setMuted() {},
  play() {},
  dispose() {},
}

export function createBridgeAudio(initiallyMuted: boolean): BridgeAudio {
  if (typeof window === 'undefined' || !('AudioContext' in window)) {
    return silent
  }
  let muted = initiallyMuted
  let ctx: AudioContext | null = null
  let master: GainNode
  let sfx: GainNode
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

    // The engines: a low, steady rumble, lower than the TARDIS's hum.
    const humGain = audio.createGain()
    humGain.gain.value = 0.06
    const lowpass = audio.createBiquadFilter()
    lowpass.type = 'lowpass'
    lowpass.frequency.value = 300
    humGain.connect(lowpass).connect(master)
    for (const [freq, level] of [
      [41, 1],
      [61.5, 0.45],
      [82, 0.2],
    ]) {
      const osc = audio.createOscillator()
      osc.type = 'sine'
      osc.frequency.value = freq
      const g = audio.createGain()
      g.gain.value = level
      osc.connect(g).connect(humGain)
      osc.start()
      hum.push(osc)
    }
  }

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
    src.loop = true
    const f = audio.createBiquadFilter()
    f.type = filter
    f.frequency.setValueAtTime(freq, t)
    if (endFreq) f.frequency.exponentialRampToValueAtTime(endFreq, t + duration)
    const g = audio.createGain()
    envelope(g.gain, t, peak, Math.min(0.05, duration / 4), duration)
    src.connect(f).connect(g).connect(sfx)
    src.start(t)
    src.stop(t + duration + 0.1)
  }

  /** The console's two-note chirp. */
  const chirp = (audio: AudioContext, t: number, a: number, b: number) => {
    tone(audio, 'sine', a, t, 0.09, 0.005, 0.07)
    tone(audio, 'sine', b, t + 0.07, 0.09, 0.005, 0.1)
  }

  const sounds: Record<BridgeSound, (audio: AudioContext, t: number) => void> =
    {
      select(audio, t) {
        chirp(audio, t, 1480, 1975)
      },
      close(audio, t) {
        chirp(audio, t, 1975, 1318)
      },
      diagnose(audio, t) {
        // A run of quick computer warbles.
        for (let i = 0; i < 8; i++) {
          tone(
            audio,
            'sine',
            900 + ((i * 370) % 900),
            t + i * 0.08,
            0.06,
            0.004,
            0.06,
          )
        }
        chirp(audio, t + 0.75, 1318, 1760)
      },
      switch(audio, t) {
        noise(audio, t, 0.03, 'bandpass', 1800, 0.35)
        tone(audio, 'square', 140, t, 0.06, 0.002, 0.05, 90)
      },
      overload(audio, t) {
        // A crackling zap and everything spinning down.
        noise(audio, t, 0.5, 'highpass', 3000, 0.4, 900)
        for (let i = 0; i < 6; i++) {
          noise(
            audio,
            t + 0.05 + Math.random() * 0.4,
            0.03,
            'bandpass',
            2400,
            0.3,
          )
        }
        tone(audio, 'sawtooth', 220, t + 0.05, 0.08, 0.01, 0.9, 40)
      },
      powerUp(audio, t) {
        // Power surging back: a rising whine, then a bright chord.
        tone(audio, 'sawtooth', 60, t, 0.05, 0.1, 1.4, 480)
        tone(audio, 'sine', 120, t, 0.08, 0.1, 1.4, 960)
        for (const [i, f] of [523.3, 659.3, 784, 1046.5].entries()) {
          tone(audio, 'sine', f, t + 1.2 + i * 0.06, 0.06, 0.02, 1.0)
        }
      },
      scan(audio, t) {
        // A sensor sweep: rising pings.
        for (let i = 0; i < 4; i++) {
          tone(
            audio,
            'sine',
            700 + i * 260,
            t + i * 0.22,
            0.08,
            0.005,
            0.25,
            1400 + i * 260,
          )
        }
        chirp(audio, t + 1.0, 1760, 2349)
      },
      dial(audio, t) {
        tone(audio, 'sine', 1660, t, 0.07, 0.003, 0.05)
      },
      key(audio, t) {
        tone(audio, 'sine', 1200 + Math.random() * 600, t, 0.07, 0.003, 0.07)
      },
      denied(audio, t) {
        tone(audio, 'square', 330, t, 0.06, 0.005, 0.18)
        tone(audio, 'square', 220, t + 0.2, 0.06, 0.005, 0.3)
      },
      shieldsDown(audio, t) {
        // The shields winding down: a falling hum and a soft whoosh.
        tone(audio, 'triangle', 520, t, 0.08, 0.02, 1.1, 90)
        noise(audio, t, 1.0, 'bandpass', 1400, 0.12, 300)
        chirp(audio, t + 1.0, 1318, 988)
      },
      energize(audio, t) {
        // The transporter: a shimmering chord of high tones that trembles,
        // over a rising rush of noise.
        const audioT = t
        for (const f of [1046.5, 1318.5, 1568, 2093, 2637]) {
          const osc = audio.createOscillator()
          osc.type = 'sine'
          osc.frequency.value = f
          const trem = audio.createOscillator()
          trem.frequency.value = 9 + Math.random() * 5
          const depth = audio.createGain()
          depth.gain.value = 0.02
          const g = audio.createGain()
          envelope(g.gain, audioT, 0.035, 0.5, 2.4)
          trem.connect(depth).connect(g.gain)
          osc.connect(g).connect(sfx)
          osc.start(audioT)
          trem.start(audioT)
          osc.stop(audioT + 3)
          trem.stop(audioT + 3)
        }
        noise(audio, t, 2.6, 'bandpass', 2500, 0.14, 6000)
      },
      arrive(audio, t) {
        // The TARDIS landing: a soft wheeze rising and falling, then a thump.
        for (let i = 0; i < 3; i++) {
          noise(audio, t + i * 0.55, 0.5, 'bandpass', 500, 0.12, 1300)
        }
        tone(audio, 'sine', 70, t + 1.7, 0.3, 0.01, 0.6, 40)
      },
    }

  const onVisibility = () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend()
    else if (!muted) ctx.resume().catch(() => {})
  }
  document.addEventListener('visibilitychange', onVisibility)

  return {
    start() {
      if (!ctx) {
        ctx = new AudioContext()
        setup(ctx)
      }
      if (!muted) ctx.resume().catch(() => {})
    },
    setMuted(next) {
      muted = next
      if (!ctx) return
      master.gain.setTargetAtTime(muted ? 0 : 0.8, ctx.currentTime, 0.05)
      if (!muted) ctx.resume().catch(() => {})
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
