// Touch steering for Jaredite Barges: a joystick that appears wherever a
// finger lands, anywhere in the game's box, in the spirit of I, Nephi's slide
// controls (../i-nephi/touchControls.ts).
//
// - The first finger down steers. Sliding it away from where it landed
//   steers that way, harder the farther it goes, up to full speed at RADIUS.
// - Past RADIUS the joystick's base follows the finger, so turning around
//   never takes a long slide back.
// - Other fingers do nothing, but if the steering finger lifts while another
//   is down, that one takes over from where it is.
//
// Distances are in CSS pixels, as pointer events give them.

export const RADIUS = 48
/** Closer than this to the base, the barge just drifts. */
export const DEAD_ZONE = 6

export interface Point {
  x: number
  y: number
}

export class Joystick {
  /** Where the joystick's base is, or null while no finger is down. */
  base: Point | null = null
  /** Where the steering finger is. */
  knob: Point | null = null
  /** Steering, each from -1 to 1, together never more than 1. */
  x = 0
  y = 0
  private id: number | null = null
  /** Other fingers that are down, by pointer id, and where they are. */
  private others = new Map<number, Point>()

  /**
   * A finger touches down. While `paused` (say, as a level ends) the finger
   * is ignored until it lifts.
   */
  down(id: number, x: number, y: number, paused = false) {
    if (paused) return
    if (this.id === null) {
      this.steer(id, { x, y })
    } else {
      this.others.set(id, { x, y })
    }
  }

  move(id: number, x: number, y: number) {
    if (this.others.has(id)) {
      this.others.set(id, { x, y })
    }
    if (id !== this.id || !this.base) return
    let dx = x - this.base.x
    let dy = y - this.base.y
    const distance = Math.hypot(dx, dy)
    if (distance > RADIUS) {
      // Drag the base along behind the finger.
      this.base = {
        x: x - (dx / distance) * RADIUS,
        y: y - (dy / distance) * RADIUS,
      }
      dx = x - this.base.x
      dy = y - this.base.y
    }
    this.knob = { x, y }
    if (distance < DEAD_ZONE) {
      this.x = 0
      this.y = 0
    } else {
      this.x = dx / RADIUS
      this.y = dy / RADIUS
    }
  }

  /** A finger lifts, or the browser takes it for a gesture of its own. */
  up(id: number) {
    this.others.delete(id)
    if (id !== this.id) return
    this.id = null
    this.base = null
    this.knob = null
    this.x = 0
    this.y = 0
    const [next] = this.others
    if (next) {
      const [nextId, point] = next
      this.others.delete(nextId)
      this.steer(nextId, point)
    }
  }

  /** Let go of every finger, say when the game stops listening. */
  reset() {
    this.others.clear()
    if (this.id !== null) this.up(this.id)
  }

  private steer(id: number, point: Point) {
    this.id = id
    this.base = point
    this.knob = point
    this.x = 0
    this.y = 0
  }
}
