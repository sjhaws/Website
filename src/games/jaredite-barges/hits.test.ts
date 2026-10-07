import { describe, expect, it } from 'vitest'
import {
  BARGE_HALF_LENGTH,
  BARGE_RADIUS,
  bargeCapsule,
  insideEllipse,
  touchesCircle,
} from './hits.ts'

describe('the barge', () => {
  const barge = bargeCapsule(500, 300, 0)
  const bow = 500 + BARGE_HALF_LENGTH + BARGE_RADIUS

  it('touches a rock at its bow, its stern and its sides', () => {
    expect(touchesCircle(barge, bow + 9, 300, 10)).toBe(true)
    expect(touchesCircle(barge, 1000 - bow - 9, 300, 10)).toBe(true)
    expect(touchesCircle(barge, 560, 300 + BARGE_RADIUS + 9, 10)).toBe(true)
  })

  it('misses a rock just beyond them', () => {
    expect(touchesCircle(barge, bow + 11, 300, 10)).toBe(false)
    expect(touchesCircle(barge, 560, 300 - BARGE_RADIUS - 11, 10)).toBe(false)
  })

  it('turns as it steers', () => {
    const up = bargeCapsule(500, 300, -Math.PI / 2)
    expect(touchesCircle(up, 500, 300 - BARGE_HALF_LENGTH - 20, 10)).toBe(true)
    expect(touchesCircle(up, bow + 9, 300, 10)).toBe(false)
  })
})

describe('rapids', () => {
  it('are ellipses', () => {
    expect(insideEllipse(100, 50, 100, 50, 200, 80)).toBe(true)
    expect(insideEllipse(199, 50, 100, 50, 200, 80)).toBe(true)
    expect(insideEllipse(100, 89, 100, 50, 200, 80)).toBe(true)
    expect(insideEllipse(190, 85, 100, 50, 200, 80)).toBe(false)
  })
})
