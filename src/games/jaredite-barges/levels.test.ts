import { describe, expect, it } from 'vitest'
import {
  BARGE_HALF_LENGTH,
  BARGE_RADIUS,
  bargeCapsule,
  insideEllipse,
  touchesCircle,
} from './hits.ts'
import {
  CREATURES,
  FINISH_CLEAR,
  GAME_HEIGHT,
  GAME_WIDTH,
  LEVELS,
  layoutLevel,
  START_CLEAR,
  STONES_PER_LEVEL,
  type Layout,
} from './levels.ts'

const layouts = LEVELS.map(layoutLevel)

/** Slower than the barge really steers (see STEER_SPEED in play.ts). */
const CAUTIOUS_STEER_SPEED = 300

/** Whether the barge, sailing straight, fits at x, y without a scrape. */
function clearAt(layout: Layout, x: number, y: number) {
  if (y < BARGE_RADIUS || y > GAME_HEIGHT - BARGE_RADIUS) return false
  const barge = bargeCapsule(x, y, 0)
  const rocksClear = layout.rocks.every(
    (rock) =>
      Math.abs(rock.x - x) > rock.radius + BARGE_HALF_LENGTH + BARGE_RADIUS ||
      !touchesCircle(barge, rock.x, rock.y, rock.radius),
  )
  const rapidsClear = layout.rapids.every(
    (patch) =>
      !insideEllipse(
        x,
        y,
        patch.x,
        patch.y,
        patch.width + 2 * (BARGE_HALF_LENGTH + BARGE_RADIUS),
        patch.height + 2 * BARGE_RADIUS,
      ),
  )
  return rocksClear && rapidsClear
}

describe('levels', () => {
  it('add a hazard each level, as the design has it', () => {
    const hazards = layouts.map((layout) => ({
      rocks: layout.rocks.length > 0,
      rapids: layout.rapids.length > 0,
      wind: layout.gusts.length > 0,
      creatures: layout.creatures.map((creature) => creature.kind).sort(),
      finish: layout.spec.finish,
    }))
    expect(hazards).toEqual([
      { rocks: true, rapids: true, wind: false, creatures: [], finish: 'calm' },
      { rocks: true, rapids: true, wind: true, creatures: [], finish: 'calm' },
      {
        rocks: true,
        rapids: true,
        wind: true,
        creatures: ['stingray', 'stingray', 'turtle', 'turtle', 'whale'],
        finish: 'shore',
      },
    ])
  })

  it('have 4 glowing stones each', () => {
    for (const layout of layouts) {
      expect(layout.stones).toHaveLength(STONES_PER_LEVEL)
    }
  })

  it('get longer each level', () => {
    const minutes = LEVELS.map(
      (spec) => (spec.length - GAME_WIDTH) / spec.speed / 60,
    )
    expect(minutes[0]).toBeGreaterThan(0.75)
    expect(minutes[1]).toBeGreaterThan(minutes[0])
    expect(minutes[2]).toBeGreaterThan(minutes[1])
    expect(minutes[2]).toBeLessThan(2)
  })

  it('are laid out the same every time', () => {
    const placed = (layout: Layout) => [
      layout.rocks,
      layout.rapids,
      layout.gusts,
      layout.stones,
      layout.creatures,
    ]
    expect(LEVELS.map(layoutLevel).map(placed)).toEqual(layouts.map(placed))
  })

  it('leave the start and the stretch before the finish open', () => {
    for (const layout of layouts) {
      const things = [...layout.rocks, ...layout.rapids, ...layout.stones]
      for (const thing of things) {
        expect(thing.x).toBeGreaterThan(START_CLEAR)
        expect(thing.x).toBeLessThan(layout.finishX - FINISH_CLEAR + 100)
      }
    }
  })

  it('put every glowing stone where the barge can reach it unharmed', () => {
    for (const layout of layouts) {
      for (const stone of layout.stones) {
        expect(clearAt(layout, stone.x, stone.y)).toBe(true)
      }
    }
  })

  it('keep rocks out of the sea creatures’ way', () => {
    for (const layout of layouts) {
      for (const creature of layout.creatures) {
        const { roam, reach } = CREATURES[creature.kind]
        for (const rock of layout.rocks) {
          expect(Math.abs(rock.x - creature.x)).toBeGreaterThan(
            roam[0] + reach + rock.radius,
          )
        }
      }
    }
  })

  // Steps along the level, keeping track of every height the barge could be
  // at without touching a rock or rapids, moving up or down no faster than
  // CAUTIOUS_STEER_SPEED as the view scrolls.
  it('can each be crossed without a scratch', () => {
    const step = 40
    const cell = 20
    const rows = Math.floor(GAME_HEIGHT / cell)
    for (const layout of layouts) {
      const reach = Math.floor(
        (CAUTIOUS_STEER_SPEED / layout.spec.speed) * (step / cell),
      )
      let reachable = Array.from({ length: rows }, (_, row) =>
        clearAt(layout, START_CLEAR, row * cell),
      )
      for (let x = START_CLEAR + step; x < layout.finishX; x += step) {
        const clear = Array.from({ length: rows }, (_, row) =>
          clearAt(layout, x, row * cell),
        )
        reachable = clear.map((open, row) => {
          if (!open) return false
          for (let from = row - reach; from <= row + reach; from++) {
            if (!reachable[from]) continue
            const [low, high] = [Math.min(from, row), Math.max(from, row)]
            let path = true
            for (let r = low; r <= high; r++) path &&= clear[r]
            if (path) return true
          }
          return false
        })
        expect(reachable.some(Boolean), `${layout.spec.title} at x=${x}`).toBe(
          true,
        )
      }
    }
  })
})
