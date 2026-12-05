// The Defiant bridge puzzle, as plain state and rules (no 3D, no React), so it
// can be tested on its own. The ship is dark when the TARDIS lands on its
// bridge; the visitor gets its systems back one station at a time until the
// transporter can beam them back:
//
//   Ops         runs a diagnostic (on emergency power): two EPS conduits
//               are fused.
//   Engineering six breakers: close every one except the fused two. A fused
//               one overloads and trips them all.        → main power
//   Sensors     the situation table finds the TARDIS: bearing, mark, range.
//   Helm        dial those in.                            → transporter lock
//   Plaque      the dedication plaque shows the ship's registry number.
//   Tactical    the registry is the command code.         → shields down
//   Captain     the chair's armrest: Energize!            → back to the TARDIS

export type StationId =
  'ops' | 'engineering' | 'sensors' | 'helm' | 'plaque' | 'tactical' | 'captain'

export const BREAKERS = 6
/** The command code: the ship's registry, NX-74205. */
export const REGISTRY = '74205'
export const BEARING_STEP = 15
export const MARK_STEP = 5
export const MAX_MARK = 85
export const MAX_RANGE = 9

export type Coordinates = { bearing: number; mark: number; range: number }

export type Puzzle = {
  /** The two fused conduits (0-based breaker numbers), lowest first. */
  fused: [number, number]
  /** Where the TARDIS is. */
  target: Coordinates
  diagnosed: boolean
  breakers: boolean[]
  /** How many times the breakers have tripped. */
  trips: number
  scanned: boolean
  course: Coordinates
  code: string
  /** The last code entered was wrong. */
  codeWrong: boolean
  shieldsDown: boolean
  energized: boolean
}

export type Action =
  | { type: 'diagnose' }
  | { type: 'toggle'; index: number }
  | { type: 'scan' }
  | { type: 'adjust'; field: keyof Coordinates; delta: 1 | -1 }
  | { type: 'key'; digit: string }
  | { type: 'clear' }
  | { type: 'enter' }
  | { type: 'energize' }

/** A new puzzle: the fused conduits and the TARDIS's position change each time. */
export function newPuzzle(rand: () => number = Math.random): Puzzle {
  const pick = (n: number) => Math.floor(rand() * n)
  const a = pick(BREAKERS)
  let b = pick(BREAKERS - 1)
  if (b >= a) b++
  // Never where the helm starts (bearing 0, mark 0, range 1).
  const target: Coordinates = {
    bearing: (1 + pick(360 / BEARING_STEP - 1)) * BEARING_STEP,
    mark: (1 + pick(MAX_MARK / MARK_STEP)) * MARK_STEP,
    range: 2 + pick(MAX_RANGE - 1),
  }
  return {
    fused: [Math.min(a, b), Math.max(a, b)],
    target,
    diagnosed: false,
    breakers: Array.from({ length: BREAKERS }, () => false),
    trips: 0,
    scanned: false,
    course: { bearing: 0, mark: 0, range: 1 },
    code: '',
    codeWrong: false,
    shieldsDown: false,
    energized: false,
  }
}

/** Main power is on when every breaker but the fused two is closed. */
export function hasPower(p: Puzzle): boolean {
  return p.breakers.every((on, i) => on === !p.fused.includes(i))
}

/** The helm is locked on to the TARDIS. */
export function hasLock(p: Puzzle): boolean {
  const { course, target } = p
  return (
    hasPower(p) &&
    course.bearing === target.bearing &&
    course.mark === target.mark &&
    course.range === target.range
  )
}

/** Everything the transporter needs: Energize lights up. */
export function canEnergize(p: Puzzle): boolean {
  return hasLock(p) && p.shieldsDown
}

function adjusted(c: Coordinates, field: keyof Coordinates, delta: 1 | -1) {
  const next = { ...c }
  if (field === 'bearing') {
    next.bearing = (c.bearing + delta * BEARING_STEP + 360) % 360
  } else if (field === 'mark') {
    next.mark = Math.min(MAX_MARK, Math.max(0, c.mark + delta * MARK_STEP))
  } else {
    next.range = Math.min(MAX_RANGE, Math.max(1, c.range + delta))
  }
  return next
}

export function reduce(p: Puzzle, action: Action): Puzzle {
  if (p.energized) return p
  switch (action.type) {
    case 'diagnose':
      return { ...p, diagnosed: true }
    case 'toggle': {
      const { index } = action
      if (index < 0 || index >= BREAKERS) return p
      const closing = !p.breakers[index]
      if (closing && p.fused.includes(index)) {
        // Overload: every breaker trips open.
        return {
          ...p,
          breakers: p.breakers.map(() => false),
          trips: p.trips + 1,
        }
      }
      const breakers = p.breakers.slice()
      breakers[index] = closing
      return { ...p, breakers }
    }
    case 'scan':
      return hasPower(p) ? { ...p, scanned: true } : p
    case 'adjust':
      if (!hasPower(p)) return p
      return { ...p, course: adjusted(p.course, action.field, action.delta) }
    case 'key':
      if (!hasPower(p) || p.shieldsDown) return p
      if (!/^[0-9]$/.test(action.digit) || p.code.length >= REGISTRY.length) {
        return p
      }
      return { ...p, code: p.code + action.digit, codeWrong: false }
    case 'clear':
      return { ...p, code: '', codeWrong: false }
    case 'enter':
      if (!hasPower(p) || p.shieldsDown) return p
      return p.code === REGISTRY
        ? { ...p, shieldsDown: true, code: '', codeWrong: false }
        : { ...p, code: '', codeWrong: true }
    case 'energize':
      return canEnergize(p) ? { ...p, energized: true } : p
  }
}

/** Three-digit bearings and marks, as a ship's officer would read them. */
export const pad3 = (n: number) => String(n).padStart(3, '0')
