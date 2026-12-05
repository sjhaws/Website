import {
  ACESFilmicToneMapping,
  AmbientLight,
  BoxGeometry,
  Color,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  HalfFloatType,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  RepeatWrapping,
  RingGeometry,
  Scene,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { starfieldTexture } from '../../about/tardis/textures.ts'
import { adaptiveQuality, precompile } from '../../about/tardis/quality.ts'
import { decor, deg, mesh } from '../../about/tardis/kit.ts'
import { BREAKERS, type StationId } from '../puzzle.ts'
import {
  carpetTexture,
  doorTexture,
  plaqueTexture,
  screenTexture,
  wallTexture,
} from './textures.ts'

// The bridge of a Defiant-class starship, built from plain geometry after a
// cutaway of the set: a compact room with the viewscreen at the front (+z),
// the helm's curved console in the middle, the captain's chair on a round
// platform behind it, a bank of consoles down the left wall, tactical in the
// front-right corner, the situation table on the right and the turbolift at
// the back. Each station is tagged with its StationId for clicking.

export type BridgeView = StationId | 'overview'
/** What the pointer is over. 'room' is empty space while zoomed in on a
 *  station: clicking it steps back out to the overview. */
export type BridgeHover = StationId | 'room'

/** What the room shows of the puzzle's progress. */
export type BridgeState = {
  power: boolean
  breakers: boolean[]
  scanned: boolean
  lock: boolean
  shieldsDown: boolean
  ready: boolean
}

export type BridgeOptions = {
  reducedMotion: boolean
  onHover: (target: BridgeHover | null) => void
  onSelect: (station: StationId) => void
  /** A click or tap on empty space (no station there). */
  onBackground: () => void
  onError: (error: unknown) => void
  onContextLost: () => void
}

export type BridgeHandle = {
  focus: (view: BridgeView) => void
  setInset: (right: number, bottom: number) => void
  setState: (state: BridgeState) => void
  stop: () => void
}

const HEIGHT = 2.9
/** The floor plan, as (x, z) corners going round the room. */
const ROOM: [number, number][] = [
  [-1.8, 4.6],
  [1.8, 4.6],
  [4.0, 2.8],
  [4.6, 0.6],
  [4.6, -2.8],
  [2.6, -4.4],
  [-2.6, -4.4],
  [-4.6, -2.4],
  [-4.6, 0.6],
  [-4.0, 2.8],
]
// Which wall is which (a wall runs from ROOM[i] to ROOM[i + 1]).
const WALL = {
  viewscreen: 0,
  tactical: 1,
  sensors: 3,
  plaque: 4,
  door: 5,
  monitors: 6,
  consoles: 7,
  science: 9,
}

const std = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
  new MeshStandardMaterial(params)

function makeMaterials() {
  return {
    trim: std({ color: 0x8a7b67, metalness: 0.2, roughness: 0.6 }),
    darkTrim: std({ color: 0x4c4a4b, metalness: 0.4, roughness: 0.5 }),
    console: std({ color: 0x9b8c78, metalness: 0.25, roughness: 0.55 }),
    consoleBlue: std({ color: 0x4a5571, metalness: 0.3, roughness: 0.5 }),
    fabric: std({ color: 0x8b8e95, metalness: 0.05, roughness: 0.85 }),
    chrome: std({ color: 0xa8acb2, metalness: 0.8, roughness: 0.45 }),
    black: std({ color: 0x141414, metalness: 0.3, roughness: 0.6 }),
    red: std({ color: 0x8e1f1c, roughness: 0.6 }),
    /** The light strips on the pillars: red on emergency power. */
    strip: std({ color: 0x222222, emissive: 0xffffff, emissiveIntensity: 1.6 }),
    ceilingLight: std({
      color: 0x222222,
      emissive: 0xfff3e0,
      emissiveIntensity: 1.2,
    }),
  }
}
type Materials = ReturnType<typeof makeMaterials>

/** A point along wall i, with the rotation that faces into the room. */
function onWall(i: number, t: number, out = 0) {
  const [ax, az] = ROOM[i]
  const [bx, bz] = ROOM[(i + 1) % ROOM.length]
  const len = Math.hypot(bx - ax, bz - az)
  let nx = -(bz - az) / len
  let nz = (bx - ax) / len
  const mx = ax + (bx - ax) * t
  const mz = az + (bz - az) * t
  // Point the normal at the middle of the room.
  if (nx * -mx + nz * -mz < 0) {
    nx = -nx
    nz = -nz
  }
  return {
    position: new Vector3(mx + nx * out, 0, mz + nz * out),
    rotation: Math.atan2(nx, nz),
    length: len,
  }
}

function placeOnWall(obj: Object3D, i: number, t: number, out = 0) {
  const { position, rotation } = onWall(i, t, out)
  obj.position.copy(position)
  obj.rotation.y = rotation
  return obj
}

// ------------------------------------------------------------ the shell

function buildShell(M: Materials, track: (t: Texture) => void) {
  const g = new Group()
  const outline = (flip: number) =>
    new Shape(ROOM.map(([x, z]) => new Vector2(x, z * flip)))

  const carpet = carpetTexture(6)
  track(carpet)
  const floor = mesh(
    new ShapeGeometry(outline(-1)),
    std({ map: carpet, roughness: 0.95 }),
  )
  floor.rotation.x = -Math.PI / 2
  // Map the carpet in metres, not by the shape's own UVs.
  const uv = floor.geometry.getAttribute('uv')
  const pos = floor.geometry.getAttribute('position')
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, pos.getX(i) / 9, pos.getY(i) / 9)
  }
  g.add(floor)

  const ceiling = mesh(
    new ShapeGeometry(outline(1)),
    std({ color: 0x6f665b, roughness: 0.8 }),
    0,
    HEIGHT,
    0,
  )
  ceiling.rotation.x = Math.PI / 2
  g.add(ceiling)
  // Light panels in the ceiling.
  for (const [x, z, w, d] of [
    [0, 1.6, 2.2, 0.5],
    [0, -1.5, 1.6, 1.6],
    [-3.2, -1, 0.5, 2.4],
    [3.2, -1, 0.5, 2.4],
  ]) {
    g.add(
      decor(
        mesh(new BoxGeometry(w, 0.03, d), M.ceilingLight, x, HEIGHT - 0.02, z),
      ),
    )
  }

  const wallTex = wallTexture(1)
  wallTex.wrapS = RepeatWrapping
  track(wallTex)
  const wallMat = std({ map: wallTex, roughness: 0.7, metalness: 0.1 })
  for (let i = 0; i < ROOM.length; i++) {
    const { length } = onWall(i, 0.5)
    const geo = new PlaneGeometry(length, HEIGHT)
    // Repeat the panels every 1.3 m along the wall.
    const wuv = geo.getAttribute('uv')
    for (let k = 0; k < wuv.count; k++) {
      wuv.setX(k, (wuv.getX(k) * length) / 1.3)
    }
    const wall = mesh(geo, wallMat)
    placeOnWall(wall, i, 0.5)
    wall.position.y = HEIGHT / 2
    g.add(wall)
  }

  // Pillars at the corners, each with a light strip.
  for (let i = 0; i < ROOM.length; i++) {
    const [x, z] = ROOM[i]
    const pillar = new Group()
    pillar.position.set(x * 0.97, 0, z * 0.97)
    pillar.rotation.y = Math.atan2(-x, -z)
    pillar.add(mesh(new BoxGeometry(0.34, HEIGHT, 0.3), M.trim, 0, HEIGHT / 2))
    pillar.add(
      decor(mesh(new BoxGeometry(0.07, 0.9, 0.03), M.strip, 0, 1.85, 0.16)),
    )
    g.add(pillar)
  }
  // A coving round the top of the walls.
  for (let i = 0; i < ROOM.length; i++) {
    const { length } = onWall(i, 0.5)
    const cove = mesh(new BoxGeometry(length, 0.22, 0.3), M.trim)
    placeOnWall(cove, i, 0.5, 0.15)
    cove.position.y = HEIGHT - 0.11
    g.add(cove)
  }
  return g
}

// ----------------------------------------------------------- furniture

// Shared by every chair: padded, rounded cushions on a pedestal.
let chairParts: Record<
  'base' | 'stem' | 'seat' | 'back' | 'pad' | 'arm',
  BufferGeometry
> | null = null

function buildChair(M: Materials) {
  chairParts ??= {
    base: new CylinderGeometry(0.24, 0.3, 0.07, 24),
    stem: new CylinderGeometry(0.06, 0.08, 0.34, 12),
    seat: new RoundedBoxGeometry(0.52, 0.13, 0.5, 3, 0.05),
    back: new RoundedBoxGeometry(0.46, 0.62, 0.12, 3, 0.05),
    pad: new RoundedBoxGeometry(0.36, 0.16, 0.05, 2, 0.02),
    arm: new RoundedBoxGeometry(0.07, 0.08, 0.38, 2, 0.03),
  }
  const p = chairParts
  const c = new Group()
  c.add(mesh(p.base, M.darkTrim, 0, 0.035))
  c.add(mesh(p.stem, M.darkTrim, 0, 0.24))
  c.add(mesh(p.seat, M.fabric, 0, 0.47, 0))
  const back = new Group()
  back.position.set(0, 0.83, -0.24)
  back.rotation.x = -0.14
  back.add(mesh(p.back, M.fabric))
  // Padded rolls across the back, like the bridge's seats.
  for (const y of [-0.17, 0.02, 0.2]) {
    back.add(mesh(p.pad, M.fabric, 0, y, 0.065))
  }
  c.add(back)
  for (const s of [-1, 1]) {
    c.add(mesh(p.arm, M.darkTrim, s * 0.29, 0.62, -0.02))
  }
  return c
}

type Screens = MeshStandardMaterial[]

function screenMaterial(
  seed: number,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const tex = screenTexture(seed)
  track(tex)
  const m = std({
    color: 0x000000,
    emissive: 0xffffff,
    emissiveMap: tex,
    emissiveIntensity: 0.05,
    roughness: 0.3,
  })
  screens.push(m)
  return m
}

/**
 * A console against a wall: a desk with a sloping screen, and screens on the
 * wall above. Local +z faces into the room.
 */
function wallConsole(
  M: Materials,
  width: number,
  seed: number,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = new Group()
  g.add(mesh(new BoxGeometry(width, 0.72, 0.55), M.console, 0, 0.36, 0.3))
  g.add(mesh(new BoxGeometry(width, 0.08, 0.6), M.consoleBlue, 0, 0.12, 0.3))
  const top = mesh(
    new PlaneGeometry(width - 0.12, 0.42),
    screenMaterial(seed, screens, track),
    0,
    0.82,
    0.36,
  )
  top.rotation.x = -1.05
  g.add(top)
  g.add(mesh(new BoxGeometry(width, 0.24, 0.12), M.console, 0, 0.82, 0.12))
  const upper = mesh(
    new PlaneGeometry(width * 0.8, 0.5),
    screenMaterial(seed + 50, screens, track),
    0,
    1.55,
    0.06,
  )
  upper.rotation.x = 0.12
  g.add(upper)
  g.add(
    mesh(new BoxGeometry(width * 0.86, 0.6, 0.05), M.darkTrim, 0, 1.55, 0.02),
  )
  return g
}

/** A seat facing a wall console, at distance d from the wall. */
function seatAt(M: Materials, console: Object3D, d = 0.95) {
  const chair = buildChair(M)
  chair.position.set(0, 0, d)
  chair.rotation.y = Math.PI
  console.add(chair)
}

// ------------------------------------------------------------- stations

function tag<T extends Object3D>(obj: T, id: StationId): T {
  obj.userData.zone = id
  return obj
}

function buildHelm(
  M: Materials,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = tag(new Group(), 'helm')
  g.position.set(0, 0, 1.6)
  // A curved console wrapping round the front of the seat.
  const sweep = 70
  const inner = 0.58
  const outer = 0.92
  const shape = new Shape()
  for (let a = -sweep; a <= sweep; a += 5) {
    const t = deg(a)
    const p = new Vector2(outer * Math.sin(t), -outer * Math.cos(t))
    if (a === -sweep) shape.moveTo(p.x, p.y)
    else shape.lineTo(p.x, p.y)
  }
  for (let a = sweep; a >= -sweep; a -= 5) {
    const t = deg(a)
    shape.lineTo(inner * Math.sin(t), -inner * Math.cos(t))
  }
  const body = new ExtrudeGeometry(shape, { depth: 0.72, bevelEnabled: false })
  body.rotateX(-Math.PI / 2)
  g.add(mesh(body, M.console))
  const kick = new ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false })
  kick.rotateX(-Math.PI / 2)
  g.add(mesh(kick, M.consoleBlue))
  const top = mesh(
    new RingGeometry(inner, outer, 40, 1, deg(-sweep - 90), deg(sweep * 2)),
    screenMaterial(11, screens, track),
    0,
    0.73,
    0,
  )
  top.rotation.x = -Math.PI / 2
  g.add(top)
  // Light strips down the console's two ends.
  for (const s of [-1, 1]) {
    const t = deg(s * sweep)
    const r = (inner + outer) / 2
    const strip = decor(
      mesh(
        new BoxGeometry(0.05, 0.5, 0.05),
        M.strip,
        r * Math.sin(t),
        0.4,
        r * Math.cos(t),
      ),
    )
    g.add(strip)
  }
  g.add(buildChair(M))

  // Stripes on the floor curving round the helm: red, chrome, red.
  for (const [r, mat] of [
    [1.35, M.red],
    [1.46, M.chrome],
    [1.57, M.red],
  ] as const) {
    const ring = decor(
      mesh(
        new RingGeometry(r - 0.035, r + 0.035, 64, 1, deg(-200), deg(220)),
        mat,
        0,
        0.006,
        0,
      ),
    )
    ring.rotation.x = -Math.PI / 2
    g.add(ring)
  }
  return g
}

function buildCaptain(
  M: Materials,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = tag(new Group(), 'captain')
  g.position.set(0, 0, -1.55)
  g.add(mesh(new CylinderGeometry(1.05, 1.1, 0.2, 48), M.console, 0, 0.1))
  const edge = mesh(
    new TorusGeometry(1.08, 0.025, 6, 64),
    M.consoleBlue,
    0,
    0.2,
  )
  edge.rotation.x = Math.PI / 2
  g.add(edge)
  const chair = buildChair(M)
  chair.position.y = 0.2
  chair.scale.setScalar(1.1)
  g.add(chair)

  // Railings with small angled consoles either side of the chair.
  let button: MeshStandardMaterial | null = null
  for (const s of [-1, 1]) {
    const side = new Group()
    side.position.set(s * 0.78, 0.2, 0.05)
    for (const z of [-0.28, 0.28]) {
      side.add(
        mesh(new CylinderGeometry(0.018, 0.018, 0.78, 8), M.chrome, 0, 0.39, z),
      )
    }
    side.add(
      mesh(new CylinderGeometry(0.018, 0.018, 0.56, 8), M.chrome, 0, 0.42, 0),
    )
    side.children[side.children.length - 1].rotation.x = Math.PI / 2
    const panel = new Group()
    panel.position.set(0, 0.82, 0)
    panel.rotation.z = s * 0.35
    panel.add(mesh(new BoxGeometry(0.3, 0.05, 0.62), M.console))
    const screen = mesh(
      new PlaneGeometry(0.24, 0.5),
      screenMaterial(30 + s, screens, track),
      0,
      0.027,
      0,
    )
    screen.rotation.x = -Math.PI / 2
    panel.add(screen)
    if (s === 1) {
      // The transporter's Energize button, dark until everything is ready.
      button = std({
        color: 0x331a00,
        emissive: 0xffa040,
        emissiveIntensity: 0,
      })
      panel.add(
        mesh(new CylinderGeometry(0.05, 0.05, 0.03, 20), button, 0, 0.05, 0.2),
      )
    }
    side.add(panel)
    g.add(side)
  }
  if (!button) throw new Error('No energize button')
  return { group: g, button: button as MeshStandardMaterial }
}

function buildEngineering(
  M: Materials,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = tag(wallConsole(M, 1.3, 21, screens, track), 'engineering')
  placeOnWall(g, WALL.consoles, 0.27)
  seatAt(M, g)
  // Six breaker switches on the desk's front edge, with lights.
  const switches: Group[] = []
  const lamps: MeshStandardMaterial[] = []
  for (let i = 0; i < BREAKERS; i++) {
    const x = -0.45 + i * 0.18
    const lever = new Group()
    lever.position.set(x, 0.74, 0.55)
    lever.add(mesh(new BoxGeometry(0.03, 0.12, 0.03), M.chrome, 0, 0.06, 0))
    lever.add(mesh(new SphereGeometry(0.025, 10, 8), M.red, 0, 0.13, 0))
    g.add(lever)
    switches.push(lever)
    const lamp = std({
      color: 0x111111,
      emissive: 0x40ff70,
      emissiveIntensity: 0,
    })
    g.add(decor(mesh(new SphereGeometry(0.018, 10, 8), lamp, x, 0.74, 0.47)))
    lamps.push(lamp)
  }
  return { group: g, switches, lamps }
}

function buildTactical(
  M: Materials,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = tag(wallConsole(M, 1.5, 41, screens, track), 'tactical')
  placeOnWall(g, WALL.tactical, 0.5)
  seatAt(M, g)
  // The shield indicator: a blue arc over the console while the shields
  // are up.
  const shield = std({
    color: 0x0a0f20,
    emissive: 0x5aa0ff,
    emissiveIntensity: 1.6,
  })
  // A shield icon on the wall screen.
  const icon = decor(
    mesh(
      new RingGeometry(0.15, 0.18, 40, 1, 0, Math.PI),
      shield,
      0,
      1.47,
      0.08,
    ),
  )
  icon.rotation.x = 0.12
  g.add(icon)
  return { group: g, shield }
}

function buildSensors(
  M: Materials,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = tag(new Group(), 'sensors')
  g.position.set(3.35, 0, -1.05)
  g.add(mesh(new BoxGeometry(0.5, 0.74, 1.3), M.console, 0, 0.37, 0))
  g.add(mesh(new BoxGeometry(1.05, 0.08, 1.95), M.console, 0, 0.78, 0))
  const top = mesh(
    new PlaneGeometry(0.85, 1.7),
    screenMaterial(61, screens, track),
    0,
    0.825,
    0,
  )
  top.rotation.x = -Math.PI / 2
  top.rotation.z = Math.PI / 2
  g.add(top)
  for (const z of [-0.5, 0.5]) {
    const chair = buildChair(M)
    chair.position.set(-0.95, 0, z)
    chair.rotation.y = Math.PI / 2
    g.add(chair)
  }
  return g
}

function buildPlaque(M: Materials, track: (t: Texture) => void) {
  const g = tag(new Group(), 'plaque')
  placeOnWall(g, WALL.plaque, 0.62, 0.02)
  const tex = plaqueTexture()
  track(tex)
  g.add(mesh(new BoxGeometry(0.6, 0.42, 0.03), M.darkTrim, 0, 1.45, 0))
  g.add(
    mesh(
      new PlaneGeometry(0.54, 0.36),
      std({ map: tex, metalness: 0.6, roughness: 0.35 }),
      0,
      1.45,
      0.017,
    ),
  )
  return g
}

function buildDecor(
  M: Materials,
  screens: Screens,
  track: (t: Texture) => void,
) {
  const g = new Group()
  // The viewscreen, filled with stars.
  const stars = starfieldTexture()
  track(stars)
  const view = new Group()
  placeOnWall(view, WALL.viewscreen, 0.5, 0.02)
  view.add(mesh(new BoxGeometry(3.2, 1.75, 0.06), M.darkTrim, 0, 1.6, 0))
  const screen = mesh(
    new PlaneGeometry(3.0, 1.55),
    std({ color: 0x000000, emissive: 0xffffff, emissiveMap: stars }),
    0,
    1.6,
    0.035,
  )
  view.add(screen)
  g.add(view)

  // A science station in the front-left corner.
  const science = wallConsole(M, 1.4, 81, screens, track)
  placeOnWall(science, WALL.science, 0.5)
  seatAt(M, science)
  g.add(science)

  // Wall screens on the back-left and right walls.
  for (const [wall, t, seed] of [
    [WALL.monitors, 0.35, 91],
    [WALL.monitors, 0.7, 92],
    [WALL.sensors, 0.3, 93],
    [WALL.sensors, 0.6, 94],
    [WALL.plaque, 0.28, 95],
  ]) {
    const frame = new Group()
    placeOnWall(frame, wall, t, 0.02)
    frame.add(mesh(new BoxGeometry(0.62, 0.42, 0.04), M.darkTrim, 0, 1.75, 0))
    frame.add(
      mesh(
        new PlaneGeometry(0.54, 0.34),
        screenMaterial(seed, screens, track),
        0,
        1.75,
        0.022,
      ),
    )
    g.add(frame)
  }

  // The turbolift door.
  const doorTex = doorTexture()
  track(doorTex)
  const door = new Group()
  placeOnWall(door, WALL.door, 0.5, 0.02)
  door.add(mesh(new BoxGeometry(1.45, 2.45, 0.05), M.darkTrim, 0, 1.22, 0))
  door.add(
    mesh(
      new PlaneGeometry(1.25, 2.3),
      std({ map: doorTex, roughness: 0.6 }),
      0,
      1.16,
      0.03,
    ),
  )
  g.add(door)
  return { group: g, stars }
}

// ------------------------------------------------------------ the views

type Shot = { pos: Vector3; target: Vector3 }
const v = (x: number, y: number, z: number) => new Vector3(x, y, z)

const SHOTS: Record<BridgeView, Shot> = {
  overview: { pos: v(2.6, 2.45, -3.4), target: v(-0.4, 0.9, 1.0) },
  helm: { pos: v(0.9, 1.75, 0.2), target: v(0, 0.7, 1.9) },
  captain: { pos: v(1.9, 1.75, -0.4), target: v(0.6, 0.85, -1.5) },
  ops: { pos: v(-2.9, 2.15, 0.75), target: v(-4.3, 0.95, -0.2) },
  engineering: { pos: v(-2.9, 2.15, -0.7), target: v(-4.3, 0.85, -1.6) },
  tactical: { pos: v(1.6, 1.7, 1.9), target: v(3.0, 1.1, 3.7) },
  sensors: { pos: v(1.7, 2.2, -0.6), target: v(3.35, 0.8, -1.05) },
  plaque: { pos: v(2.55, 1.55, -2.75), target: v(3.36, 1.45, -3.79) },
}

const isTouch = () => window.matchMedia('(pointer: coarse)').matches
const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

// --------------------------------------------------------------- start

export function startBridge(
  container: HTMLElement,
  options: BridgeOptions,
): BridgeHandle {
  const renderer = new WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  })
  try {
    return buildBridge(renderer, container, options)
  } catch (error) {
    renderer.forceContextLoss()
    renderer.dispose()
    renderer.domElement.remove()
    throw error
  }
}

function buildBridge(
  renderer: WebGLRenderer,
  container: HTMLElement,
  options: BridgeOptions,
): BridgeHandle {
  const touch = isTouch()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.25 : 1.75))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'
  container.appendChild(renderer.domElement)

  const textures = new Set<Texture>()
  const track = (t: Texture) => void textures.add(t)

  const scene = new Scene()
  scene.background = new Color(0x050505)
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envMap = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  scene.environment = envMap
  scene.environmentIntensity = 0.25

  const camera = new PerspectiveCamera(60, 1, 0.05, 60)
  camera.position.copy(SHOTS.overview.pos)

  const M = makeMaterials()
  const screens: Screens = []
  scene.add(buildShell(M, track))
  scene.add(buildHelm(M, screens, track))
  const captain = buildCaptain(M, screens, track)
  scene.add(captain.group)
  const engineering = buildEngineering(M, screens, track)
  scene.add(engineering.group)
  const ops = tag(wallConsole(M, 1.3, 13, screens, track), 'ops')
  placeOnWall(ops, WALL.consoles, 0.73)
  seatAt(M, ops)
  scene.add(ops)
  // Ops runs on emergency power: its screens stay lit.
  const opsScreens = new Set(screens.slice(-2))
  const tactical = buildTactical(M, screens, track)
  scene.add(tactical.group)
  scene.add(buildSensors(M, screens, track))
  scene.add(buildPlaque(M, track))
  const decorParts = buildDecor(M, screens, track)
  scene.add(decorParts.group)

  // Lights: dim red emergency lighting until the power comes back.
  const hemi = new HemisphereLight(0xfff2e0, 0x30303a, 0.15)
  scene.add(hemi)
  scene.add(new AmbientLight(0xffffff, 0.05))
  const ceilingLights = [
    v(0, 2.6, 1.4),
    v(0, 2.6, -1.6),
    v(-3.3, 2.5, -0.8),
    v(3.3, 2.5, -1.0),
  ].map((p) => {
    const light = new PointLight(0xfff0dc, 0, 8, 1.2)
    light.position.copy(p)
    scene.add(light)
    return light
  })
  const alarms = [v(-2.6, 2.4, 2.6), v(2.6, 2.4, -2.8)].map((p) => {
    const light = new PointLight(0xff2a1a, 4, 9, 1.2)
    light.position.copy(p)
    scene.add(light)
    return light
  })
  const white = new Color(0xffffff)
  const alarmRed = new Color(0xff3020)

  // Everything a click can land on.
  const pickables: Object3D[] = []
  scene.traverse((obj) => {
    if (obj.userData.decor) return
    if (obj instanceof Mesh) pickables.push(obj)
  })
  const zoneOf = (obj: Object3D | null): StationId | null => {
    for (let o = obj; o; o = o.parent) {
      if (o.userData.zone) return o.userData.zone as StationId
    }
    return null
  }

  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples: touch ? 0 : 4,
    }),
  )
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.5, 0.4, 0.85)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())
  // Slower graphics chips trade sharpness for a steady frame rate.
  const quality = adaptiveQuality(renderer, composer, {
    ratio: renderer.getPixelRatio(),
    samples: touch ? 0 : 4,
  })

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.target.copy(SHOTS.overview.target)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.rotateSpeed = 0.5
  controls.zoomSpeed = 0.6
  controls.minDistance = 0.8
  controls.maxDistance = 5
  controls.minPolarAngle = 0.5
  controls.maxPolarAngle = 2.0
  controls.autoRotateSpeed = 0.35
  controls.update()

  // ---- sizing and the panel inset
  let width = 1
  let height = 1
  const inset = { x: 0, y: 0, tx: 0, ty: 0 }
  const applyView = () => {
    camera.aspect = width / height
    camera.fov = camera.aspect < 1 ? 75 : 60
    if (inset.x || inset.y) {
      camera.setViewOffset(width, height, inset.x, inset.y, width, height)
    } else {
      camera.clearViewOffset()
    }
    camera.updateProjectionMatrix()
  }
  const resize = () => {
    width = Math.max(1, container.clientWidth)
    height = Math.max(1, container.clientHeight)
    renderer.setSize(width, height)
    composer.setSize(width, height)
    applyView()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()

  // ---- camera flights
  let lastInteraction = performance.now()
  let view: BridgeView = 'overview'
  let flight: { from: Shot; to: Shot; t: number } | null = null
  const focus = (next: BridgeView) => {
    view = next
    // What empty space means (step back, or nothing) has changed.
    pointerDirty = true
    const to = SHOTS[next]
    if (next === 'overview') lastInteraction = performance.now()
    if (options.reducedMotion) {
      camera.position.copy(to.pos)
      controls.target.copy(to.target)
      controls.update()
      return
    }
    flight = {
      from: { pos: camera.position.clone(), target: controls.target.clone() },
      to,
      t: 0,
    }
    controls.enabled = false
  }
  const flyStep = (dt: number) => {
    if (!flight) return
    flight.t = Math.min(1, flight.t + dt / 1.4)
    const k = ease(flight.t)
    const { from, to } = flight
    camera.position.lerpVectors(from.pos, to.pos, k)
    // Rise a little mid-flight, over the chairs.
    camera.position.y += Math.sin(Math.PI * k) * 0.35
    controls.target.lerpVectors(from.target, to.target, k)
    camera.lookAt(controls.target)
    if (flight.t >= 1) {
      flight = null
      controls.enabled = true
      controls.update()
    }
  }
  // Keep the camera inside the room, above the chairs and below the ceiling.
  const keepInside = () => {
    const p = camera.position
    const r = Math.hypot(p.x, p.z)
    const maxR = 3.9
    if (r > maxR) {
      p.x *= maxR / r
      p.z *= maxR / r
    }
    p.y = MathUtils.clamp(p.y, 1.1, HEIGHT - 0.25)
  }
  const onControlStart = () => {
    lastInteraction = performance.now()
  }
  controls.addEventListener('start', onControlStart)

  // ---- picking
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  let pointerInside = false
  let pointerDirty = false
  let hovered: BridgeHover | null = null
  const pick = (): StationId | null => {
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(pickables, false)[0]
    return hit ? zoneOf(hit.object) : null
  }
  const setPointer = (event: PointerEvent) => {
    const rect = renderer.domElement.getBoundingClientRect()
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
  }
  let down: { x: number; y: number; time: number } | null = null
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType !== 'mouse') return
    setPointer(event)
    pointerInside = true
    pointerDirty = true
  }
  const onPointerLeave = () => {
    pointerInside = false
    pointerDirty = true
  }
  const onPointerDown = (event: PointerEvent) => {
    down = { x: event.clientX, y: event.clientY, time: performance.now() }
    lastInteraction = performance.now()
  }
  const onPointerUp = (event: PointerEvent) => {
    if (!down) return
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y)
    const quick = performance.now() - down.time < 600
    down = null
    if (moved > 6 || !quick || flight) return
    setPointer(event)
    const target = pick()
    if (target) options.onSelect(target)
    else options.onBackground()
  }
  const canvas = renderer.domElement
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerleave', onPointerLeave)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerup', onPointerUp)

  // ---- the puzzle's state, as shown in the room
  let state: BridgeState = {
    power: false,
    breakers: Array.from({ length: BREAKERS }, () => false),
    scanned: false,
    lock: false,
    shieldsDown: false,
    ready: false,
  }
  // 0 on emergency power, 1 with main power; eases between the two.
  let power = 0
  let stateSet = false

  // ---- loop
  let frame = 0
  let last = performance.now()
  let elapsed = 0
  let running = true
  let contextLost = false
  const tick = (now: number) => {
    if (!running) return
    frame = requestAnimationFrame(tick)
    try {
      step(now)
    } catch (error) {
      running = false
      cancelAnimationFrame(frame)
      options.onError(error)
    }
  }
  const step = (now: number) => {
    quality.sample(now - last)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    elapsed += dt
    const motion = options.reducedMotion ? 0 : 1

    const goal = state.power ? 1 : 0
    power +=
      (goal - power) * Math.min(1, dt * (options.reducedMotion ? 20 : 1.6))
    if (Math.abs(goal - power) < 0.001) power = goal
    // A slow red-alert throb while the power is out.
    const throb = 0.55 + 0.45 * Math.sin(elapsed * 2.4) * (motion || 0.3)
    hemi.intensity = 0.12 + power * 0.4
    for (const light of ceilingLights) light.intensity = power * 4
    for (const light of alarms) light.intensity = (1 - power) * 5 * throb
    M.ceilingLight.emissiveIntensity = 0.05 + power * 1.3
    M.strip.emissive.copy(alarmRed).lerp(white, power)
    M.strip.emissiveIntensity = 0.6 + power * 1.0 + (1 - power) * throb
    for (const m of screens) {
      m.emissiveIntensity = opsScreens.has(m) ? 0.9 : 0.012 + power * 0.95
    }

    // Engineering's breakers follow the panel.
    engineering.switches.forEach((lever, i) => {
      const goalAngle = state.breakers[i] ? -0.5 : 0.5
      lever.rotation.x += (goalAngle - lever.rotation.x) * Math.min(1, dt * 12)
      engineering.lamps[i].emissiveIntensity = state.breakers[i] ? 2 : 0
    })
    // Shields fade out once lowered.
    tactical.shield.emissiveIntensity = state.shieldsDown
      ? 0
      : 0.3 + power * 1.3 * (0.8 + 0.2 * Math.sin(elapsed * 3))
    // Energize glows, then pulses, once everything is ready.
    captain.button.emissiveIntensity = state.ready
      ? 1.5 + 1.2 * Math.sin(elapsed * 5) * (motion || 0.4)
      : 0.1 * power
    // The stars drift past the viewscreen.
    decorParts.stars.offset.x += dt * 0.004 * motion

    // Ease the view towards the panel inset.
    if (inset.x !== inset.tx || inset.y !== inset.ty) {
      const k = options.reducedMotion ? 1 : Math.min(1, dt * 6)
      inset.x += (inset.tx - inset.x) * k
      inset.y += (inset.ty - inset.y) * k
      if (Math.abs(inset.tx - inset.x) < 0.5) inset.x = inset.tx
      if (Math.abs(inset.ty - inset.y) < 0.5) inset.y = inset.ty
      applyView()
    }

    if (flight) {
      flyStep(dt)
    } else {
      controls.autoRotate =
        view === 'overview' &&
        !options.reducedMotion &&
        now - lastInteraction > 6000
      controls.update(dt)
      keepInside()
    }

    if (pointerDirty && !flight) {
      pointerDirty = false
      const next = pointerInside
        ? (pick() ?? (view === 'overview' ? null : 'room'))
        : null
      if (next !== hovered) {
        hovered = next
        canvas.style.cursor =
          next === 'room' ? 'zoom-out' : next ? 'pointer' : ''
        options.onHover(next)
      }
    }
    composer.render()
  }
  precompile(renderer, composer, scene, camera)
  frame = requestAnimationFrame(tick)

  const onContextLost = (event: Event) => {
    event.preventDefault()
    contextLost = true
    running = false
    cancelAnimationFrame(frame)
    options.onContextLost()
  }
  canvas.addEventListener('webglcontextlost', onContextLost)

  return {
    focus,
    setInset(right, bottom) {
      inset.tx = right / 2
      inset.ty = bottom / 2
    },
    setState(next) {
      // The first state arrives as the room starts: show it straight away,
      // rather than fading the lights up as if the power had just come on.
      if (!stateSet) power = next.power ? 1 : 0
      stateSet = true
      state = next
    },
    stop() {
      running = false
      cancelAnimationFrame(frame)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      observer.disconnect()
      controls.removeEventListener('start', onControlStart)
      controls.dispose()
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerleave', onPointerLeave)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointerup', onPointerUp)
      const geometries = new Set<BufferGeometry>()
      const materials = new Set<Material>()
      scene.traverse((obj) => {
        if (obj instanceof Mesh) {
          geometries.add(obj.geometry)
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material]
          for (const m of mats) materials.add(m)
        }
      })
      for (const g of geometries) g.dispose()
      chairParts = null
      for (const m of materials) m.dispose()
      for (const t of textures) t.dispose()
      envMap.dispose()
      pmrem.dispose()
      bloom.dispose()
      composer.dispose()
      if (!contextLost) renderer.forceContextLoss()
      renderer.dispose()
      canvas.remove()
    },
  }
}
