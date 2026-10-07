import { describe, expect, it } from 'vitest'
import { DEAD_ZONE, Joystick, RADIUS } from './steering.ts'

const FINGER = 1
const THUMB = 2

describe('the joystick', () => {
  it('appears where the finger lands, steering nowhere', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    expect(stick.base).toEqual({ x: 100, y: 300 })
    expect([stick.x, stick.y]).toEqual([0, 0])
  })

  it('drifts until the finger slides past the dead zone', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    stick.move(FINGER, 100 + DEAD_ZONE - 1, 300)
    expect(stick.x).toBe(0)
    stick.move(FINGER, 100 + RADIUS / 2, 300)
    expect(stick.x).toBeCloseTo(0.5)
  })

  it('steers in any direction, never past full', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    stick.move(FINGER, 100, 300 - RADIUS)
    expect([stick.x, stick.y]).toEqual([0, -1])
    stick.move(FINGER, 100 - 400, 300 + 400)
    expect(Math.hypot(stick.x, stick.y)).toBeCloseTo(1)
    expect(stick.x).toBeCloseTo(-Math.SQRT1_2)
    expect(stick.y).toBeCloseTo(Math.SQRT1_2)
  })

  it('turns around after a short slide back, however far the finger went', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    stick.move(FINGER, 500, 300)
    expect(stick.x).toBe(1)
    stick.move(FINGER, 500 - RADIUS, 300)
    expect(stick.x).toBe(0)
    stick.move(FINGER, 500 - RADIUS * 2, 300)
    expect(stick.x).toBe(-1)
  })

  it('lets go when the finger lifts', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    stick.move(FINGER, 200, 300)
    stick.up(FINGER)
    expect(stick.base).toBeNull()
    expect([stick.x, stick.y]).toEqual([0, 0])
  })

  it('ignores a second finger, which takes over when the first lifts', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    stick.down(THUMB, 700, 300)
    expect(stick.base).toEqual({ x: 100, y: 300 })
    stick.move(THUMB, 720, 310)
    stick.up(FINGER)
    expect(stick.base).toEqual({ x: 720, y: 310 })
    stick.move(THUMB, 720, 310 + RADIUS)
    expect(stick.y).toBe(1)
  })

  it('ignores a finger that lands while paused', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300, true)
    stick.move(FINGER, 200, 300)
    expect(stick.base).toBeNull()
    expect(stick.x).toBe(0)
  })

  it('lets go of everything on reset', () => {
    const stick = new Joystick()
    stick.down(FINGER, 100, 300)
    stick.down(THUMB, 700, 300)
    stick.reset()
    expect(stick.base).toBeNull()
    stick.move(THUMB, 760, 300)
    expect(stick.x).toBe(0)
  })
})
