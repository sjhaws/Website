import type { Camera, Scene, WebGLRenderer } from 'three'
import type { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'

// Keeps the 3D rooms smooth on slower graphics chips. When frames run slow
// for a couple of seconds it first drops the edge smoothing, then draws fewer
// pixels (the browser scales the picture up to fill the screen). After a long
// smooth spell it tries one step better; each try waits twice as long as the
// last, so a machine at its limit doesn't keep stepping up and down.

/** Below about 48 frames a second counts as slow. */
const SLOW_MS = 1000 / 48
/** Comfortably at 57 or more frames a second counts as fast. */
const FAST_MS = 1000 / 57
/** A frame this long is a hiccup; on its own it isn't a trend. */
const HITCH_MS = 250
/** A gap this long means the tab was hidden, not that drawing is slow. */
const AWAY_MS = 5000
const LOWEST_RATIO = 0.6

type Level = { ratio: number; samples: number }

export type Quality = {
  /** Call once per frame with how long the frame took, in milliseconds. */
  sample(frameMs: number): void
}

export function adaptiveQuality(
  renderer: WebGLRenderer,
  composer: EffectComposer,
  best: Level,
): Quality {
  const levels: Level[] = [best]
  if (best.samples > 0) levels.push({ ratio: best.ratio, samples: 0 })
  for (let r = best.ratio * 0.85; r >= LOWEST_RATIO; r *= 0.85) {
    levels.push({ ratio: r, samples: 0 })
  }

  let level = 0
  // Smooth seconds needed before trying one step better.
  let retryAfter = 15
  const apply = () => {
    const { ratio, samples } = levels[level]
    for (const target of [composer.renderTarget1, composer.renderTarget2]) {
      if (target.samples !== samples) {
        target.samples = samples
        // Rebuilt with the new sample count the next time it's drawn to.
        target.dispose()
      }
    }
    if (renderer.getPixelRatio() !== ratio) {
      renderer.setPixelRatio(ratio)
      composer.setPixelRatio(ratio)
    }
  }

  let frames = 0
  let total = 0
  let hitches = 0
  let windows = 0
  let slow = 0
  let fast = 0
  return {
    sample(frameMs) {
      if (frameMs > AWAY_MS) return
      if (frameMs > HITCH_MS) hitches++
      frames++
      total += frameMs
      if (total < 1000) return
      const average = total / frames
      // Skip the first second (start-up work) and any second spoiled by a
      // lone hiccup among otherwise normal frames.
      const lone = hitches > 0 && hitches < frames / 2
      if (!lone && windows++ > 0) {
        if (average > SLOW_MS) {
          fast = 0
          if (++slow >= 2 && level < levels.length - 1) {
            level++
            slow = 0
            apply()
          }
        } else if (average < FAST_MS) {
          slow = 0
          if (++fast >= retryAfter && level > 0) {
            level--
            fast = 0
            retryAfter *= 2
            apply()
          }
        } else {
          slow = fast = 0
        }
      }
      frames = total = hitches = 0
    },
  }
}

/**
 * Prepare every material's shader now, including things out of view, so the
 * first glimpse of each corner doesn't stall the turning room. Compiled for
 * the composer's buffer, which is where the scene is drawn.
 */
export function precompile(
  renderer: WebGLRenderer,
  composer: EffectComposer,
  scene: Scene,
  camera: Camera,
) {
  renderer.setRenderTarget(composer.renderTarget1)
  renderer.compile(scene, camera)
  renderer.setRenderTarget(null)
}
