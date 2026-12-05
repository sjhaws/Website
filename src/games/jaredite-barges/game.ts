// Jaredite Barges: a Phaser 3 game of steering a barge across the sea to the
// promised land (Ether 6). See docs/games/jaredite-barges.md.
//
// start(container) creates the game inside `container` and returns stop(),
// which destroys it. As with I, Nephi, Phaser removes its own canvas and
// input listeners; withoutLeftovers() removes the few it doesn't.

import * as Phaser from 'phaser'
import { withoutLeftovers } from '../../lib/phaserLeftovers.ts'
import { GAME_HEIGHT, GAME_WIDTH } from './levels.ts'
import { PlayScene } from './play.ts'
import { BootScene, StoryScene, TitleScene } from './screens.ts'
import { siteStyle } from './ui.ts'

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  backgroundColor: '#000000',
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_HORIZONTALLY,
    width: GAME_WIDTH,
    height: GAME_HEIGHT,
  },
  physics: {
    default: 'arcade',
    // Step with each frame rather than 60 times a second, so the barge and
    // the scrolling view move together on fast screens too.
    arcade: { fixedStep: false, debug: false },
  },
  scene: [BootScene, TitleScene, StoryScene, PlayScene],
}

export function start(container: HTMLElement): () => void {
  let game: Phaser.Game | null = null
  let cleanUp = () => {}
  let stopped = false

  // Phaser only checks its box's size now and then, and can miss a change
  // (see I, Nephi), so resize the game whenever the box changes size.
  const resize = new ResizeObserver(() => {
    if (game?.isBooted) {
      game.scale.getParentBounds()
      game.scale.refresh()
    }
  })
  resize.observe(container)

  // All the game's words are in the site's pixel font, so have it ready
  // before anything is written.
  document.fonts
    .load(`32px ${siteStyle().font}`)
    .catch(() => [])
    .then(() => {
      if (stopped) return
      ;[game, cleanUp] = withoutLeftovers(
        () => new Phaser.Game({ ...config, parent: container }),
      )
    })

  return function stop() {
    stopped = true
    resize.disconnect()
    game?.destroy(true)
    cleanUp()
  }
}
