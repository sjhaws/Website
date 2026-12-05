import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  Float32BufferAttribute,
  Group,
  MeshStandardMaterial,
  PlaneGeometry,
  SplineCurve,
  TubeGeometry,
  Vector2,
  Vector3,
  type Texture,
} from 'three'
import {
  decor,
  deg,
  faceCentre,
  mesh,
  polar,
  ROOM_R,
  type Materials,
} from './kit.ts'
import { apteraTextures, hazardTexture, hexWallTexture } from './textures.ts'

// An open garage set into the wall at 315°, between the coat stand and the
// piano, with an Aptera parked inside: a three-wheeled solar electric car
// with its front wheels in pods beside a teardrop body.

/** Where the garage opens in the wall, and how big the opening is. */
export const GARAGE_ANGLE = 315
export const GARAGE_HALF_ANGLE = 11
export const GARAGE_DOOR_H = 3
/** The opening's straight edge, from the middle of the room. */
const MOUTH = ROOM_R * Math.cos(deg(GARAGE_HALF_ANGLE))
const WIDTH = 2 * ROOM_R * Math.sin(deg(GARAGE_HALF_ANGLE))
const DEPTH = 5.6

/** Where the Aptera's middle sits, in the room. */
export const APTERA_AT = polar(MOUTH + 2.9, GARAGE_ANGLE, 0)

type Track = (t: Texture) => void

const std = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
  new MeshStandardMaterial(params)

export function buildGarage(M: Materials, track: Track) {
  const g = new Group()
  g.userData.zone = 'garage'
  // The opening's straight edge is local z = 0; the garage runs back to -z.
  g.position.copy(polar(MOUTH, GARAGE_ANGLE, 0))
  faceCentre(g, GARAGE_ANGLE)

  // The alcove: concrete floor, panelled walls, a low ceiling.
  const floor = mesh(
    new PlaneGeometry(WIDTH, DEPTH),
    std({ color: 0x5d5953, roughness: 0.85, metalness: 0.05 }),
    0,
    0.004,
    -DEPTH / 2,
  )
  floor.rotation.x = -Math.PI / 2
  g.add(floor)
  const wallTex = hexWallTexture(10, 2.6)
  track(wallTex)
  const wallMat = std({ map: wallTex, metalness: 0.5, roughness: 0.55 })
  for (const s of [-1, 1]) {
    const side = mesh(
      new PlaneGeometry(DEPTH, GARAGE_DOOR_H),
      wallMat,
      (s * WIDTH) / 2,
      GARAGE_DOOR_H / 2,
      -DEPTH / 2,
    )
    side.rotation.y = (-s * Math.PI) / 2
    g.add(side)
  }
  g.add(
    mesh(
      new PlaneGeometry(WIDTH, GARAGE_DOOR_H),
      wallMat,
      0,
      GARAGE_DOOR_H / 2,
      -DEPTH,
    ),
  )
  const ceiling = mesh(
    new PlaneGeometry(WIDTH, DEPTH + 0.3),
    std({ color: 0x1c1915, metalness: 0.4, roughness: 0.7 }),
    0,
    GARAGE_DOOR_H,
    -DEPTH / 2 + 0.15,
  )
  ceiling.rotation.x = Math.PI / 2
  g.add(ceiling)

  // Two long LED strips, lighting the car from above.
  for (const x of [-0.8, 0.8]) {
    g.add(
      decor(
        mesh(
          new BoxGeometry(0.08, 0.04, DEPTH - 1.4),
          M.coolGlow,
          x,
          GARAGE_DOOR_H - 0.03,
          -DEPTH / 2 - 0.2,
        ),
      ),
    )
  }

  // The frame round the opening, with the door rolled up at the top.
  const frame = M.darkMetal
  for (const s of [-1, 1]) {
    g.add(
      mesh(
        new BoxGeometry(0.18, GARAGE_DOOR_H, 0.3),
        frame,
        s * (WIDTH / 2 - 0.05),
        GARAGE_DOOR_H / 2,
        0,
      ),
    )
    g.add(
      mesh(
        new BoxGeometry(0.03, GARAGE_DOOR_H - 0.1, 0.03),
        M.copper,
        s * (WIDTH / 2 - 0.15),
        (GARAGE_DOOR_H - 0.1) / 2,
        0.16,
      ),
    )
  }
  g.add(
    mesh(new BoxGeometry(WIDTH, 0.22, 0.3), frame, 0, GARAGE_DOOR_H - 0.11, 0),
  )
  const drum = mesh(
    new CylinderGeometry(0.17, 0.17, WIDTH - 0.4, 24),
    std({ color: 0x5b5e62, metalness: 0.7, roughness: 0.5 }),
    0,
    GARAGE_DOOR_H - 0.32,
    -0.4,
  )
  drum.rotation.z = Math.PI / 2
  g.add(drum)
  // The door's bottom edge, peeking out of the roll, with a pull rope.
  g.add(
    mesh(
      new BoxGeometry(WIDTH - 0.4, 0.06, 0.05),
      M.darkMetal,
      0,
      GARAGE_DOOR_H - 0.64,
      -0.14,
    ),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.008, 0.008, 0.5, 6),
      std({ color: 0xd8c9a0, roughness: 0.9 }),
      0.6,
      GARAGE_DOOR_H - 0.92,
      -0.14,
    ),
  )

  // Hazard stripes along the threshold.
  const stripes = hazardTexture()
  track(stripes)
  const sill = mesh(
    new PlaneGeometry(WIDTH - 0.36, 0.2),
    std({ map: stripes, roughness: 0.7 }),
    0,
    0.008,
    -0.06,
  )
  sill.rotation.x = -Math.PI / 2
  g.add(sill)

  // A wall charger, its light glowing green, plugged into the car.
  const charger = new Group()
  charger.position.set(WIDTH / 2 - 0.06, 1.25, -2.6)
  charger.rotation.y = -Math.PI / 2
  charger.add(
    mesh(
      new BoxGeometry(0.34, 0.46, 0.12),
      std({ color: 0x2b2f34, metalness: 0.5, roughness: 0.4 }),
    ),
  )
  charger.add(
    decor(
      mesh(
        new BoxGeometry(0.16, 0.03, 0.01),
        std({ color: 0x0a2a10, emissive: 0x38ff6a, emissiveIntensity: 2.5 }),
        0,
        0.12,
        0.065,
      ),
    ),
  )
  charger.add(mesh(new BoxGeometry(0.08, 0.14, 0.08), M.black, 0, -0.1, 0.09))
  g.add(charger)
  const cable = new CatmullRomCurve3([
    new Vector3(WIDTH / 2 - 0.15, 1.12, -2.6),
    new Vector3(WIDTH / 2 - 0.3, 0.3, -2.7),
    new Vector3(WIDTH / 2 - 0.7, 0.05, -2.9),
    new Vector3(0.95, 0.15, -3.3),
    new Vector3(0.72, 0.62, -3.55),
  ])
  g.add(mesh(new TubeGeometry(cable, 40, 0.018, 6), M.black))

  // The car, parked nose out and turned a little to show its side.
  const car = buildAptera(track)
  car.position.set(0.1, 0, -2.9)
  car.rotation.y = deg(-16)
  g.add(car)
  return g
}

// ------------------------------------------------------------------ the car

/** A smooth curve through keyframes [t, value], read back by t. */
function profile(keys: [number, number][]) {
  const curve = new SplineCurve(keys.map(([t, v]) => new Vector2(t, v)))
  const pts = curve.getPoints(400)
  return (t: number) => {
    let i = 1
    while (i < pts.length - 1 && pts[i].x < t) i++
    const a = pts[i - 1]
    const b = pts[i]
    const k = b.x === a.x ? 0 : (t - a.x) / (b.x - a.x)
    return a.y + (b.y - a.y) * Math.min(1, Math.max(0, k))
  }
}

type Streamline = {
  length: number
  /** Height of the top, the bottom and the half width, nose (0) to tail (1). */
  top: (t: number) => number
  bottom: (t: number) => number
  half: (t: number) => number
  /** How far back from each end the rounding reaches. */
  noseRound: number
  tailRound: number
  /** Squareness of the cross-section: 2 is an ellipse. */
  square?: number
}

/**
 * A closed, streamlined body along z, nose at +length/2. Its cross-sections
 * run from the bottom middle round over the top (u = 0.5) and back.
 */
function streamlined(s: Streamline, rings = 72, around = 64) {
  const p = s.square ?? 2.6
  const pos: number[] = []
  const uv: number[] = []
  const index: number[] = []
  const shape = (c: number) => Math.sign(c) * Math.abs(c) ** (2 / p)
  for (let i = 0; i <= rings; i++) {
    // Rings bunch up at the ends, where the body curves most.
    const t = (1 - Math.cos((Math.PI * i) / rings)) / 2
    const nose = Math.min(1, t / s.noseRound)
    const tail = Math.min(1, (1 - t) / s.tailRound)
    const f = Math.sqrt(1 - (1 - nose) ** 2) * Math.sqrt(1 - (1 - tail) ** 2)
    const top = s.top(t)
    const bottom = s.bottom(t)
    const mid = (top + bottom) / 2
    const z = s.length / 2 - t * s.length
    for (let j = 0; j <= around; j++) {
      const phi = -Math.PI + (2 * Math.PI * j) / around
      const sx = shape(Math.sin(phi))
      const cy = shape(Math.cos(phi))
      const h = cy > 0 ? top - mid : mid - bottom
      pos.push(s.half(t) * f * sx, mid + h * f * cy, z)
      uv.push(j / around, 1 - t)
    }
  }
  const row = around + 1
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * row + j
      index.push(a, a + 1, a + row, a + 1, a + row + 1, a + row)
    }
  }
  const geo = new BufferGeometry()
  geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

const CAR_LENGTH = 4.4

function buildAptera(track: Track) {
  const car = new Group()
  const { map, glow } = apteraTextures()
  track(map)
  track(glow)
  const body = std({
    map,
    emissiveMap: glow,
    emissive: 0xffffff,
    emissiveIntensity: 2.2,
    metalness: 0.3,
    roughness: 0.38,
  })
  // Side profile: a blunt nose, a high roof, and a long tail that tapers to
  // the single rear wheel.
  car.add(
    mesh(
      streamlined({
        length: CAR_LENGTH,
        top: profile([
          [0, 0.7],
          [0.12, 0.84],
          [0.22, 0.95],
          [0.42, 1.42],
          [0.56, 1.38],
          [0.75, 1.06],
          [0.92, 0.76],
          [1, 0.66],
        ]),
        bottom: profile([
          [0, 0.32],
          [0.1, 0.25],
          [0.25, 0.23],
          [0.68, 0.23],
          [0.86, 0.33],
          [1, 0.48],
        ]),
        half: profile([
          [0, 0.56],
          [0.15, 0.64],
          [0.38, 0.7],
          [0.55, 0.67],
          [0.72, 0.5],
          [0.9, 0.23],
          [1, 0.13],
        ]),
        noseRound: 0.075,
        tailRound: 0.035,
      }),
      body,
    ),
  )

  const pearl = std({ color: 0xe8ebee, metalness: 0.3, roughness: 0.38 })
  const tyre = std({ color: 0x151515, roughness: 0.85 })
  const hub = std({ color: 0xd9dcdf, metalness: 0.6, roughness: 0.3 })
  const wheel = (x: number, z: number, r: number) => {
    const w = new Group()
    w.position.set(x, r, z)
    const t = mesh(new CylinderGeometry(r, r, 0.2, 28), tyre)
    t.rotation.z = Math.PI / 2
    w.add(t)
    // Smooth aero covers on both faces.
    for (const s of [-1, 1]) {
      const cover = mesh(
        new CylinderGeometry(r * 0.72, r * 0.72, 0.02, 28),
        hub,
      )
      cover.rotation.z = Math.PI / 2
      cover.position.x = s * 0.1
      w.add(cover)
    }
    return w
  }

  // The front wheels, each in its own pod on an arm beside the body.
  const axle = CAR_LENGTH / 2 - 1.05
  const podGeo = streamlined(
    {
      length: 1.35,
      top: profile([
        [0, 0.56],
        [0.3, 0.74],
        [0.65, 0.68],
        [1, 0.5],
      ]),
      bottom: profile([
        [0, 0.36],
        [0.5, 0.3],
        [1, 0.42],
      ]),
      half: profile([
        [0, 0.13],
        [0.3, 0.135],
        [1, 0.05],
      ]),
      noseRound: 0.25,
      tailRound: 0.4,
      square: 2.2,
    },
    40,
    32,
  )
  for (const s of [-1, 1]) {
    const x = s * 1.0
    car.add(wheel(x, axle, 0.33))
    car.add(mesh(podGeo, pearl, x, 0, axle - 0.12))
    const arm = mesh(
      new BoxGeometry(0.36, 0.06, 0.42),
      pearl,
      s * 0.74,
      0.55,
      axle,
    )
    arm.rotation.z = s * -0.12
    car.add(arm)
  }
  // The rear wheel, mostly hidden inside the tail.
  car.add(wheel(0, -CAR_LENGTH / 2 + 1.05, 0.31))
  return car
}
