// Jaredite Barges: the three levels, laid out the same every time.
//
// A level is a strip of sea GAME_HEIGHT tall and `length` long, seen from
// above. The view scrolls right at `speed` until the finish (calm water, or
// the shore of the promised land) is in view. Everything here is plain data,
// so the layouts can be checked by tests without Phaser.
//
// Each layout follows a hidden "lane": a path that winds across the sea and
// that no rock or rapids ever blocks, so every level can be crossed without
// a scratch. Glowing stones lie near the lane, and each sea creature has a
// stretch of open water to itself.

export const GAME_WIDTH = 1920
export const GAME_HEIGHT = 1080

/** Nothing is placed this far into a level, while its title shows. */
export const START_CLEAR = 1900
/** The calm water or the beach at the end of each level. */
export const FINISH_WIDTH = 900
/** Nothing is placed in this stretch before the finish either. */
export const FINISH_CLEAR = 700

/** How close to the top and bottom edges the lane's middle comes. */
const LANE_EDGE = 210
/** How far rapids may reach into the lane, as a share of its half-width. */
const RAPIDS_INTRUSION = 0.45
/** Room kept around each glowing stone, and between rocks. */
const STONE_CLEARING = 190
const ROCK_GAP = 30
/** Open water either side of a sea creature's roaming range. */
const CREATURE_CLEARING = 120

/** Each rock's art (rock-1.svg to rock-3.svg) and how near is a hit. */
export const ROCK_RADII = [56, 46, 70] as const

export type CreatureKind = 'turtle' | 'stingray' | 'whale'

/**
 * How far each kind of creature roams from its home (across, up and down),
 * and half its length, for keeping rocks out of its way.
 */
export const CREATURES: Record<
  CreatureKind,
  { roam: readonly [number, number]; reach: number }
> = {
  turtle: { roam: [150, 150], reach: 60 },
  stingray: { roam: [300, 220], reach: 80 },
  whale: { roam: [180, 0], reach: 220 },
}

export type FinishKind = 'calm' | 'shore'

export interface LevelSpec {
  title: string
  /** Shown under the title as the level starts: what's new. */
  hint: string
  /** How fast the view scrolls, in px a second. */
  speed: number
  length: number
  seed: number
  /** Average distance between columns of rocks. */
  rockSpacing: number
  rocksPerColumn: readonly [number, number]
  /** Half the width of the lane kept clear of rocks. */
  laneHalfWidth: number
  rapids: number
  wind: boolean
  /** In the order they're met. */
  creatures: readonly CreatureKind[]
  finish: FinishKind
}

export const STONES_PER_LEVEL = 4

export const LEVELS: readonly LevelSpec[] = [
  {
    title: 'Setting Out',
    hint: 'Steer around the rocks. Rapids push the barge and hurt it.',
    speed: 230,
    length: 15000,
    seed: 6,
    rockSpacing: 520,
    rocksPerColumn: [1, 2],
    laneHalfWidth: 240,
    rapids: 4,
    wind: false,
    creatures: [],
    finish: 'calm',
  },
  {
    title: 'The Furious Wind',
    hint: 'Gusts of wind push the barge. Steer against them!',
    speed: 248,
    length: 19500,
    seed: 17,
    rockSpacing: 470,
    rocksPerColumn: [1, 3],
    laneHalfWidth: 215,
    rapids: 5,
    wind: true,
    creatures: [],
    finish: 'calm',
  },
  {
    title: 'Monsters of the Sea',
    hint: 'Steer clear of the sea creatures. The whale only hurts when it surfaces.',
    speed: 265,
    length: 24500,
    seed: 34,
    rockSpacing: 440,
    rocksPerColumn: [1, 3],
    laneHalfWidth: 200,
    rapids: 5,
    wind: true,
    creatures: ['turtle', 'stingray', 'whale', 'turtle', 'stingray'],
    finish: 'shore',
  },
]

export interface Rock {
  x: number
  y: number
  /** Which art: 0, 1 or 2 (rock-1.svg to rock-3.svg). */
  variant: number
  radius: number
}

/** A patch of rough water, an ellipse `width` × `height`, centered on x, y. */
export interface Rapids {
  x: number
  y: number
  width: number
  height: number
  /** Which way the current flows: up, down, or back against the barge. */
  angle: number
}

export interface Gust {
  /** Starts when the view's left edge reaches this. */
  x: number
  /** Which way it blows. */
  angle: number
  ms: number
}

export interface Placed {
  x: number
  y: number
}

export interface Creature extends Placed {
  kind: CreatureKind
}

export interface Layout {
  spec: LevelSpec
  /** Where the finish begins. */
  finishX: number
  rocks: Rock[]
  rapids: Rapids[]
  gusts: Gust[]
  stones: Placed[]
  creatures: Creature[]
  /** The middle of the clear lane at each x (for tests). */
  lane: (x: number) => number
}

const UP = -Math.PI / 2
const DOWN = Math.PI / 2
const BACK = Math.PI

/** The same sequence of numbers from 0 up to 1 for the same seed. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max)

/** The lowest and highest the lane's middle comes between x0 and x1. */
function laneRange(lane: (x: number) => number, x0: number, x1: number) {
  let low = Infinity
  let high = -Infinity
  for (let x = x0; x <= x1; x += 20) {
    low = Math.min(low, lane(x))
    high = Math.max(high, lane(x))
  }
  return [low, high]
}

export function layoutLevel(spec: LevelSpec): Layout {
  const random = seededRandom(spec.seed)
  const between = (min: number, max: number) => min + random() * (max - min)
  const pick = <T>(items: readonly T[]) =>
    items[Math.floor(random() * items.length)]

  const phase1 = random() * Math.PI * 2
  const phase2 = random() * Math.PI * 2
  const lane = (x: number) =>
    clamp(
      GAME_HEIGHT / 2 +
        250 * Math.sin(x / 1500 + phase1) +
        110 * Math.sin(x / 560 + phase2),
      LANE_EDGE,
      GAME_HEIGHT - LANE_EDGE,
    )

  const finishX = spec.length - FINISH_WIDTH
  const first = START_CLEAR
  const last = finishX - FINISH_CLEAR
  const along = (share: number) => first + share * (last - first)

  // Glowing stones, evenly spread, near the lane.
  const stones: Placed[] = Array.from({ length: STONES_PER_LEVEL }, (_, i) => {
    const x = along((i + 1) / (STONES_PER_LEVEL + 1))
    const y = lane(x) + between(-0.5, 0.5) * spec.laneHalfWidth
    return { x, y }
  })

  // Sea creatures, each with open water around its roaming range.
  const creatures: Creature[] = spec.creatures.map((kind, i) => {
    const { roam, reach } = CREATURES[kind]
    const x = along((i * 2 + 1) / (spec.creatures.length * 2))
    const edge = roam[1] + reach + 30
    return { kind, x, y: clamp(lane(x), edge, GAME_HEIGHT - edge) }
  })
  const clearings = creatures.map(({ kind, x }) => {
    const half = CREATURES[kind].roam[0] + CREATURES[kind].reach
    return [x - half - CREATURE_CLEARING, x + half + CREATURE_CLEARING]
  })
  const inClearing = (x0: number, x1: number) =>
    clearings.some(([from, to]) => x1 > from && x0 < to)

  // Rapids beside the lane, reaching a little way into it, their currents
  // taking turns to flow up, down and back.
  const rapids: Rapids[] = []
  const currents = [UP, DOWN, BACK]
  const firstCurrent = Math.floor(random() * currents.length)
  for (let i = 0; i < spec.rapids; i++) {
    const width = Math.round(between(440, 560))
    const height = Math.round(between(200, 250))
    for (let attempt = 0; attempt < 10; attempt++) {
      const x = along((i + between(0.2, 0.8)) / spec.rapids)
      const x0 = x - width / 2
      const x1 = x + width / 2
      const nearStone = stones.some(
        (stone) => Math.abs(stone.x - x) < width / 2 + STONE_CLEARING,
      )
      if (nearStone || inClearing(x0, x1)) continue
      const [low, high] = laneRange(lane, x0, x1)
      const keepOut = spec.laneHalfWidth * (1 - RAPIDS_INTRUSION)
      const above = low - keepOut - height / 2
      const below = high + keepOut + height / 2
      const fitsAbove = above >= height / 2
      const fitsBelow = below <= GAME_HEIGHT - height / 2
      if (!fitsAbove && !fitsBelow) continue
      const y = fitsAbove && (!fitsBelow || random() < 0.5) ? above : below
      const angle = currents[(firstCurrent + i) % currents.length]
      rapids.push({ x, y, width, height, angle })
      break
    }
  }

  // Columns of rocks, kept out of the lane, the rapids and the clearings.
  const rocks: Rock[] = []
  for (
    let column = first + 200;
    column < last;
    column += spec.rockSpacing * between(0.75, 1.25)
  ) {
    const count = Math.round(
      between(spec.rocksPerColumn[0] - 0.49, spec.rocksPerColumn[1] + 0.49),
    )
    for (let n = 0; n < count; n++) {
      for (let attempt = 0; attempt < 15; attempt++) {
        const variant = Math.floor(random() * ROCK_RADII.length)
        const radius = ROCK_RADII[variant]
        const x = column + between(-60, 60)
        const y = between(40, GAME_HEIGHT - 40)
        const [low, high] = laneRange(lane, x - radius, x + radius)
        const clearOfLane =
          y + radius <= low - spec.laneHalfWidth ||
          y - radius >= high + spec.laneHalfWidth
        const clear =
          clearOfLane &&
          !inClearing(x - radius, x + radius) &&
          stones.every(
            (stone) =>
              Math.hypot(stone.x - x, stone.y - y) >= STONE_CLEARING + radius,
          ) &&
          rapids.every(
            (patch) =>
              Math.abs(patch.x - x) >= patch.width / 2 + radius + ROCK_GAP ||
              Math.abs(patch.y - y) >= patch.height / 2 + radius + ROCK_GAP,
          ) &&
          rocks.every(
            (rock) =>
              Math.hypot(rock.x - x, rock.y - y) >=
              rock.radius + radius + ROCK_GAP,
          )
        if (clear) {
          rocks.push({ x, y, variant, radius })
          break
        }
      }
    }
  }

  // Gusts of wind, every so often.
  const gusts: Gust[] = []
  if (spec.wind) {
    for (
      let x = first + 1200;
      x < finishX - GAME_WIDTH - 1200;
      x += between(2400, 3200)
    ) {
      gusts.push({
        x,
        angle: pick([UP, DOWN, UP - Math.PI / 4, DOWN + Math.PI / 4]),
        ms: Math.round(between(2200, 3200)),
      })
    }
  }

  return { spec, finishX, rocks, rapids, gusts, stones, creatures, lane }
}
