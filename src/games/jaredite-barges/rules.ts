// Jaredite Barges: the barge's health, what hurts it and what mends it.

export const MAX_HEALTH = 100

/** How much health each hazard takes away. Wind only pushes. */
export const DAMAGE = {
  rock: 25,
  rapids: 10,
  turtle: 15,
  stingray: 20,
  whale: 30,
} as const

export type Hazard = keyof typeof DAMAGE

/** How much health a glowing stone gives back. */
export const STONE_HEAL = 25

/** After a hit the barge blinks this long, and nothing can hurt it. */
export const HURT_MS = 1500

export function hurt(health: number, hazard: Hazard): number {
  return Math.max(0, health - DAMAGE[hazard])
}

export function heal(health: number): number {
  return Math.min(MAX_HEALTH, health + STONE_HEAL)
}

/** The health bar is green, then yellow, then red as health runs low. */
export function healthLevel(health: number): 'good' | 'low' | 'critical' {
  if (health > MAX_HEALTH / 2) return 'good'
  if (health > MAX_HEALTH / 4) return 'low'
  return 'critical'
}
