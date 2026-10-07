// Jaredite Barges: loading, the title screen, and the opening and closing
// story screens. The levels themselves are in play.ts.

import * as Phaser from 'phaser'
import { addArt, loadArt, type ArtKey } from './art.ts'
import { GAME_HEIGHT, GAME_WIDTH } from './levels.ts'
import { savedMute, setMuted, Soundtrack, soundtrackOf } from './sound.ts'
import {
  drawPanel,
  retroButton,
  retroText,
  siteStyle,
  touchScreen,
} from './ui.ts'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('BootScene')
  }

  preload() {
    retroText(
      this,
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      'Loading...',
      36,
    ).setOrigin(0.5)
    loadArt(this.load)
  }

  create() {
    this.makeTextures()
    new Soundtrack(this.game)
    setMuted(this.game, savedMute(), false)
    this.scene.start('TitleScene')
  }

  // Little shapes for effects: foam, the arrows in rapids, and sparkles.
  private makeTextures() {
    const pen = this.make.graphics({}, false)
    pen.fillStyle(0xffffff, 1)
    pen.fillEllipse(16, 7, 32, 14)
    pen.generateTexture('foam', 32, 14)

    pen.clear()
    pen.lineStyle(8, 0xf2fbff, 1)
    pen.beginPath()
    pen.moveTo(8, 6)
    pen.lineTo(30, 24)
    pen.lineTo(8, 42)
    pen.strokePath()
    pen.generateTexture('chevron', 38, 48)

    pen.clear()
    pen.fillStyle(0xfff6b0, 1)
    pen.fillPoints(
      [
        { x: 12, y: 0 },
        { x: 15, y: 9 },
        { x: 24, y: 12 },
        { x: 15, y: 15 },
        { x: 12, y: 24 },
        { x: 9, y: 15 },
        { x: 0, y: 12 },
        { x: 9, y: 9 },
      ],
      true,
    )
    pen.generateTexture('spark', 24, 24)
    pen.destroy()
  }
}

/** Starts with Enter or Space, as well as the button. */
function pressWithKeys(scene: Phaser.Scene, press: () => void) {
  scene.input.keyboard?.once('keydown-ENTER', press)
  scene.input.keyboard?.once('keydown-SPACE', press)
}

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('TitleScene')
  }

  create() {
    const site = siteStyle()
    soundtrackOf(this).stop()
    addArt(this, 0, 0, 'title-bg').setOrigin(0)

    retroText(this, GAME_WIDTH / 2, 230, 'Jaredite Barges', 96)
      .setOrigin(0.5)
      .setShadow(8, 8, site.green, 0, false, true)
    retroText(this, GAME_WIDTH / 2, 345, 'A voyage to the promised land', 30, {
      color: site.white,
    }).setOrigin(0.5)
    retroText(this, GAME_WIDTH / 2, 410, 'by Alice', 26).setOrigin(0.5)

    let started = false
    const start = () => {
      if (started) return
      started = true
      this.scene.start('StoryScene', { kind: 'opening' })
    }
    retroButton(this, GAME_WIDTH / 2, 530, 'Start', start, { size: 44 })
    if (!touchScreen()) {
      retroText(this, GAME_WIDTH / 2, 645, 'or press Enter', 22, {
        color: site.muted,
        shadow: false,
      }).setOrigin(0.5)
    }
    pressWithKeys(this, start)
  }
}

interface Story {
  background: ArtKey
  heading: string
  story: string
  button: string
  /** Where the panel goes: the middle, or the top, leaving the art below. */
  place: 'middle' | 'top'
  next: { scene: string; data?: object }
}

const STORIES: Record<'opening' | 'closing', Story> = {
  opening: {
    background: 'opening-bg',
    heading: 'Into the Deep',
    story:
      'The Lord touched sixteen small stones, and they shone in the darkness. The brother of Jared put two in each of the eight barges.\n\n' +
      'The people went aboard with their families, their flocks and their food, and set forth into the sea, commending themselves unto the Lord their God. (Ether 6:2-4)',
    button: 'Set Sail',
    place: 'middle',
    next: { scene: 'PlayScene', data: { level: 0 } },
  },
  closing: {
    background: 'closing-bg',
    heading: 'The Promised Land',
    story:
      'After 344 days upon the water, the barges landed upon the shore of the promised land.\n\n' +
      'They bowed themselves down upon the face of the land, and did shed tears of joy before the Lord, because of the multitude of his tender mercies over them. (Ether 6:11-12)',
    button: 'Play Again',
    place: 'top',
    next: { scene: 'TitleScene' },
  },
}

const PANEL_WIDTH = 1700
const PANEL_PADDING = 56
const PANEL_MARGIN = 40
const GAP = 34
const STORY_FONT = 34
const STORY_MIN_FONT = 18

// Story text is fitted to the panel as in I, Nephi's story cards: shrink the
// font down to a floor, then tighten the line spacing, then close up the
// blank lines between paragraphs, and stack everything from its measured
// height so nothing ever overlaps.
export class StoryScene extends Phaser.Scene {
  constructor() {
    super('StoryScene')
  }

  create(data: { kind?: 'opening' | 'closing' }) {
    const site = siteStyle()
    const story = STORIES[data.kind ?? 'opening']
    addArt(this, 0, 0, story.background).setOrigin(0)

    const wrap = PANEL_WIDTH - PANEL_PADDING * 2
    const heading = retroText(this, GAME_WIDTH / 2, 0, story.heading, 48, {
      wrap,
    }).setOrigin(0.5, 0)
    const body = retroText(this, GAME_WIDTH / 2, 0, story.story, STORY_FONT, {
      color: site.white,
      wrap,
    }).setOrigin(0.5, 0)
    let pressed = false
    const press = () => {
      if (pressed) return
      pressed = true
      this.scene.start(story.next.scene, story.next.data)
    }
    const button = retroButton(this, GAME_WIDTH / 2, 0, story.button, press)
    const howToPlay =
      data.kind === 'closing'
        ? null
        : retroText(
            this,
            GAME_WIDTH / 2,
            0,
            (touchScreen()
              ? 'Slide a finger anywhere to steer.'
              : 'Steer with the arrow keys or WASD.') +
              ' Dodge rocks and rapids. Gather glowing stones to mend the barge.',
            26,
            { color: site.muted, wrap, shadow: false },
          ).setOrigin(0.5, 0)

    const parts = [heading, body, button, howToPlay].filter(
      (part) => part !== null,
    )
    const maxHeight =
      (story.place === 'top' ? GAME_HEIGHT * 0.66 : GAME_HEIGHT) -
      PANEL_MARGIN * 2 -
      PANEL_PADDING * 2
    let gap = GAP
    const total = () =>
      parts.reduce((sum, part) => sum + part.height, 0) +
      gap * (parts.length - 1)

    let size = STORY_FONT
    while (total() > maxHeight && size > STORY_MIN_FONT) {
      size -= 1
      body.setFontSize(size).setLineSpacing(Math.round(size * 0.6))
    }
    if (total() > maxHeight) body.setLineSpacing(Math.round(size * 0.3))
    if (total() > maxHeight) {
      body.setText(story.story.replace(/\n{2,}/g, '\n'))
      gap = GAP / 2
    }

    const panelHeight = total() + PANEL_PADDING * 2
    const top =
      story.place === 'top'
        ? PANEL_MARGIN
        : Math.max(PANEL_MARGIN, (GAME_HEIGHT - panelHeight) / 2)
    drawPanel(
      this.add.graphics(),
      (GAME_WIDTH - PANEL_WIDTH) / 2,
      top,
      PANEL_WIDTH,
      panelHeight,
    )
    // Above the panel.
    for (const part of parts) part.setDepth(1)

    let y = top + PANEL_PADDING
    for (const part of parts) {
      // The button is centered on its position; text hangs from its top.
      part.setY(part === button ? y + button.height / 2 : y)
      y += part.height + gap
    }

    pressWithKeys(this, press)
  }
}
