// Every picture in Jaredite Barges: one file each in ./assets, and the size
// each is drawn at in the game's 1920×1080 world.
//
// To change a picture, replace its file, or point its entry here at a new
// one. A PNG or WebP works just like an SVG, at any resolution, since each
// is scaled to the size given here. (`?no-inline` keeps every file separate:
// Phaser can't load pictures built into the code.)

import * as Phaser from 'phaser'
import barge from './assets/barge.svg?no-inline'
import calmWater from './assets/calm-water.svg?no-inline'
import closingBg from './assets/closing-bg.svg?no-inline'
import glowingStone from './assets/glowing-stone.svg?no-inline'
import healthBar from './assets/health-bar.svg?no-inline'
import ocean from './assets/ocean.svg?no-inline'
import openingBg from './assets/opening-bg.svg?no-inline'
import rapids from './assets/rapids.svg?no-inline'
import rock1 from './assets/rock-1.svg?no-inline'
import rock2 from './assets/rock-2.svg?no-inline'
import rock3 from './assets/rock-3.svg?no-inline'
import shoreline from './assets/shoreline.svg?no-inline'
import stingray from './assets/stingray.svg?no-inline'
import titleBg from './assets/title-bg.svg?no-inline'
import turtle from './assets/turtle.svg?no-inline'
import whale from './assets/whale.svg?no-inline'
import wind from './assets/wind.svg?no-inline'

export const ART = {
  barge: { url: barge, size: [240, 96] },
  /** Tiled across the whole sea. */
  ocean: { url: ocean, size: [512, 512] },
  'rock-1': { url: rock1, size: [150, 140] },
  'rock-2': { url: rock2, size: [124, 124] },
  'rock-3': { url: rock3, size: [190, 150] },
  /** Stretched to each patch of rapids. */
  rapids: { url: rapids, size: [480, 240] },
  /** One streak of a gust. */
  wind: { url: wind, size: [360, 64] },
  turtle: { url: turtle, size: [120, 110] },
  stingray: { url: stingray, size: [170, 150] },
  whale: { url: whale, size: [440, 180] },
  'glowing-stone': { url: glowingStone, size: [80, 80] },
  /** The finish of levels 1 and 2, full height. */
  'calm-water': { url: calmWater, size: [900, 1080] },
  /** The finish of level 3, full height. */
  shoreline: { url: shoreline, size: [900, 1080] },
  /** The frame; the game draws the bar inside it (see HEALTH_TROUGH). */
  'health-bar': { url: healthBar, size: [460, 64] },
  'title-bg': { url: titleBg, size: [1920, 1080] },
  'opening-bg': { url: openingBg, size: [1920, 1080] },
  'closing-bg': { url: closingBg, size: [1920, 1080] },
} as const satisfies Record<
  string,
  { url: string; size: readonly [number, number] }
>

export type ArtKey = keyof typeof ART

/** Where the bar goes inside the health bar's frame, at its size above. */
export const HEALTH_TROUGH = { x: 86, y: 20, width: 356, height: 24 }

export const ROCK_ART: readonly ArtKey[] = ['rock-1', 'rock-2', 'rock-3']

/** Queues every picture to load, each drawn at its size if it's an SVG. */
export function loadArt(load: Phaser.Loader.LoaderPlugin) {
  for (const [key, { url, size }] of Object.entries(ART)) {
    const isSvg = new URL(url, location.href).pathname.endsWith('.svg')
    if (isSvg) {
      load.svg(key, url, { width: size[0], height: size[1] })
    } else {
      load.image(key, url)
    }
  }
}

/** An image of `key` at its size from ART. */
export function addArt(
  scene: Phaser.Scene,
  x: number,
  y: number,
  key: ArtKey,
): Phaser.GameObjects.Image {
  const [width, height] = ART[key].size
  return scene.add.image(x, y, key).setDisplaySize(width, height)
}

/** How much to scale `key`'s texture so it tiles at its size from ART. */
export function tileScale(scene: Phaser.Scene, key: ArtKey): number {
  return ART[key].size[0] / scene.textures.get(key).getSourceImage().width
}
