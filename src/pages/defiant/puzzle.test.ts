import { describe, expect, it } from 'vitest'
import {
  BREAKERS,
  MAX_MARK,
  MAX_RANGE,
  REGISTRY,
  canEnergize,
  hasLock,
  hasPower,
  newPuzzle,
  reduce,
  type Action,
  type Puzzle,
} from './puzzle.ts'

const run = (p: Puzzle, ...actions: Action[]) => actions.reduce(reduce, p)

/** Close every breaker that isn't fused. */
const powerUp = (p: Puzzle) =>
  run(
    p,
    ...Array.from({ length: BREAKERS }, (_, i) => i)
      .filter((i) => !p.fused.includes(i))
      .map((index): Action => ({ type: 'toggle', index })),
  )

const dialIn = (p: Puzzle) => {
  const steps: Action[] = []
  let c = p.course
  while (c.bearing !== p.target.bearing) {
    steps.push({ type: 'adjust', field: 'bearing', delta: 1 })
    c = { ...c, bearing: (c.bearing + 15) % 360 }
  }
  for (let m = c.mark; m < p.target.mark; m += 5) {
    steps.push({ type: 'adjust', field: 'mark', delta: 1 })
  }
  for (let r = c.range; r < p.target.range; r++) {
    steps.push({ type: 'adjust', field: 'range', delta: 1 })
  }
  return run(p, ...steps)
}

const typeCode = (p: Puzzle, code: string) =>
  run(p, ...[...code].map((digit): Action => ({ type: 'key', digit })), {
    type: 'enter',
  })

describe('newPuzzle', () => {
  it('picks two different fused conduits and a target away from the start', () => {
    for (let seed = 0; seed < 200; seed++) {
      let s = seed
      const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280
      const p = newPuzzle(rand)
      expect(p.fused[0]).toBeLessThan(p.fused[1])
      expect(p.fused[1]).toBeLessThan(BREAKERS)
      expect(p.target.bearing % 15).toBe(0)
      expect(p.target.bearing).toBeGreaterThan(0)
      expect(p.target.mark).toBeGreaterThan(0)
      expect(p.target.mark).toBeLessThanOrEqual(MAX_MARK)
      expect(p.target.range).toBeGreaterThan(1)
      expect(p.target.range).toBeLessThanOrEqual(MAX_RANGE)
    }
  })
})

describe('the bridge puzzle', () => {
  it('starts dark, with nothing working but the diagnostic', () => {
    const p = newPuzzle()
    expect(hasPower(p)).toBe(false)
    expect(run(p, { type: 'scan' }).scanned).toBe(false)
    expect(run(p, { type: 'adjust', field: 'range', delta: 1 }).course).toEqual(
      p.course,
    )
    expect(run(p, { type: 'key', digit: '7' }).code).toBe('')
    expect(run(p, { type: 'diagnose' }).diagnosed).toBe(true)
  })

  it('trips every breaker when a fused conduit is closed', () => {
    // Close two safe breakers first, then a fused one.
    const start = newPuzzle()
    const safe = [0, 1, 2, 3, 4, 5].filter((i) => !start.fused.includes(i))
    const p = run(
      start,
      { type: 'toggle', index: safe[0] },
      { type: 'toggle', index: safe[1] },
    )
    expect(p.trips).toBe(0)
    const fused = p.fused[0]
    const tripped = reduce(p, { type: 'toggle', index: fused })
    expect(tripped.breakers.every((on) => !on)).toBe(true)
    expect(tripped.trips).toBe(1)
  })

  it('restores power with every breaker closed except the fused two', () => {
    const p = powerUp(newPuzzle())
    expect(hasPower(p)).toBe(true)
    // Opening one again cuts it.
    const open = p.breakers.findIndex((on) => on)
    expect(hasPower(reduce(p, { type: 'toggle', index: open }))).toBe(false)
  })

  it('locks on only when the helm matches the TARDIS', () => {
    const p = powerUp(newPuzzle())
    expect(hasLock(p)).toBe(false)
    const locked = dialIn(p)
    expect(hasLock(locked)).toBe(true)
    expect(
      hasLock(reduce(locked, { type: 'adjust', field: 'range', delta: 1 })),
    ).toBe(locked.target.range === MAX_RANGE)
  })

  it('wraps the bearing and holds mark and range in range', () => {
    const p = powerUp(newPuzzle())
    const back = reduce(p, { type: 'adjust', field: 'bearing', delta: -1 })
    expect(back.course.bearing).toBe(345)
    expect(
      reduce(p, { type: 'adjust', field: 'mark', delta: -1 }).course.mark,
    ).toBe(0)
    expect(
      reduce(p, { type: 'adjust', field: 'range', delta: -1 }).course.range,
    ).toBe(1)
  })

  it('lowers the shields only for the registry number', () => {
    const p = powerUp(newPuzzle())
    const wrong = typeCode(p, '12345')
    expect(wrong.shieldsDown).toBe(false)
    expect(wrong.codeWrong).toBe(true)
    expect(wrong.code).toBe('')
    // No more digits than the code has.
    expect(typeCode(p, REGISTRY + '9').shieldsDown).toBe(true)
    expect(typeCode(p, REGISTRY).shieldsDown).toBe(true)
  })

  it('energizes only once power, lock and shields are all done', () => {
    let p = powerUp(newPuzzle())
    p = dialIn(p)
    expect(canEnergize(p)).toBe(false)
    expect(reduce(p, { type: 'energize' }).energized).toBe(false)
    p = typeCode(p, REGISTRY)
    expect(canEnergize(p)).toBe(true)
    p = reduce(p, { type: 'energize' })
    expect(p.energized).toBe(true)
    // Nothing changes once beaming out.
    expect(reduce(p, { type: 'toggle', index: 0 })).toBe(p)
  })
})
