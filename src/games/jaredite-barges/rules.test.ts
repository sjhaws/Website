import { describe, expect, it } from 'vitest'
import {
  DAMAGE,
  heal,
  healthLevel,
  hurt,
  MAX_HEALTH,
  STONE_HEAL,
} from './rules.ts'

describe('health', () => {
  it('takes four rocks to empty', () => {
    let health = MAX_HEALTH
    for (let hit = 1; hit <= 3; hit++) health = hurt(health, 'rock')
    expect(health).toBeGreaterThan(0)
    expect(hurt(health, 'rock')).toBe(0)
  })

  it('never goes below empty or above full', () => {
    expect(hurt(5, 'whale')).toBe(0)
    expect(heal(MAX_HEALTH - 1)).toBe(MAX_HEALTH)
    expect(heal(10)).toBe(10 + STONE_HEAL)
  })

  it('hurts more from bigger hazards', () => {
    expect(DAMAGE.rapids).toBeLessThan(DAMAGE.turtle)
    expect(DAMAGE.turtle).toBeLessThan(DAMAGE.stingray)
    expect(DAMAGE.stingray).toBeLessThan(DAMAGE.rock)
    expect(DAMAGE.rock).toBeLessThan(DAMAGE.whale)
  })

  it('shows green, then yellow, then red', () => {
    expect(healthLevel(MAX_HEALTH)).toBe('good')
    expect(healthLevel(MAX_HEALTH / 2)).toBe('low')
    expect(healthLevel(MAX_HEALTH / 4 + 1)).toBe('low')
    expect(healthLevel(MAX_HEALTH / 4)).toBe('critical')
    expect(healthLevel(0)).toBe('critical')
  })
})
