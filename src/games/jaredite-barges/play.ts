// Jaredite Barges: one level. The view scrolls right over the sea while the
// player steers the barge anywhere on screen, dodging rocks, rapids, wind and
// sea creatures and gathering glowing stones, until it reaches the finish:
// calm water, or on level 3 the shore of the promised land.
//
// The barge moves by Arcade Physics: each frame its velocity is set from the
// helm (keys or the touch joystick), plus the scroll, any wind or current,
// and the shove from a hit. What it touches is worked out in hits.ts, since
// the barge is long and turns as it steers, which Arcade's boxes can't do.
//
// Everything that reads where the barge is runs in `tick`, just after
// physics has moved it each frame, so the barge, the view and the hazards
// all agree on where things are when the frame is drawn.

import * as Phaser from 'phaser'
import { addArt, ART, HEALTH_TROUGH, ROCK_ART, tileScale } from './art.ts'
import styles from './game.module.css'
import { bargeCapsule, insideEllipse, touchesCircle } from './hits.ts'
import {
  GAME_HEIGHT,
  GAME_WIDTH,
  LEVELS,
  layoutLevel,
  STONES_PER_LEVEL,
  type Creature,
  type Gust,
  type Layout,
  type Placed,
  type Rapids,
  type Rock,
} from './levels.ts'
import {
  heal,
  healthLevel,
  hurt,
  HURT_MS,
  MAX_HEALTH,
  STONE_HEAL,
  DAMAGE,
  type Hazard,
} from './rules.ts'
import { isMuted, setMuted, soundtrackOf } from './sound.ts'
import { Joystick } from './steering.ts'
import { colorValue, drawPanel, retroText, siteStyle } from './ui.ts'

/** How fast the barge steers, on top of the scroll, in px a second. */
const STEER_SPEED = 520
/** How quickly the barge answers the helm. */
const STEER_EASE_MS = 110
/** Where the barge starts. */
const START = { x: 360, y: GAME_HEIGHT / 2 }
/** How close to each edge of the view the barge can go. */
const EDGE = { left: 140, right: 140, top: 56, bottom: 56 }
/** How far the barge turns as it steers up or down. */
const MAX_TILT = 0.4
const TILT_EASE_MS = 140
/** A hit shoves the barge away, the shove fading over KNOCKBACK_MS. */
const KNOCKBACK = 420
const KNOCKBACK_MS = 350
const HURT_BLINK_MS = 90
/** Rapids carry the barge along this fast. */
const CURRENT_SPEED = 300
/** A gust pushes this hard, after a warning, easing in and out. */
const WIND_SPEED = 260
const WIND_WARNING_MS = 700
const WIND_EASE_MS = 400
const WIND_STREAKS = 22
const WIND_STREAK_SPEED = 1500
/** How near counts as reaching a glowing stone. */
const STONE_RADIUS = 34
/** How far into the finish art the barge must sail. */
const FINISH_LINE = { calm: 300, shore: 230 }
const BANNER_MS = 3800
const LEVEL_DONE_MS = 2600
const SWAMPED_MS = 1900

/** How each creature moves (see moveCreature) and how near is a hit. */
const TURTLE = { circle: 130, lapMs: 10000, radius: 40 }
const STINGRAY = { across: 300, down: 220, lapMs: 9000, radius: 52 }
const WHALE = {
  across: 180,
  lapMs: 16000,
  /** Deep (harmless), then bubbling up as a warning, then surfaced. */
  deepMs: 3500,
  risingMs: 1300,
  upMs: 2800,
  /** Circles along its body, from tail to head, when facing right. */
  body: [
    { along: -120, radius: 40 },
    { along: -10, radius: 60 },
    { along: 110, radius: 52 },
  ],
}

const WAKE_SIZE = 16
const WAKE_EVERY_MS = 70

const DEPTH = {
  finish: 1,
  rapids: 2,
  deep: 3,
  wake: 3,
  stone: 4,
  rock: 5,
  creature: 6,
  surfaced: 7,
  barge: 10,
  float: 12,
  wind: 20,
  hud: 100,
  banner: 150,
  overlay: 180,
}

type Image = Phaser.GameObjects.Image

interface StoneState {
  spot: Placed
  image: Image
  taken: boolean
}

interface Flow {
  image: Image
  /** Along the current, -1 to 1, and across it. */
  along: number
  across: number
  speed: number
}

interface RapidsState {
  patch: Rapids
  /** Half its extent along the current, and across it. */
  half: number
  crossHalf: number
  flows: Flow[]
}

interface CreatureState {
  spec: Creature
  image: Image
  /** Where it is in its movement, in seconds, so they're never in step. */
  phase: number
  /** For the whale: whether it's up and can hurt. */
  surfaced: boolean
  bubbles?: Phaser.GameObjects.Graphics
}

interface Streak {
  image: Image
  speed: number
}

export class PlayScene extends Phaser.Scene {
  private levelIndex = 0
  private layout!: Layout
  private barge!: Phaser.Physics.Arcade.Image
  private health = MAX_HEALTH
  /** The bar eases toward the health. */
  private shownHealth = MAX_HEALTH
  private hurtUntil = 0
  private steer = new Phaser.Math.Vector2()
  private knock = new Phaser.Math.Vector2()
  private tilt = 0
  private scroll = 0
  private elapsed = 0
  private ending = false
  private stonesTaken = 0
  private rocks: Rock[] = []
  private stones: StoneState[] = []
  private rapids: RapidsState[] = []
  private creatures: CreatureState[] = []
  private gustIndex = 0
  private gust: { gust: Gust; startedAt: number } | null = null
  private streaks: Streak[] = []
  private wake: Image[] = []
  private wakeNext = 0
  private wakeTimer = 0
  private ocean!: Phaser.GameObjects.TileSprite
  private swell!: Phaser.GameObjects.TileSprite
  private oceanScale = 1
  private keys!: Record<
    'up' | 'down' | 'left' | 'right' | 'w' | 'a' | 's' | 'd',
    Phaser.Input.Keyboard.Key
  >
  private joystick = new Joystick()
  private healthFill!: Phaser.GameObjects.Graphics
  private progress!: Phaser.GameObjects.Graphics
  private stoneCount!: Phaser.GameObjects.Text
  private soundIcon!: Phaser.GameObjects.Graphics
  private levelBanner: Phaser.GameObjects.Container | null = null

  constructor() {
    super('PlayScene')
  }

  // The scene is reused for every level and every retry, so start afresh.
  init(data: { level?: number }) {
    this.levelIndex = data.level ?? 0
    this.layout = layoutLevel(LEVELS[this.levelIndex])
    this.health = MAX_HEALTH
    this.shownHealth = MAX_HEALTH
    this.hurtUntil = 0
    this.steer.set(0, 0)
    this.knock.set(0, 0)
    this.tilt = 0
    this.scroll = 0
    this.elapsed = 0
    this.ending = false
    this.stonesTaken = 0
    this.rocks = []
    this.stones = []
    this.rapids = []
    this.creatures = []
    this.gustIndex = 0
    this.gust = null
    this.streaks = []
    this.wake = []
    this.wakeNext = 0
    this.wakeTimer = 0
    this.joystick = new Joystick()
    this.levelBanner = null
  }

  create() {
    this.createSea()
    this.createHazards()
    this.createBarge()
    this.createHud()
    this.setupInputs()
    this.setupTouch()
    this.showLevelBanner()
    soundtrackOf(this).play()

    this.events.on(Phaser.Scenes.Events.POST_UPDATE, this.tick, this)
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () =>
      this.events.off(Phaser.Scenes.Events.POST_UPDATE, this.tick, this),
    )
  }

  private createSea() {
    const { finishX, spec } = this.layout
    this.oceanScale = tileScale(this, 'ocean')
    this.ocean = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'ocean')
      .setOrigin(0)
      .setScrollFactor(0)
      .setTileScale(this.oceanScale)
    // A second, bigger layer of the same sea drifting over the first, so the
    // water seems to move.
    this.swell = this.add
      .tileSprite(0, 0, GAME_WIDTH, GAME_HEIGHT, 'ocean')
      .setOrigin(0)
      .setScrollFactor(0)
      .setTileScale(this.oceanScale * 1.7)
      .setAlpha(0.22)
      .setBlendMode(Phaser.BlendModes.ADD)
    const finish = spec.finish === 'calm' ? 'calm-water' : 'shoreline'
    addArt(this, finishX, 0, finish).setOrigin(0).setDepth(DEPTH.finish)
  }

  private createHazards() {
    const { rocks, rapids, stones, creatures } = this.layout

    this.rapids = rapids.map((patch) => {
      addArt(this, patch.x, patch.y, 'rapids')
        .setDisplaySize(patch.width, patch.height)
        .setDepth(DEPTH.rapids)
      const cos = Math.abs(Math.cos(patch.angle))
      const sin = Math.abs(Math.sin(patch.angle))
      const half = (cos * patch.width + sin * patch.height) / 2
      const crossHalf = (sin * patch.width + cos * patch.height) / 2
      // Foam streaks and arrows drifting along with the current.
      const flows: Flow[] = []
      for (let i = 0; i < 7; i++) {
        const arrow = i < 3
        const image = this.add
          .image(0, 0, arrow ? 'chevron' : 'foam')
          .setRotation(patch.angle)
          .setDepth(DEPTH.rapids)
        if (!arrow) image.setScale(2.4, 0.5)
        flows.push({
          image,
          along: (i * 2) / 7 - 1,
          across: arrow ? (i - 1) * 0.35 : Phaser.Math.FloatBetween(-0.6, 0.6),
          speed: arrow ? 0.55 : Phaser.Math.FloatBetween(0.8, 1.2),
        })
      }
      return { patch, half, crossHalf, flows }
    })

    this.rocks = rocks
    rocks.forEach((rock, i) => {
      addArt(this, rock.x, rock.y, ROCK_ART[rock.variant])
        .setRotation((i * 2.39) % (Math.PI * 2))
        .setDepth(DEPTH.rock)
    })

    this.stones = stones.map((spot) => {
      const image = addArt(this, spot.x, spot.y, 'glowing-stone').setDepth(
        DEPTH.stone,
      )
      this.tweens.add({
        targets: image,
        scale: image.scale * 1.15,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      })
      return { spot, image, taken: false }
    })

    this.creatures = creatures.map((spec, i) => {
      const image = addArt(this, spec.x, spec.y, spec.kind).setDepth(
        DEPTH.creature,
      )
      return {
        spec,
        image,
        phase: i * 2.7,
        surfaced: false,
        bubbles:
          spec.kind === 'whale'
            ? this.add.graphics().setDepth(DEPTH.surfaced)
            : undefined,
      }
    })

    this.streaks = Array.from({ length: WIND_STREAKS }, () => ({
      image: this.add
        .image(0, 0, 'wind')
        .setScrollFactor(0)
        .setDepth(DEPTH.wind)
        .setVisible(false),
      speed: Phaser.Math.FloatBetween(0.8, 1.2) * WIND_STREAK_SPEED,
    }))
  }

  private createBarge() {
    this.wake = Array.from({ length: WAKE_SIZE }, () =>
      this.add.image(0, 0, 'foam').setDepth(DEPTH.wake).setAlpha(0),
    )
    const [width, height] = ART.barge.size
    this.barge = this.physics.add
      .image(START.x, START.y, 'barge')
      .setDisplaySize(width, height)
      .setDepth(DEPTH.barge)
  }

  private createHud() {
    const site = siteStyle()
    const { spec } = this.layout
    const fixed = <T extends Phaser.GameObjects.Components.ScrollFactor>(
      thing: T,
    ) => thing.setScrollFactor(0)

    fixed(addArt(this, 24, 22, 'health-bar').setOrigin(0).setDepth(DEPTH.hud))
    this.healthFill = fixed(this.add.graphics().setDepth(DEPTH.hud))

    fixed(
      retroText(
        this,
        GAME_WIDTH / 2,
        22,
        `Level ${this.levelIndex + 1}: ${spec.title}`,
        26,
      )
        .setOrigin(0.5, 0)
        .setDepth(DEPTH.hud),
    )
    this.progress = fixed(this.add.graphics().setDepth(DEPTH.hud))

    fixed(
      addArt(this, GAME_WIDTH - 250, 54, 'glowing-stone')
        .setDisplaySize(72, 72)
        .setDepth(DEPTH.hud),
    )
    this.stoneCount = fixed(
      retroText(this, GAME_WIDTH - 208, 54, '', 30)
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.hud),
    )
    this.updateStoneCount()

    // Sound on and off, in the bottom right corner (or press M).
    this.soundIcon = fixed(this.add.graphics().setDepth(DEPTH.hud))
    const soundButton = fixed(
      this.add
        .zone(GAME_WIDTH - 72, GAME_HEIGHT - 66, 110, 100)
        .setDepth(DEPTH.hud)
        .setInteractive({ useHandCursor: true }),
    )
    soundButton.on('pointerdown', () => this.toggleSound())
    this.drawSoundIcon(site)
  }

  private setupInputs() {
    const keyboard = this.input.keyboard
    if (!keyboard) return
    this.keys = keyboard.addKeys({
      up: 'UP',
      down: 'DOWN',
      left: 'LEFT',
      right: 'RIGHT',
      w: 'W',
      a: 'A',
      s: 'S',
      d: 'D',
    }) as PlayScene['keys']
    keyboard.on('keydown-M', () => this.toggleSound())
  }

  // The touch joystick (see steering.ts). It listens to the box the game
  // sits in, not just the canvas, so on a phone held upright the space below
  // the game works too and a thumb needn't cover the action. The ring and
  // knob are drawn by the page, since they can be outside the canvas.
  private setupTouch() {
    const box = this.game.canvas.parentElement
    if (!box) return
    const ring = document.createElement('div')
    ring.className = styles.ring
    const knob = document.createElement('div')
    knob.className = styles.knob
    box.append(ring, knob)

    const show = () => {
      const { base, knob: finger } = this.joystick
      ring.hidden = knob.hidden = !base
      if (!base || !finger) return
      const rect = box.getBoundingClientRect()
      ring.style.translate = `${base.x - rect.left}px ${base.y - rect.top}px`
      knob.style.translate = `${finger.x - rect.left}px ${finger.y - rect.top}px`
    }
    show()

    const touchOnly =
      (handle: (event: PointerEvent) => void) => (event: PointerEvent) => {
        if (event.pointerType === 'mouse') return
        handle(event)
        show()
      }
    const listeners = {
      // A finger's events keep coming here even if it slides out of the box,
      // as touches stay with where they started until they lift.
      pointerdown: touchOnly(({ pointerId, clientX, clientY }) =>
        this.joystick.down(pointerId, clientX, clientY, this.ending),
      ),
      pointermove: touchOnly(({ pointerId, clientX, clientY }) =>
        this.joystick.move(pointerId, clientX, clientY),
      ),
      pointerup: touchOnly(({ pointerId }) => this.joystick.up(pointerId)),
      pointercancel: touchOnly(({ pointerId }) => this.joystick.up(pointerId)),
    }
    for (const [type, listener] of Object.entries(listeners)) {
      box.addEventListener(type as keyof typeof listeners, listener)
    }
    const remove = () => {
      for (const [type, listener] of Object.entries(listeners)) {
        box.removeEventListener(type as keyof typeof listeners, listener)
      }
      ring.remove()
      knob.remove()
      this.events.off(Phaser.Scenes.Events.SHUTDOWN, remove)
      this.events.off(Phaser.Scenes.Events.DESTROY, remove)
    }
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, remove)
    this.events.once(Phaser.Scenes.Events.DESTROY, remove)
  }

  /** Runs every frame, after physics has moved the barge. */
  private tick(_time: number, delta: number) {
    // A long pause (say, a slow frame) shouldn't make things jump.
    const ms = Math.min(delta, 50)
    const seconds = ms / 1000
    this.elapsed += ms

    // Scroll the view, stopping once the finish is in view.
    const { spec, finishX } = this.layout
    const before = this.scroll
    if (!this.ending) {
      this.scroll = Math.min(
        this.scroll + spec.speed * seconds,
        spec.length - GAME_WIDTH,
      )
    }
    const scrollSpeed = seconds > 0 ? (this.scroll - before) / seconds : 0
    this.cameras.main.scrollX = this.scroll
    this.ocean.tilePositionX = this.scroll / this.oceanScale
    this.swell.tilePositionX =
      (this.scroll * 1.08 + this.elapsed * 0.02) / (this.oceanScale * 1.7)
    this.swell.tilePositionY =
      (Math.sin(this.elapsed / 3000) * 40) / (this.oceanScale * 1.7)

    this.moveCreatures()
    this.moveRapids(seconds)
    this.moveWake(ms)
    this.drawHealth(ms)

    if (this.ending) return

    this.keepInView()
    const push = this.windPush(seconds).add(this.checkHazards())
    this.collectStones()
    this.helm(ms, scrollSpeed, push)
    this.drawProgress()

    if (this.barge.x >= finishX + FINISH_LINE[spec.finish]) {
      this.finishLevel()
    }
  }

  /** Where the keys or the joystick point, never more than 1 long. */
  private readHelm(): Phaser.Math.Vector2 {
    const { joystick, keys } = this
    if (joystick.base) return new Phaser.Math.Vector2(joystick.x, joystick.y)
    const helm = new Phaser.Math.Vector2()
    if (keys) {
      const held = (...pair: Phaser.Input.Keyboard.Key[]) =>
        pair.some((key) => key.isDown) ? 1 : 0
      helm.x = held(keys.right, keys.d) - held(keys.left, keys.a)
      helm.y = held(keys.down, keys.s) - held(keys.up, keys.w)
    }
    return helm.lengthSq() > 1 ? helm.normalize() : helm
  }

  // Sets the barge's velocity for the next frame, and turns it to match.
  private helm(ms: number, scrollSpeed: number, push: Phaser.Math.Vector2) {
    const helm = this.readHelm()
    const ease = 1 - Math.exp(-ms / STEER_EASE_MS)
    this.steer.x += (helm.x * STEER_SPEED - this.steer.x) * ease
    this.steer.y += (helm.y * STEER_SPEED - this.steer.y) * ease
    this.knock.scale(Math.exp(-ms / KNOCKBACK_MS))
    this.barge.setVelocity(
      scrollSpeed + this.steer.x + push.x + this.knock.x,
      this.steer.y + push.y + this.knock.y,
    )

    // Turn toward where it's going across the water, not counting the scroll.
    const ahead = Math.max(this.layout.spec.speed + this.steer.x, 80)
    const target = Phaser.Math.Clamp(
      Math.atan2(this.steer.y + push.y * 0.5, ahead),
      -MAX_TILT,
      MAX_TILT,
    )
    this.tilt += (target - this.tilt) * (1 - Math.exp(-ms / TILT_EASE_MS))
    // A gentle bob on the waves.
    this.barge.setRotation(this.tilt + Math.sin(this.elapsed / 600) * 0.025)

    const hurting = this.time.now < this.hurtUntil
    this.barge.setAlpha(
      hurting && Math.floor(this.time.now / HURT_BLINK_MS) % 2 ? 0.35 : 1,
    )
  }

  private keepInView() {
    const { barge, scroll } = this
    barge.x = Phaser.Math.Clamp(
      barge.x,
      scroll + EDGE.left,
      scroll + GAME_WIDTH - EDGE.right,
    )
    barge.y = Phaser.Math.Clamp(barge.y, EDGE.top, GAME_HEIGHT - EDGE.bottom)
  }

  // Rocks, creatures and rapids. Returns the push of any current.
  private checkHazards(): Phaser.Math.Vector2 {
    const { barge } = this
    const capsule = bargeCapsule(barge.x, barge.y, barge.rotation)
    const push = new Phaser.Math.Vector2()

    for (const rock of this.rocks) {
      if (Math.abs(rock.x - barge.x) > 300) continue
      if (touchesCircle(capsule, rock.x, rock.y, rock.radius)) {
        this.hit('rock', rock.x, rock.y)
      }
    }

    for (const creature of this.creatures) {
      const { image, spec } = creature
      if (Math.abs(image.x - barge.x) > 500) continue
      if (spec.kind === 'whale') {
        if (!creature.surfaced) continue
        const facing = image.flipX ? -1 : 1
        const touched = WHALE.body.some(({ along, radius }) =>
          touchesCircle(capsule, image.x + along * facing, image.y, radius),
        )
        if (touched) this.hit('whale', image.x, image.y)
      } else {
        const { radius } = spec.kind === 'turtle' ? TURTLE : STINGRAY
        if (touchesCircle(capsule, image.x, image.y, radius)) {
          this.hit(spec.kind, image.x, image.y)
        }
      }
    }

    for (const { patch } of this.rapids) {
      const { x, y, width, height, angle } = patch
      if (insideEllipse(barge.x, barge.y, x, y, width, height)) {
        push.x += Math.cos(angle) * CURRENT_SPEED
        push.y += Math.sin(angle) * CURRENT_SPEED
        this.hit('rapids')
      }
    }
    return push
  }

  /** Something hurt the barge; from x, y if given, to shove it away. */
  private hit(hazard: Hazard, x?: number, y?: number) {
    if (this.ending || this.time.now < this.hurtUntil) return
    this.health = hurt(this.health, hazard)
    this.hurtUntil = this.time.now + HURT_MS
    if (x !== undefined && y !== undefined) {
      const away = new Phaser.Math.Vector2(this.barge.x - x, this.barge.y - y)
      this.knock.copy(away.normalize().scale(KNOCKBACK))
    }
    this.cameras.main.shake(180, 0.006)
    this.floatText(`-${DAMAGE[hazard]}`, siteStyle().red)
    if (this.health <= 0) this.swamped()
  }

  private collectStones() {
    const { barge } = this
    const capsule = bargeCapsule(barge.x, barge.y, barge.rotation)
    for (const stone of this.stones) {
      if (stone.taken) continue
      const { x, y } = stone.spot
      if (!touchesCircle(capsule, x, y, STONE_RADIUS)) continue
      stone.taken = true
      this.stonesTaken += 1
      this.health = heal(this.health)
      this.updateStoneCount()
      soundtrackOf(this).chime()
      this.floatText(`+${STONE_HEAL}`, siteStyle().green)
      this.tweens.killTweensOf(stone.image)
      this.tweens.add({
        targets: stone.image,
        scale: stone.image.scale * 2.2,
        alpha: 0,
        duration: 500,
        onComplete: () => stone.image.destroy(),
      })
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2
        const spark = this.add.image(x, y, 'spark').setDepth(DEPTH.float)
        this.tweens.add({
          targets: spark,
          x: x + Math.cos(angle) * 90,
          y: y + Math.sin(angle) * 90,
          alpha: 0,
          scale: 0.4,
          duration: 650,
          ease: 'Cubic.easeOut',
          onComplete: () => spark.destroy(),
        })
      }
    }
  }

  // Wind: a warning, then a push that eases in and out. Returns the push.
  private windPush(seconds: number): Phaser.Math.Vector2 {
    const { gusts } = this.layout
    const next = gusts[this.gustIndex]
    if (!this.gust && next && this.scroll >= next.x) {
      this.gust = { gust: next, startedAt: this.elapsed }
      this.gustIndex += 1
      this.floatText('Gust of wind!', siteStyle().white, true)
      for (const { image } of this.streaks) {
        image
          .setPosition(
            Phaser.Math.Between(0, GAME_WIDTH),
            Phaser.Math.Between(0, GAME_HEIGHT),
          )
          .setRotation(next.angle)
          .setAlpha(0)
          .setVisible(true)
      }
    }
    if (!this.gust) return new Phaser.Math.Vector2()

    const { gust, startedAt } = this.gust
    const age = this.elapsed - startedAt
    const blowing = age - WIND_WARNING_MS
    const end = gust.ms
    const strength =
      blowing <= 0
        ? 0
        : Math.min(1, blowing / WIND_EASE_MS, (end - blowing) / WIND_EASE_MS)
    const dx = Math.cos(gust.angle)
    const dy = Math.sin(gust.angle)
    for (const streak of this.streaks) {
      const { image } = streak
      image.x += dx * streak.speed * seconds
      image.y += dy * streak.speed * seconds
      // Gone off the far side: come back in upwind.
      if (
        image.x < -400 ||
        image.x > GAME_WIDTH + 400 ||
        image.y < -300 ||
        image.y > GAME_HEIGHT + 300
      ) {
        image.setPosition(
          Phaser.Math.Between(0, GAME_WIDTH) - dx * 1300,
          Phaser.Math.Between(0, GAME_HEIGHT) - dy * 800,
        )
      }
      image.setAlpha(blowing <= 0 ? 0.25 : 0.25 + 0.5 * Math.max(strength, 0))
    }
    if (blowing > end) {
      this.gust = null
      for (const { image } of this.streaks) image.setVisible(false)
      return new Phaser.Math.Vector2()
    }
    return new Phaser.Math.Vector2(dx, dy).scale(
      WIND_SPEED * Math.max(strength, 0),
    )
  }

  private moveCreatures() {
    const seconds = this.elapsed / 1000
    for (const creature of this.creatures) {
      const { spec, image } = creature
      const t = seconds + creature.phase
      const [width, height] = ART[spec.kind].size
      if (spec.kind === 'turtle') {
        // Paddling round in a slow circle.
        const angle = (t * 1000 * Math.PI * 2) / TURTLE.lapMs
        image.setPosition(
          spec.x + Math.cos(angle) * TURTLE.circle,
          spec.y + Math.sin(angle) * TURTLE.circle,
        )
        image.setRotation(angle + Math.PI / 2)
        image.setDisplaySize(width, height * (1 + 0.06 * Math.sin(t * 6)))
      } else if (spec.kind === 'stingray') {
        // Gliding in a figure of eight.
        const w = (Math.PI * 2 * 1000) / STINGRAY.lapMs
        image.setPosition(
          spec.x + Math.sin(w * t) * STINGRAY.across,
          spec.y + Math.sin(2 * w * t) * STINGRAY.down,
        )
        image.setRotation(
          Math.atan2(
            2 * STINGRAY.down * Math.cos(2 * w * t),
            STINGRAY.across * Math.cos(w * t),
          ),
        )
        image.setDisplaySize(width, height * (1 + 0.1 * Math.sin(t * 5)))
      } else {
        this.moveWhale(creature, t)
      }
    }
  }

  // The whale swims to and fro, deep down (dark, harmless), then bubbles
  // rise where it's coming up, then it surfaces and spouts (and hurts).
  private moveWhale(creature: CreatureState, t: number) {
    const { spec, image, bubbles } = creature
    const w = (Math.PI * 2 * 1000) / WHALE.lapMs
    image.setPosition(spec.x + Math.sin(w * t) * WHALE.across, spec.y)
    image.setFlipX(Math.cos(w * t) < 0)

    const cycle = WHALE.deepMs + WHALE.risingMs + WHALE.upMs
    const at = (t * 1000) % cycle
    const rising = at >= WHALE.deepMs && at < WHALE.deepMs + WHALE.risingMs
    const up = at >= WHALE.deepMs + WHALE.risingMs
    creature.surfaced = up
    if (up) {
      const since = at - WHALE.deepMs - WHALE.risingMs
      const fade = Math.min(1, since / 300, (WHALE.upMs - since) / 300)
      image
        .clearTint()
        .setAlpha(0.45 + 0.55 * fade)
        .setDepth(DEPTH.surfaced)
    } else {
      image.setTint(0x0b2b45).setAlpha(0.5).setDepth(DEPTH.deep)
    }

    if (!bubbles) return
    bubbles.clear()
    const facing = image.flipX ? -1 : 1
    if (rising) {
      // Bubbles all along its back, more as it nears the top.
      const share = (at - WHALE.deepMs) / WHALE.risingMs
      bubbles.fillStyle(0xffffff, 0.75)
      for (let i = 0; i < 12; i++) {
        if (i / 12 > share + 0.2) break
        const along = ((i * 37) % 260) - 130
        const wobble = Math.sin(t * 9 + i) * 8
        bubbles.fillCircle(
          image.x + along * facing,
          image.y + (((i * 53) % 90) - 45) + wobble,
          9 + ((t * 24 + i * 3) % 10),
        )
      }
    } else if (up) {
      // A spout from its blowhole.
      const blowhole = image.x + 150 * facing
      bubbles.fillStyle(0xffffff, 0.85)
      for (let i = 0; i < 14; i++) {
        const angle = (i / 14) * Math.PI * 2 + t * 2
        const reach = 14 + ((t * 140 + i * 17) % 56)
        bubbles.fillCircle(
          blowhole + Math.cos(angle) * reach,
          image.y + Math.sin(angle) * reach,
          15 - reach / 6,
        )
      }
    }
  }

  private moveRapids(seconds: number) {
    for (const { patch, half, crossHalf, flows } of this.rapids) {
      const dx = Math.cos(patch.angle)
      const dy = Math.sin(patch.angle)
      for (const flow of flows) {
        flow.along += (seconds * CURRENT_SPEED * flow.speed) / half
        if (flow.along > 1) flow.along -= 2
        const along = flow.along * half * 0.8
        const across = flow.across * crossHalf
        flow.image.setPosition(
          patch.x + dx * along - dy * across,
          patch.y + dy * along + dx * across,
        )
        flow.image.setAlpha(0.85 * (1 - flow.along * flow.along))
      }
    }
  }

  // Foam left behind the barge's stern, spreading and fading.
  private moveWake(ms: number) {
    this.wakeTimer += ms
    if (this.wakeTimer < WAKE_EVERY_MS || this.ending) return
    this.wakeTimer = 0
    const foam = this.wake[this.wakeNext]
    this.wakeNext = (this.wakeNext + 1) % this.wake.length
    const { barge } = this
    const stern = 100
    foam
      .setPosition(
        barge.x - Math.cos(barge.rotation) * stern,
        barge.y - Math.sin(barge.rotation) * stern,
      )
      .setRotation(barge.rotation)
      .setScale(1.2, 1.4)
      .setAlpha(0.55)
    this.tweens.add({
      targets: foam,
      scaleX: 2.6,
      scaleY: 2.2,
      alpha: 0,
      duration: 1100,
    })
  }

  private drawHealth(ms: number) {
    const site = siteStyle()
    this.shownHealth +=
      (this.health - this.shownHealth) * (1 - Math.exp(-ms / 120))
    const level = healthLevel(this.health)
    const color =
      level === 'good' ? site.green : level === 'low' ? site.text : site.red
    const { x, y, width, height } = HEALTH_TROUGH
    const fill = Math.max(0, (this.shownHealth / MAX_HEALTH) * width)
    this.healthFill.clear()
    this.healthFill.fillStyle(colorValue(color), 1)
    this.healthFill.fillRect(24 + x, 22 + y, fill, height)
    // A lighter strip along the top, for shine.
    this.healthFill.fillStyle(0xffffff, 0.25)
    this.healthFill.fillRect(24 + x, 22 + y, fill, height / 3)
  }

  // A line across the top showing how far there is to go.
  private drawProgress() {
    const site = siteStyle()
    const { finishX, spec } = this.layout
    const goal = finishX + FINISH_LINE[spec.finish]
    const share = Phaser.Math.Clamp(
      (this.barge.x - START.x) / (goal - START.x),
      0,
      1,
    )
    const width = 520
    const left = (GAME_WIDTH - width) / 2
    const y = 92
    const g = this.progress
    g.clear()
    g.lineStyle(6, colorValue(site.green), 1)
    g.lineBetween(left + 3, y + 3, left + width + 3, y + 3)
    g.lineStyle(6, colorValue(site.muted), 1)
    g.lineBetween(left, y, left + width, y)
    g.fillStyle(colorValue(site.text), 1)
    g.fillRect(left + width - 4, y - 14, 8, 28)
    g.fillStyle(colorValue(site.text), 1)
    g.fillCircle(left + share * width, y, 11)
  }

  private updateStoneCount() {
    this.stoneCount.setText(`${this.stonesTaken}/${STONES_PER_LEVEL}`)
  }

  private toggleSound() {
    setMuted(this.game, !isMuted(this.game))
    this.drawSoundIcon(siteStyle())
  }

  private drawSoundIcon(site: ReturnType<typeof siteStyle>) {
    const g = this.soundIcon
    const x = GAME_WIDTH - 90
    const y = GAME_HEIGHT - 66
    g.clear()
    for (const [offset, color] of [
      [4, site.green],
      [0, site.text],
    ] as const) {
      const o = offset
      g.fillStyle(colorValue(color), 1)
      g.fillRect(x - 24 + o, y - 10 + o, 14, 20)
      g.fillTriangle(
        x - 10 + o,
        y - 10 + o,
        x + 8 + o,
        y - 26 + o,
        x + 8 + o,
        y + 26 + o,
      )
      g.fillRect(x - 10 + o, y - 10 + o, 18, 20)
      g.lineStyle(6, colorValue(color), 1)
      if (isMuted(this.game)) {
        g.lineBetween(x + 20 + o, y - 14 + o, x + 44 + o, y + 14 + o)
        g.lineBetween(x + 44 + o, y - 14 + o, x + 20 + o, y + 14 + o)
      } else {
        g.beginPath()
        g.arc(x + 10 + o, y + o, 18, -0.8, 0.8)
        g.strokePath()
        g.beginPath()
        g.arc(x + 10 + o, y + o, 32, -0.8, 0.8)
        g.strokePath()
      }
    }
  }

  /** Words rising from the barge, or (`top`) across the top of the view. */
  private floatText(content: string, color: string, top = false) {
    const x = top ? GAME_WIDTH / 2 : this.barge.x
    const y = top ? 190 : this.barge.y - 70
    const text = retroText(this, x, y, content, top ? 34 : 30, { color })
      .setOrigin(0.5)
      .setScrollFactor(top ? 0 : 1)
      .setDepth(DEPTH.float)
    this.tweens.add({
      targets: text,
      y: y - 60,
      alpha: 0,
      delay: top ? 900 : 300,
      duration: 800,
      onComplete: () => text.destroy(),
    })
  }

  /** A message in a panel in the middle of the view. */
  private banner(lines: { text: string; size: number; color?: string }[]) {
    const gap = 22
    const texts = lines.map(({ text, size, color }) =>
      retroText(this, 0, 0, text, size, { color, wrap: 1300 }).setOrigin(
        0.5,
        0,
      ),
    )
    const width = Math.max(...texts.map((text) => text.width)) + 120
    const height =
      texts.reduce((sum, text) => sum + text.height, 0) +
      gap * (texts.length - 1) +
      80
    const panel = this.add.graphics()
    drawPanel(panel, -width / 2, -height / 2, width, height)
    let y = -height / 2 + 40
    for (const text of texts) {
      text.setY(y)
      y += text.height + gap
    }
    return this.add
      .container(GAME_WIDTH / 2, GAME_HEIGHT * 0.36, [panel, ...texts])
      .setScrollFactor(0)
      .setDepth(DEPTH.banner)
  }

  private showLevelBanner() {
    const { spec } = this.layout
    const site = siteStyle()
    const banner = this.banner([
      { text: `Level ${this.levelIndex + 1}`, size: 30, color: site.muted },
      { text: spec.title, size: 52 },
      { text: spec.hint, size: 24, color: site.white },
    ])
    this.levelBanner = banner
    this.tweens.add({
      targets: banner,
      alpha: 0,
      delay: BANNER_MS,
      duration: 600,
      onComplete: () => {
        banner.destroy()
        this.levelBanner = null
      },
    })
  }

  private stopBarge() {
    this.ending = true
    this.joystick.reset()
    this.barge.setVelocity(0, 0)
    this.barge.disableBody()
    this.barge.setAlpha(1)
    for (const { image } of this.streaks) image.setVisible(false)
    // Make way for the message about how the level ended.
    if (this.levelBanner) {
      this.tweens.killTweensOf(this.levelBanner)
      this.levelBanner.destroy()
      this.levelBanner = null
    }
  }

  private finishLevel() {
    this.stopBarge()
    const { finishX, spec } = this.layout
    const last = this.levelIndex === LEVELS.length - 1
    this.tweens.add({
      targets: this.barge,
      x: finishX + (spec.finish === 'calm' ? 520 : 290),
      y: Phaser.Math.Clamp(this.barge.y, 300, GAME_HEIGHT - 300),
      rotation: 0,
      duration: 1600,
      ease: 'Sine.easeOut',
    })
    const site = siteStyle()
    const next = LEVELS[this.levelIndex + 1]
    this.banner(
      last
        ? [
            { text: 'Land ho!', size: 60 },
            {
              text: 'The shore of the promised land',
              size: 26,
              color: site.white,
            },
          ]
        : [
            { text: 'Calm water!', size: 60 },
            {
              text: `Next: Level ${this.levelIndex + 2}, ${next.title}`,
              size: 26,
              color: site.white,
            },
          ],
    )
    this.time.delayedCall(LEVEL_DONE_MS, () => {
      if (last) {
        soundtrackOf(this).stop()
        this.scene.start('StoryScene', { kind: 'closing' })
      } else {
        this.scene.restart({ level: this.levelIndex + 1 })
      }
    })
  }

  // Out of health: dim the sea, say so, and start the level again.
  private swamped() {
    this.stopBarge()
    const site = siteStyle()
    this.add
      .rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, 0x000000, 0.55)
      .setOrigin(0)
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
    const message = this.add
      .container(GAME_WIDTH / 2, GAME_HEIGHT / 2, [
        retroText(this, 0, -40, 'Battered by the waves!', 60, {
          color: site.red,
          wrap: 1700,
        }).setOrigin(0.5),
        retroText(this, 0, 60, 'Back to the start of the level...', 26, {
          color: site.white,
        }).setOrigin(0.5),
      ])
      .setScrollFactor(0)
      .setDepth(DEPTH.overlay)
      .setScale(0.6)
    this.tweens.add({
      targets: message,
      scale: 1,
      duration: 260,
      ease: 'Back.easeOut',
    })
    this.time.delayedCall(SWAMPED_MS, () =>
      this.scene.restart({ level: this.levelIndex }),
    )
  }
}
