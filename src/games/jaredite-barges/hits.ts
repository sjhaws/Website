// Jaredite Barges: what counts as touching. The barge is long and narrow, so
// it's a capsule (a line from stern to bow, thickened), which turns as the
// barge does. Rocks, stones and small creatures are circles, the whale a row
// of circles, and rapids ellipses.

/** Half the barge's length, end to end of its line, and how thick it is. */
export const BARGE_HALF_LENGTH = 84
export const BARGE_RADIUS = 30

export interface Capsule {
  ax: number
  ay: number
  bx: number
  by: number
  radius: number
}

export function bargeCapsule(x: number, y: number, angle: number): Capsule {
  const dx = Math.cos(angle) * BARGE_HALF_LENGTH
  const dy = Math.sin(angle) * BARGE_HALF_LENGTH
  return {
    ax: x - dx,
    ay: y - dy,
    bx: x + dx,
    by: y + dy,
    radius: BARGE_RADIUS,
  }
}

/** How far the point x, y is from the capsule's middle line. */
function distanceToLine(capsule: Capsule, x: number, y: number): number {
  const { ax, ay, bx, by } = capsule
  const lx = bx - ax
  const ly = by - ay
  const lengthSquared = lx * lx + ly * ly
  const t =
    lengthSquared === 0
      ? 0
      : Math.min(
          Math.max(((x - ax) * lx + (y - ay) * ly) / lengthSquared, 0),
          1,
        )
  return Math.hypot(x - (ax + t * lx), y - (ay + t * ly))
}

export function touchesCircle(
  capsule: Capsule,
  x: number,
  y: number,
  radius: number,
): boolean {
  return distanceToLine(capsule, x, y) < capsule.radius + radius
}

export function insideEllipse(
  x: number,
  y: number,
  cx: number,
  cy: number,
  width: number,
  height: number,
): boolean {
  const dx = (x - cx) / (width / 2)
  const dy = (y - cy) / (height / 2)
  return dx * dx + dy * dy <= 1
}
