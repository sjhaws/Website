// The site's look inside the game. Colors and the font come from the same CSS
// custom properties every page uses (src/styles/tokens.css), so the game
// keeps matching the site if they change. Buttons are drawn like the site's
// RetroButton: blue, with a yellow border and a green glow, turning red with
// white text under the pointer.

import * as Phaser from 'phaser'

export interface SiteStyle {
  bg: string
  text: string
  green: string
  blue: string
  red: string
  white: string
  glow: string
  muted: string
  font: string
}

export function siteStyle(): SiteStyle {
  const css = getComputedStyle(document.documentElement)
  const read = (name: string, fallback: string) =>
    css.getPropertyValue(name).trim() || fallback
  return {
    bg: read('--color-bg', '#000'),
    text: read('--color-text', '#fbd000'),
    green: read('--color-green', '#43b047'),
    blue: read('--color-blue', '#049cd8'),
    red: read('--color-red', '#e52521'),
    white: read('--color-white', '#fff'),
    glow: read('--color-glow', '#fff600'),
    muted: read('--color-muted', '#9aa4b2'),
    font: read('--font-retro', "'Press Start 2P', system-ui, sans-serif"),
  }
}

/** A CSS color as a number, for Phaser's shapes. */
export function colorValue(css: string): number {
  return Phaser.Display.Color.HexStringToColor(css).color
}

interface TextOptions {
  color?: string
  /** Wrap lines to this width. */
  wrap?: number
  align?: 'left' | 'center' | 'right'
  /** The site's green drop shadow. */
  shadow?: boolean
}

/** Text in the site's pixel font, yellow with a green shadow by default. */
export function retroText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  content: string,
  size: number,
  { color, wrap, align = 'center', shadow = true }: TextOptions = {},
): Phaser.GameObjects.Text {
  const site = siteStyle()
  const offset = shadow ? Math.max(2, Math.round(size / 10)) : 0
  const text = scene.add.text(x, y, content, {
    fontFamily: site.font,
    fontSize: `${size}px`,
    color: color ?? site.text,
    align,
    // The site's line-height is 1.6.
    lineSpacing: Math.round(size * 0.6),
    padding: { right: offset, bottom: offset },
    wordWrap: wrap ? { width: wrap, useAdvancedWrap: true } : undefined,
  })
  if (shadow) text.setShadow(offset, offset, site.green, 0, false, true)
  return text
}

/**
 * A button like the site's RetroButton, centered on x, y. `onPress` runs on
 * a click or tap; scenes also press it with Enter or Space.
 */
export function retroButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onPress: () => void,
  { size = 36, minWidth = 420 } = {},
): Phaser.GameObjects.Container {
  const site = siteStyle()
  const text = retroText(scene, 0, 0, label, size).setOrigin(0.5)
  const width = Math.max(minWidth, text.width + size * 2)
  const height = text.height + size * 1.4
  const radius = 32
  const box = scene.add.graphics()

  const draw = (hover: boolean) => {
    box.clear()
    // A soft glow: green, or yellow under the pointer.
    const glow = colorValue(hover ? site.glow : site.green)
    for (let ring = 4; ring >= 1; ring--) {
      box.fillStyle(glow, 0.12)
      box.fillRoundedRect(
        -width / 2 - ring * 6,
        -height / 2 - ring * 6 + 4,
        width + ring * 12,
        height + ring * 12,
        radius + ring * 6,
      )
    }
    box.fillStyle(colorValue(hover ? site.red : site.blue), 1)
    box.fillRoundedRect(-width / 2, -height / 2, width, height, radius)
    box.lineStyle(4, colorValue(hover ? site.bg : site.text), 1)
    box.strokeRoundedRect(-width / 2, -height / 2, width, height, radius)
    text.setColor(hover ? site.white : site.text)
  }
  draw(false)

  const button = scene.add.container(x, y, [box, text])
  button.setSize(width, height)
  button.setInteractive({ useHandCursor: true })
  button.on('pointerover', () => draw(true))
  button.on('pointerout', () => draw(false))
  button.on('pointerdown', onPress)
  return button
}

/**
 * The box behind text on the story screens and banners: black, with a
 * yellow border and the site's green drop shadow, like the health bar.
 */
export function drawPanel(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha = 1,
) {
  const site = siteStyle()
  graphics.clear()
  graphics.fillStyle(colorValue(site.green), alpha)
  graphics.fillRoundedRect(x + 10, y + 10, width, height, 28)
  graphics.fillStyle(colorValue(site.bg), alpha)
  graphics.fillRoundedRect(x, y, width, height, 28)
  graphics.lineStyle(5, colorValue(site.text), 1)
  graphics.strokeRoundedRect(x, y, width, height, 28)
}

/** Whether this device is mainly touch, to say how to play. */
export function touchScreen(): boolean {
  return window.matchMedia('(pointer: coarse)').matches
}
