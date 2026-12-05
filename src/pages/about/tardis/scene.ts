import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  BackSide,
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  PointLight,
  Raycaster,
  RepeatWrapping,
  SRGBColorSpace,
  RingGeometry,
  Scene,
  Shape,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  TextureLoader,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  HalfFloatType,
  type BufferGeometry,
  type Material,
  type Texture,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { adaptiveQuality, precompile } from './quality.ts'
import couplePhoto from '../assets/profile.jpg'
import {
  DECK_TOP,
  GALLERY_Y,
  PLATFORM_Y,
  ROOM_R,
  WALL_H,
  decor,
  deg,
  faceCentre,
  makeMaterials,
  mesh,
  polar,
  seeded,
  type Materials,
} from './kit.ts'
import type { SpotId, ZoneId } from '../content.tsx'
import {
  APTERA_AT,
  buildGarage,
  GARAGE_ANGLE,
  GARAGE_DOOR_H,
  GARAGE_HALF_ANGLE,
} from './garage.ts'
import { buildProps } from './props.ts'
import {
  beaconTexture,
  chalkboardTexture,
  consolePanelTexture,
  doorTexture,
  floorTexture,
  glowTexture,
  hexWallTexture,
  photoTexture,
  retroScreenTexture,
  scannerTexture,
  starfieldTexture,
} from './textures.ts'

// The console room, built from plain geometry. Angles are in degrees around
// the room: 0° is the doors, and the room is laid out clockwise from above:
//   0° doors · 90° armchair corner · 135° sideboard · 180° library (gallery)
//   225° stairs · 270° chalkboard · 300° coat stand · 315° garage
// Personality props fill the gaps; see props.ts.

export type SceneTarget = SpotId | 'lever' | 'arcadeStart' | 'exit'
export type View = SpotId | 'overview' | 'exit'
/** What the pointer is over. 'room' is empty space while zoomed in on a
 *  spot: clicking it steps back out to the turning view. */
export type HoverTarget = SceneTarget | 'room'

export type TardisOptions = {
  reducedMotion: boolean
  onHover: (target: HoverTarget | null) => void
  onSelect: (target: SceneTarget) => void
  /** A click or tap on empty space (nothing to select there). */
  onBackground: () => void
  /** A frame failed to draw: the room has stopped. */
  onError: (error: unknown) => void
  /** The browser took the GPU context away (common on phones): restart. */
  onContextLost: () => void
}

export type TardisHandle = {
  focus: (view: View) => void
  /** Pixels of the canvas covered by the info panel, so the view can shift. */
  setInset: (right: number, bottom: number) => void
  takeOff: () => void
  stop: () => void
}

const ease = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

// ---------------------------------------------------------------- the room

function buildShell(M: Materials) {
  const g = new Group()

  const floorMat = new MeshStandardMaterial({
    map: floorTexture(ROOM_R * 2),
    metalness: 0.6,
    roughness: 0.55,
  })
  const floor = mesh(new CircleGeometry(ROOM_R, 96), floorMat)
  floor.rotation.x = -Math.PI / 2
  g.add(floor)

  const wallMat = new MeshStandardMaterial({
    map: hexWallTexture(48, 5),
    metalness: 0.55,
    roughness: 0.5,
    side: BackSide,
  })
  // The wall, with a gap at the bottom for the garage.
  const gapFrom = GARAGE_ANGLE - GARAGE_HALF_ANGLE
  const gapTo = GARAGE_ANGLE + GARAGE_HALF_ANGLE
  g.add(mesh(wallSection(0, 360, GARAGE_DOOR_H, WALL_H, 128), wallMat))
  g.add(
    mesh(
      wallSection(gapTo, 360 - (gapTo - gapFrom), 0, GARAGE_DOOR_H, 120),
      wallMat,
    ),
  )

  // A low dome for the ceiling.
  const dome = mesh(
    new SphereGeometry(ROOM_R, 64, 16, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshStandardMaterial({
      color: 0x14100d,
      metalness: 0.4,
      roughness: 0.7,
      side: BackSide,
    }),
    0,
    WALL_H,
    0,
  )
  dome.scale.y = 0.25
  g.add(dome)

  // Small lights scattered across the ceiling.
  const lampGeo = new CircleGeometry(0.09, 12)
  const lamps = decor(new InstancedMesh(lampGeo, M.warmGlow, 36))
  const dummy = new Object3D()
  const rand = seeded(11)
  for (let i = 0; i < 36; i++) {
    const rho = 4.5 + rand() * 6.5
    const a = rand() * 360
    const y = WALL_H + 3 * Math.sqrt(1 - (rho / ROOM_R) ** 2) - 0.08
    dummy.position.copy(polar(rho, a, y))
    dummy.rotation.set(Math.PI / 2, 0, 0)
    dummy.updateMatrix()
    lamps.setMatrixAt(i, dummy.matrix)
  }
  g.add(lamps)

  // Ribs: rise up the wall and arch in towards the rotor housing.
  for (let k = 0; k < 8; k++) {
    const a = 22.5 + k * 45
    const pts: [number, number][] = [
      [11.82, 0],
      [11.82, 4],
      [11.78, 6.4],
      [11.1, 7.9],
      [9, 9.1],
      [6, 9.6],
      [3.3, 9.7],
    ]
    const curve = new CatmullRomCurve3(pts.map(([r, y]) => polar(r, a, y)))
    g.add(mesh(new TubeGeometry(curve, 64, 0.15, 8), M.darkMetal))
    // A copper inner edge so the rib catches the light.
    const inner = new CatmullRomCurve3(
      pts.map(([r, y]) => polar(r - 0.16, a, y)),
    )
    g.add(mesh(new TubeGeometry(inner, 64, 0.04, 6), M.copper))
  }

  g.add(buildRoundels(M))
  g.add(buildGallery(M))
  g.add(buildStairs(M))
  g.add(buildPlatform(M))
  g.add(buildCoatStand(M))
  return g
}

/**
 * Part of the round wall, from angle `from` for `span` degrees, between two
 * heights. Its pattern lines up with the rest of the wall.
 */
function wallSection(
  from: number,
  span: number,
  y0: number,
  y1: number,
  segments: number,
) {
  const geo = new CylinderGeometry(
    ROOM_R,
    ROOM_R,
    y1 - y0,
    segments,
    1,
    true,
    deg(from),
    deg(span),
  ).translate(0, (y0 + y1) / 2, 0)
  const uv = geo.getAttribute('uv')
  const pos = geo.getAttribute('position')
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (from + uv.getX(i) * span) / 360, pos.getY(i) / WALL_H)
  }
  return geo
}

function buildRoundels(M: Materials) {
  const g = new Group()
  const spots: { a: number; y: number }[] = []
  for (let a = 0; a < 360; a += 15) {
    const fromDoors = Math.min(a, 360 - a)
    if (fromDoors <= 15) continue
    // Above the gallery only, where the garage opens.
    const garage = Math.abs(a - GARAGE_ANGLE) <= GARAGE_HALF_ANGLE
    if (!garage) spots.push({ a, y: 1.6 }, { a, y: 2.9 })
    // Above the gallery, except behind the library shelves and the stairs.
    if (a < 145 || a > 255) spots.push({ a, y: 5.7 })
  }
  const discGeo = new CircleGeometry(0.5, 32)
  const ringGeo = new TorusGeometry(0.4, 0.035, 8, 40).translate(0, 0, 0.02)
  const coreGeo = new CircleGeometry(0.14, 20).translate(0, 0, 0.03)
  const discMat = new MeshStandardMaterial({
    color: 0x3a2617,
    metalness: 0.7,
    roughness: 0.4,
  })
  const discs = new InstancedMesh(discGeo, discMat, spots.length)
  const rings = decor(new InstancedMesh(ringGeo, M.warmGlow, spots.length))
  const cores = decor(new InstancedMesh(coreGeo, M.amberGlow, spots.length))
  const dummy = new Object3D()
  spots.forEach(({ a, y }, i) => {
    dummy.position.copy(polar(ROOM_R - 0.08, a, y))
    dummy.lookAt(0, y, 0)
    dummy.updateMatrix()
    discs.setMatrixAt(i, dummy.matrix)
    rings.setMatrixAt(i, dummy.matrix)
    cores.setMatrixAt(i, dummy.matrix)
  })
  g.add(discs, rings, cores)
  return g
}

function buildGallery(M: Materials) {
  const g = new Group()
  const floor = mesh(
    new RingGeometry(9.5, ROOM_R - 0.02, 128, 1),
    new MeshStandardMaterial({
      map: floorTexture(20),
      metalness: 0.6,
      roughness: 0.55,
      side: DoubleSide,
    }),
    0,
    GALLERY_Y,
    0,
  )
  floor.rotation.x = -Math.PI / 2
  g.add(floor)
  const fascia = mesh(
    new CylinderGeometry(9.5, 9.5, 0.36, 128, 1, true),
    new MeshStandardMaterial({
      color: 0x3a2a1d,
      metalness: 0.7,
      roughness: 0.4,
      side: DoubleSide,
    }),
    0,
    GALLERY_Y - 0.18,
    0,
  )
  g.add(fascia)
  const strip = decor(
    mesh(new TorusGeometry(9.47, 0.025, 6, 200), M.amberGlow, 0, 3.86, 0),
  )
  strip.rotation.x = Math.PI / 2
  g.add(strip)

  // Railing, with a gap at the top of the stairs.
  const postAngles: number[] = []
  for (let a = 0; a < 360; a += 5) if (a < 238 || a > 252) postAngles.push(a)
  const posts = new InstancedMesh(
    new CylinderGeometry(0.022, 0.022, 1, 6),
    M.steel,
    postAngles.length,
  )
  const dummy = new Object3D()
  postAngles.forEach((a, i) => {
    dummy.position.copy(polar(9.6, a, GALLERY_Y + 0.5))
    dummy.updateMatrix()
    posts.setMatrixAt(i, dummy.matrix)
  })
  g.add(posts)
  const rail = mesh(
    new TorusGeometry(9.6, 0.035, 6, 200, deg(346)),
    M.copper,
    0,
    GALLERY_Y + 1,
    0,
  )
  rail.rotation.x = -Math.PI / 2
  // Torus arcs start on +x; turn the gap to sit over the stairs (≈245°).
  rail.rotation.z = deg(245 + 7 - 90)
  g.add(rail)

  // Columns holding the gallery up, in line with the ribs.
  for (let k = 0; k < 8; k++) {
    const a = 22.5 + k * 45
    const p = polar(9.62, a, GALLERY_Y / 2)
    g.add(
      mesh(
        new CylinderGeometry(0.09, 0.11, GALLERY_Y, 12),
        M.darkMetal,
        p.x,
        p.y,
        p.z,
      ),
    )
  }
  return g
}

function buildStairs(M: Materials) {
  const g = new Group()
  const steps = 16
  const geo = new BoxGeometry(0.62, 0.1, 1.3)
  for (let i = 0; i < steps; i++) {
    const a = 205 + i * (40 / steps)
    const y = ((i + 1) * GALLERY_Y) / (steps + 1)
    const step = mesh(geo, M.darkMetal)
    step.position.copy(polar(8.9, a, y))
    step.rotation.y = deg(a)
    g.add(step)
  }
  return g
}

function buildPlatform(M: Materials) {
  const g = new Group()
  const top = new MeshStandardMaterial({
    map: floorTexture(8),
    metalness: 0.65,
    roughness: 0.45,
  })
  g.add(
    mesh(
      new CylinderGeometry(4.5, 4.5, PLATFORM_Y, 96),
      [M.darkMetal, top, M.darkMetal],
      0,
      PLATFORM_Y / 2,
      0,
    ),
  )
  g.add(
    mesh(new CylinderGeometry(4.95, 4.95, 0.25, 96), M.darkMetal, 0, 0.125, 0),
  )
  const edge = decor(
    mesh(new TorusGeometry(4.52, 0.03, 6, 160), M.amberGlow, 0, PLATFORM_Y, 0),
  )
  edge.rotation.x = Math.PI / 2
  g.add(edge)

  // Curved handrails around the platform, open towards each zone.
  const arcs = [
    [15, 75],
    [105, 165],
    [195, 255],
    [285, 345],
  ]
  for (const [from, to] of arcs) {
    const rail = mesh(
      new TorusGeometry(4.6, 0.04, 6, 64, deg(to - from)),
      M.steel,
      0,
      PLATFORM_Y + 0.95,
      0,
    )
    rail.rotation.x = -Math.PI / 2
    rail.rotation.z = deg(from - 90)
    g.add(rail)
    for (let a = from; a <= to; a += 10) {
      const p = polar(4.6, a, PLATFORM_Y + 0.47)
      g.add(
        mesh(
          new CylinderGeometry(0.025, 0.025, 0.95, 6),
          M.steel,
          p.x,
          p.y,
          p.z,
        ),
      )
    }
  }
  return g
}

function buildCoatStand(M: Materials) {
  const g = new Group()
  g.userData.zone = 'coatStand' satisfies SceneTarget
  g.position.copy(polar(9.3, 300, 0))
  faceCentre(g, 300)

  // The stand: a pole on three splayed feet, with hooks round the top.
  g.add(
    mesh(new CylinderGeometry(0.028, 0.034, 1.95, 10), M.darkWood, 0, 0.98, 0),
  )
  g.add(mesh(new SphereGeometry(0.05, 12, 10), M.darkWood, 0, 1.97, 0))
  for (let i = 0; i < 3; i++) {
    const foot = new Group()
    foot.rotation.y = deg(i * 120 + 60)
    const leg = mesh(
      new BoxGeometry(0.04, 0.03, 0.34),
      M.darkWood,
      0,
      0.06,
      0.15,
    )
    leg.rotation.x = 0.25
    foot.add(leg)
    g.add(foot)
  }
  for (let i = 0; i < 4; i++) {
    const arm = new Group()
    arm.position.y = 1.84
    arm.rotation.y = deg(i * 90)
    const hook = mesh(
      new TorusGeometry(0.05, 0.009, 6, 12, Math.PI * 1.2),
      M.brass,
      0,
      0.03,
      0.05,
    )
    hook.rotation.y = Math.PI / 2
    hook.rotation.z = -Math.PI / 2
    arm.add(hook)
    g.add(arm)
  }

  // The coat: a long dark coat with a red lining, hung by its collar from the
  // front hook, open down the front.
  const coat = new Group()
  coat.position.set(0, 1.82, 0.2)
  coat.rotation.x = 0.04
  const cloth = new MeshStandardMaterial({
    color: 0x262d40,
    roughness: 0.85,
    metalness: 0.05,
    side: DoubleSide,
  })
  const lining = new MeshStandardMaterial({
    color: 0x8c1515,
    roughness: 0.6,
    side: BackSide,
  })
  // Side profile, from the collar down to the hem: (radius, height).
  const profile: [number, number][] = [
    [0.07, 0],
    [0.17, -0.04],
    [0.22, -0.12],
    [0.21, -0.35],
    [0.19, -0.6],
    [0.22, -0.85],
    [0.27, -1.2],
  ]
  const gap = 0.42 // radians open at the front
  const body = (inset: number, material: Material) => {
    const shape = new LatheGeometry(
      profile.map(([r, y]) => new Vector2(r - inset, y)),
      32,
      gap / 2,
      Math.PI * 2 - gap,
    )
    const m = mesh(shape, material)
    m.scale.z = 0.6 // a hanging coat is flatter than it is wide
    return m
  }
  coat.add(body(0, cloth), body(0.008, lining))

  // Sleeves hanging from the shoulders.
  for (const side of [-1, 1]) {
    const sleeve = mesh(
      new CylinderGeometry(0.06, 0.075, 0.62, 12),
      cloth,
      side * 0.22,
      -0.42,
      0.01,
    )
    sleeve.rotation.z = side * 0.08
    coat.add(sleeve)
    const cuff = mesh(
      new CylinderGeometry(0.066, 0.066, 0.02, 12, 1, true),
      lining,
      side * 0.245,
      -0.72,
      0.01,
    )
    cuff.material = new MeshStandardMaterial({
      color: 0x8c1515,
      roughness: 0.6,
      side: DoubleSide,
    })
    coat.add(cuff)
  }

  // A turned-up collar and lapels folding back to show the lining.
  const collar = mesh(
    new CylinderGeometry(
      0.09,
      0.08,
      0.09,
      20,
      1,
      true,
      gap / 2,
      Math.PI * 2 - gap,
    ),
    cloth,
    0,
    0.03,
    0,
  )
  collar.scale.z = 0.7
  coat.add(collar)
  const liningFace = new MeshStandardMaterial({
    color: 0x8c1515,
    roughness: 0.6,
  })
  for (const side of [-1, 1]) {
    const lapel = new Group()
    lapel.position.set(side * 0.07, -0.08, 0.1)
    lapel.rotation.z = side * -0.35
    lapel.rotation.y = side * 0.5
    lapel.add(mesh(new BoxGeometry(0.06, 0.26, 0.012), cloth, 0, -0.12, 0))
    lapel.add(
      mesh(new BoxGeometry(0.05, 0.24, 0.002), liningFace, 0, -0.12, -0.007),
    )
    coat.add(lapel)
  }
  // Buttons down one edge, and pocket flaps.
  for (let i = 0; i < 4; i++) {
    coat.add(
      mesh(
        new SphereGeometry(0.012, 8, 6),
        M.black,
        -0.075,
        -0.4 - i * 0.13,
        0.128,
      ),
    )
  }
  for (const side of [-1, 1]) {
    coat.add(
      mesh(
        new BoxGeometry(0.12, 0.025, 0.01),
        cloth,
        side * 0.15,
        -0.72,
        0.105,
      ),
    )
  }
  g.add(coat)
  return g
}

// ------------------------------------------------------------- the console

/** The big lever that sends the ship off. Pivot rotation.x: rest → pulled. */
const LEVER_REST = -0.3
const LEVER_PULLED = 0.8

function buildTakeOffLever(M: Materials) {
  const group = new Group()
  group.userData.zone = 'lever' satisfies SceneTarget
  group.position.set(0, 0, 0.06)
  group.add(mesh(new BoxGeometry(0.3, 0.06, 0.26), M.darkMetal, 0, 0.03, 0))
  group.add(mesh(new BoxGeometry(0.32, 0.014, 0.28), M.brass, 0, 0.005, 0))
  group.add(
    decor(mesh(new BoxGeometry(0.04, 0.062, 0.2), M.amberGlow, 0, 0.031, 0)),
  )
  const pivot = new Group()
  pivot.position.set(0, 0.06, 0)
  pivot.rotation.x = LEVER_REST
  pivot.add(
    mesh(new CylinderGeometry(0.022, 0.028, 0.42, 12), M.steel, 0, 0.21, 0),
  )
  const knobMat = new MeshStandardMaterial({
    color: 0x7a0d08,
    emissive: 0xff160a,
    emissiveIntensity: 1.5,
    metalness: 0.2,
    roughness: 0.3,
  })
  pivot.add(mesh(new SphereGeometry(0.075, 20, 16), knobMat, 0, 0.44, 0))
  const hinge = mesh(new CylinderGeometry(0.035, 0.035, 0.14, 12), M.brass)
  hinge.rotation.z = Math.PI / 2
  pivot.add(hinge)
  group.add(pivot)
  return { group, pivot, knobMat }
}

function buildConsole(M: Materials, track: (t: Texture) => void) {
  const g = new Group()
  g.userData.zone = 'console' satisfies SceneTarget

  // Pedestal with a glowing core.
  g.add(
    mesh(
      new CylinderGeometry(1.15, 1.25, 0.12, 6),
      M.darkMetal,
      0,
      PLATFORM_Y + 0.06,
      0,
    ),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.42, 0.42, 0.75, 24),
      M.amberGlow,
      0,
      PLATFORM_Y + 0.5,
      0,
    ),
  )
  for (let i = 0; i < 6; i++) {
    const p = polar(0.62, i * 60 + 30, PLATFORM_Y + 0.5)
    const strut = mesh(
      new BoxGeometry(0.08, 0.8, 0.08),
      M.copper,
      p.x,
      p.y,
      p.z,
    )
    strut.rotation.y = deg(i * 60 + 30)
    g.add(strut)
  }

  // Underside, rim and the sloping deck.
  g.add(mesh(new CylinderGeometry(1.9, 0.62, 0.42, 6), M.darkMetal, 0, 1.2, 0))
  g.add(mesh(new CylinderGeometry(1.98, 1.98, 0.08, 6), M.copper, 0, 1.44, 0))
  const panelTex = consolePanelTexture(5)
  track(panelTex)
  panelTex.wrapS = RepeatWrapping
  panelTex.repeat.set(6, 1)
  const deckSide = new MeshStandardMaterial({
    map: panelTex,
    metalness: 0.7,
    roughness: 0.4,
  })
  const deckH = DECK_TOP - 1.48
  g.add(
    mesh(
      new CylinderGeometry(0.58, 1.9, deckH, 6),
      [deckSide, M.darkMetal, M.darkMetal],
      0,
      1.48 + deckH / 2,
      0,
    ),
  )
  const underGlow = decor(
    mesh(new TorusGeometry(1.5, 0.025, 6, 6), M.amberGlow, 0, 1.0, 0),
  )
  underGlow.rotation.x = Math.PI / 2
  underGlow.rotation.z = Math.PI / 6
  g.add(underGlow)

  // Controls on each of the six panels.
  const tilt = Math.atan2(deckH, (1.9 - 0.58) * Math.cos(Math.PI / 6))
  const rand = seeded(42)
  const knobGeo = new CylinderGeometry(0.035, 0.04, 0.05, 12)
  const buttonGeo = new CylinderGeometry(0.022, 0.022, 0.025, 10)
  const leverGeo = new BoxGeometry(0.02, 0.16, 0.02)
  const tipGeo = new SphereGeometry(0.03, 10, 8)
  const glowColours = [0xff4030, 0x40ff80, 0x40a0ff, 0xffc040]
  const buttonMats = glowColours.map(
    (c) =>
      new MeshStandardMaterial({
        color: 0x111111,
        emissive: c,
        emissiveIntensity: 2.2,
      }),
  )
  const takeOff = buildTakeOffLever(M)
  for (let i = 0; i < 6; i++) {
    const face = new Group()
    face.rotation.y = deg(i * 60 + 30)
    const panel = new Group()
    const apothem = ((0.58 + 1.9) / 2) * Math.cos(Math.PI / 6)
    panel.position.set(0, 1.48 + deckH / 2 + 0.01, apothem)
    panel.rotation.x = tilt
    face.add(panel)
    // The scanner arm sits on panel 5 (facing the doors) and the take-off
    // lever in the middle of panel 0; keep them clear.
    const count = i === 5 || i === 0 ? 6 : 12
    for (let c = 0; c < count; c++) {
      let x = (rand() - 0.5) * 0.75
      const z = (rand() - 0.5) * 0.5
      if (i === 0 && Math.abs(x) < 0.2) x += x < 0 ? -0.2 : 0.2
      const kind = rand()
      if (kind < 0.35) {
        const knob = mesh(knobGeo, M.brass, x, 0.025, z)
        panel.add(knob)
      } else if (kind < 0.7) {
        panel.add(
          mesh(
            buttonGeo,
            buttonMats[Math.floor(rand() * buttonMats.length)],
            x,
            0.012,
            z,
          ),
        )
      } else {
        const lever = new Group()
        lever.position.set(x, 0, z)
        lever.rotation.x = (rand() - 0.5) * 0.9
        lever.add(mesh(leverGeo, M.steel, 0, 0.08, 0))
        lever.add(mesh(tipGeo, M.black, 0, 0.17, 0))
        panel.add(lever)
      }
    }
    if (i === 0) panel.add(takeOff.group)
    g.add(face)
  }

  // Scanner screen on an arm, facing the doors.
  const scanTex = scannerTexture([
    'STEVEN HAWS',
    'IT Director & Consultant',
    'Enthusiasm: AI',
    'Location: Utah, Earth',
    'Status: bigger inside',
  ])
  track(scanTex)
  const screenMat = new MeshBasicMaterial({ map: scanTex })
  const screen = new Group()
  screen.position.set(0, 2.32, 1.02)
  screen.rotation.x = -0.18
  screen.add(
    mesh(new BoxGeometry(0.78, 0.5, 0.05), [
      M.darkMetal,
      M.darkMetal,
      M.darkMetal,
      M.darkMetal,
      screenMat,
      M.darkMetal,
    ]),
  )
  screen.add(mesh(new BoxGeometry(0.84, 0.56, 0.03), M.copper, 0, 0, -0.03))
  g.add(screen)
  const arm = mesh(
    new CylinderGeometry(0.025, 0.025, 0.75, 8),
    M.steel,
    0,
    2.0,
    0.78,
  )
  arm.rotation.x = 0.6
  g.add(arm)
  return { group: g, lever: takeOff }
}

function buildRotor(M: Materials) {
  const g = new Group()
  // Clicking the rotor counts as clicking the console.
  g.userData.zone = 'console' satisfies SceneTarget
  const bottom = DECK_TOP
  const top = 3.7
  const h = top - bottom

  const glass = mesh(
    new CylinderGeometry(0.5, 0.5, h, 32, 1, true),
    new MeshStandardMaterial({
      color: 0xd8eef0,
      metalness: 0.1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: DoubleSide,
    }),
    0,
    bottom + h / 2,
    0,
  )
  g.add(glass)
  for (const y of [bottom + 0.05, top - 0.05]) {
    const band = mesh(new TorusGeometry(0.52, 0.06, 10, 40), M.copper, 0, y, 0)
    band.rotation.x = Math.PI / 2
    g.add(band)
  }

  // Two sets of glowing tubes that slide towards each other and apart.
  const tubeGeo = new CylinderGeometry(0.06, 0.06, 0.9, 12)
  const lower = new Group()
  const upper = new Group()
  for (let i = 0; i < 4; i++) {
    const p = polar(0.24, i * 90 + 45, 0)
    lower.add(mesh(tubeGeo, M.amberGlow, p.x, 0, p.z))
    upper.add(mesh(tubeGeo, M.warmGlow, p.x, 0, p.z))
  }
  lower.add(mesh(new CylinderGeometry(0.1, 0.1, 0.6, 12), M.warmGlow))
  upper.add(mesh(new CylinderGeometry(0.1, 0.1, 0.6, 12), M.amberGlow))
  g.add(lower, upper)

  // The column above the glass, up to the housing in the ceiling.
  g.add(
    mesh(
      new CylinderGeometry(0.62, 0.55, 0.3, 24),
      M.darkMetal,
      0,
      top + 0.15,
      0,
    ),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.38, 0.45, 4.4, 24),
      M.darkMetal,
      0,
      top + 2.4,
      0,
    ),
  )
  for (let i = 0; i < 6; i++) {
    const p = polar(0.42, i * 60, top + 2.4)
    g.add(mesh(new BoxGeometry(0.05, 4.4, 0.05), M.copper, p.x, p.y, p.z))
  }
  const housing = mesh(
    new CylinderGeometry(3.4, 0.9, 1.3, 24, 1, true),
    new MeshStandardMaterial({
      color: 0x5a5550,
      metalness: 0.8,
      roughness: 0.35,
      side: DoubleSide,
    }),
    0,
    9.0,
    0,
  )
  g.add(housing)
  const housingGlow = decor(
    mesh(new TorusGeometry(3.35, 0.05, 6, 96), M.amberGlow, 0, 9.62, 0),
  )
  housingGlow.rotation.x = Math.PI / 2
  g.add(housingGlow)
  return { group: g, lower, upper, bottom, top }
}

// --------------------------------------------------------------- the zones

function buildDoors(M: Materials, track: (t: Texture) => void) {
  const g = new Group()
  g.userData.zone = 'doors' satisfies SceneTarget
  g.position.copy(polar(ROOM_R - 0.45, 0, 0))
  faceCentre(g, 0)

  const stars = starfieldTexture()
  track(stars)
  // Space beyond the doors: clicking it (once they are open) is the way out.
  const space = mesh(
    new PlaneGeometry(2.4, 3.0),
    new MeshBasicMaterial({ map: stars }),
    0,
    1.5,
    -0.3,
  )
  space.userData.zone = 'exit' satisfies SceneTarget
  g.add(space)
  // Frame.
  const frame = M.doorBlue
  g.add(mesh(new BoxGeometry(0.3, 3.3, 0.5), frame, -1.3, 1.65, -0.15))
  g.add(mesh(new BoxGeometry(0.3, 3.3, 0.5), frame, 1.3, 1.65, -0.15))
  g.add(mesh(new BoxGeometry(2.9, 0.35, 0.5), frame, 0, 3.12, -0.15))

  const tex = doorTexture()
  track(tex)
  const face = new MeshStandardMaterial({ map: tex, roughness: 0.6 })
  const leafGeo = new BoxGeometry(1.14, 2.9, 0.08)
  const mats = [frame, frame, frame, frame, face, frame]
  const left = new Group()
  left.position.set(-1.15, 0, 0)
  left.add(mesh(leafGeo, mats, 0.57, 1.47, 0))
  const right = new Group()
  right.position.set(1.15, 0, 0)
  right.add(mesh(leafGeo, mats, -0.57, 1.47, 0))
  left.add(mesh(new SphereGeometry(0.035, 10, 8), M.brass, 1.0, 1.4, 0.06))
  g.add(left, right)

  // Light from outside leaking round the edges.
  g.add(
    decor(mesh(new BoxGeometry(2.3, 0.03, 0.02), M.coolGlow, 0, 2.94, 0.05)),
  )
  for (const x of [-1.15, 1.15]) {
    g.add(
      decor(mesh(new BoxGeometry(0.03, 2.9, 0.02), M.coolGlow, x, 1.47, 0.05)),
    )
  }
  return { group: g, left, right }
}

function buildLibrary(M: Materials) {
  const g = new Group()
  g.userData.zone = 'library' satisfies SceneTarget
  const rand = seeded(7)
  const palette = [
    0x6b1f1f, 0x1f3d5c, 0x2e4a2a, 0x5c3a1a, 0x7a5c2e, 0x3a2550, 0x8c6d3f,
    0x2a2a2a, 0x8a2d1e,
  ].map((c) => new Color(c))
  const bookGeo = new BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
  const bookMat = new MeshStandardMaterial({ roughness: 0.75, metalness: 0.05 })
  const dummy = new Object3D()

  for (let i = 0; i < 9; i++) {
    const a = 180 + (i - 4) * 7.4
    const shelf = new Group()
    shelf.position.copy(polar(ROOM_R - 0.3, a, GALLERY_Y))
    faceCentre(shelf, a)
    shelf.add(
      mesh(new BoxGeometry(1.5, 2.62, 0.04), M.darkWood, 0, 1.31, -0.17),
    )
    for (const x of [-0.73, 0.73]) {
      shelf.add(mesh(new BoxGeometry(0.04, 2.62, 0.36), M.wood, x, 1.31, 0))
    }
    const levels = [0.02, 0.66, 1.3, 1.94, 2.6]
    for (const y of levels) {
      shelf.add(mesh(new BoxGeometry(1.5, 0.04, 0.36), M.wood, 0, y, 0))
    }

    const books = new InstancedMesh(bookGeo, bookMat, 4 * 40)
    let n = 0
    for (const y of levels.slice(0, 4)) {
      let x = -0.69
      while (x < 0.66 && n < 4 * 40) {
        const w = 0.03 + rand() * 0.045
        if (x + w > 0.7) break
        const hgt = 0.3 + rand() * 0.24
        const d = 0.22 + rand() * 0.1
        dummy.position.set(x + w / 2, y + 0.02, -0.02)
        dummy.rotation.set(0, 0, rand() < 0.06 ? 0.25 : 0)
        dummy.scale.set(w, hgt, d)
        dummy.updateMatrix()
        books.setMatrixAt(n, dummy.matrix)
        books.setColorAt(n, palette[Math.floor(rand() * palette.length)])
        n++
        x += w + (rand() < 0.08 ? 0.08 : 0.002)
      }
    }
    books.count = n
    shelf.add(books)
    g.add(shelf)
  }
  return g
}

function buildChalkboard(M: Materials, track: (t: Texture) => void) {
  const g = new Group()
  g.userData.zone = 'chalkboard' satisfies SceneTarget
  g.position.copy(polar(9, 270, 0))
  faceCentre(g, 270)
  const easel = new Group()
  easel.rotation.x = -0.08
  g.add(easel)
  const tex = chalkboardTexture()
  track(tex)
  easel.add(
    mesh(
      new PlaneGeometry(2.6, 1.62),
      new MeshStandardMaterial({ map: tex, roughness: 0.95 }),
      0,
      2.05,
      0.035,
    ),
  )
  easel.add(mesh(new BoxGeometry(2.8, 1.82, 0.06), M.wood, 0, 2.05, 0))
  easel.add(mesh(new BoxGeometry(2.6, 0.04, 0.12), M.wood, 0, 1.14, 0.08))
  for (let i = 0; i < 3; i++) {
    const chalk = mesh(
      new CylinderGeometry(0.012, 0.012, 0.09, 6),
      new MeshStandardMaterial({ color: 0xf2f0e6, roughness: 0.9 }),
      -0.6 + i * 0.15,
      1.175,
      0.1,
    )
    chalk.rotation.z = Math.PI / 2
    easel.add(chalk)
  }
  for (const x of [-1.3, 1.3]) {
    easel.add(mesh(new BoxGeometry(0.07, 3.0, 0.07), M.wood, x, 1.5, 0.02))
  }
  const back = mesh(new BoxGeometry(0.07, 3.0, 0.07), M.wood, 0, 1.45, -0.55)
  back.rotation.x = -0.32
  g.add(back)
  // A stool, for long explanations.
  g.add(mesh(new CylinderGeometry(0.2, 0.2, 0.05, 16), M.wood, 1.7, 0.7, 0.7))
  for (let i = 0; i < 3; i++) {
    const p = polar(0.14, i * 120, 0.35)
    g.add(
      mesh(
        new CylinderGeometry(0.02, 0.02, 0.7, 6),
        M.darkWood,
        1.7 + p.x,
        p.y,
        0.7 + p.z,
      ),
    )
  }
  return g
}

function guitarBody() {
  const v = (x: number, y: number) => new Vector2(x, y)
  const s = new Shape()
  s.moveTo(0, -0.25)
  s.splineThru([
    v(0.17, -0.2),
    v(0.2, -0.08),
    v(0.13, 0.03),
    v(0.16, 0.13),
    v(0.08, 0.21),
    v(0, 0.18),
    v(-0.08, 0.21),
    v(-0.16, 0.13),
    v(-0.13, 0.03),
    v(-0.2, -0.08),
    v(-0.17, -0.2),
    v(0, -0.25),
  ])
  return new ExtrudeGeometry(s, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSize: 0.008,
    bevelThickness: 0.008,
    bevelSegments: 2,
    curveSegments: 6,
  }).translate(0, 0, -0.0225)
}

// A buttoned leather wingback chair on short wooden legs, facing +z: a tall
// back with a curved top, rolled arms, and wings at head height.
function buildWingbackChair(M: Materials) {
  const chair = new Group()
  const W = 0.94
  const extrude = (shape: Shape, depth: number) =>
    new ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: 12,
    })

  // Short tapered legs.
  for (const x of [-0.38, 0.38]) {
    for (const z of [-0.32, 0.32]) {
      chair.add(
        mesh(
          new CylinderGeometry(0.035, 0.022, 0.16, 8),
          M.darkWood,
          x,
          0.08,
          z,
        ),
      )
    }
  }

  // The seat: a base with a plump cushion on top.
  chair.add(mesh(new BoxGeometry(W, 0.28, 0.82), M.leather, 0, 0.3, 0))
  chair.add(mesh(new BoxGeometry(0.66, 0.12, 0.66), M.leather, 0, 0.5, 0.07))

  // The back, with a gently humped top.
  const backShape = new Shape()
  backShape.moveTo(-W / 2 + 0.02, 0)
  backShape.lineTo(W / 2 - 0.02, 0)
  backShape.lineTo(W / 2 - 0.02, 0.92)
  backShape.quadraticCurveTo(0, 1.16, -W / 2 + 0.02, 0.92)
  backShape.closePath()
  const back = mesh(extrude(backShape, 0.16), M.leather, 0, 0.42, -0.42)
  back.rotation.x = -0.1
  // Deep buttoning across the back.
  const tuft = new MeshStandardMaterial({ color: 0x3e160d, roughness: 0.5 })
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < (row % 2 ? 2 : 3); col++) {
      const x = (row % 2 ? -0.13 : -0.26) + col * 0.26
      back.add(
        mesh(new SphereGeometry(0.02, 8, 6), tuft, x, 0.3 + row * 0.2, 0.18),
      )
    }
  }
  chair.add(back)

  // Rolled arms: a panel topped by a fat roll.
  for (const side of [-1, 1]) {
    const x = side * (W / 2 - 0.07)
    chair.add(mesh(new BoxGeometry(0.14, 0.32, 0.78), M.leather, x, 0.52, 0.02))
    const roll = mesh(
      new CylinderGeometry(0.085, 0.085, 0.8, 16),
      M.leather,
      x + side * 0.01,
      0.68,
      0.02,
    )
    roll.rotation.x = Math.PI / 2
    chair.add(roll)
  }

  // The wings, seen side-on: rising from the arms, bowing forward, then
  // curving back into the top of the chair. Drawn with x pointing forward.
  const wingShape = new Shape()
  wingShape.moveTo(-0.44, 0.66)
  wingShape.lineTo(0.06, 0.66)
  wingShape.quadraticCurveTo(0.24, 0.98, 0.04, 1.28)
  wingShape.quadraticCurveTo(-0.14, 1.42, -0.44, 1.38)
  wingShape.closePath()
  const wingGeometry = extrude(wingShape, 0.08)
  for (const side of [-1, 1]) {
    const wing = mesh(
      wingGeometry,
      M.leather,
      side === 1 ? W / 2 : -W / 2 + 0.08,
    )
    // Turning -90° sends the drawing's x forward (+z) and its depth to -x.
    wing.rotation.y = -Math.PI / 2 + side * 0.1
    chair.add(wing)
  }
  return chair
}

function buildHobbies(M: Materials, track: (t: Texture) => void) {
  const g = new Group()
  g.userData.zone = 'hobbies' satisfies SceneTarget
  g.position.copy(polar(8.8, 90, 0))
  faceCentre(g, 90)

  const chair = buildWingbackChair(M)
  chair.rotation.y = 0.15
  g.add(chair)

  // Guitar on a stand, and an amp with a retro TV on top.
  const guitar = new Group()
  guitar.position.set(-1.1, 0.5, 0.2)
  guitar.rotation.set(-0.22, 0.4, 0)
  guitar.add(
    mesh(
      guitarBody(),
      new MeshStandardMaterial({
        color: 0x9a1b12,
        metalness: 0.2,
        roughness: 0.2,
      }),
    ),
  )
  guitar.add(
    mesh(
      new BoxGeometry(0.2, 0.16, 0.01),
      new MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.4 }),
      0.02,
      -0.05,
      0.03,
    ),
  )
  guitar.add(
    mesh(
      new BoxGeometry(0.05, 0.5, 0.025),
      new MeshStandardMaterial({ color: 0xd9b47a, roughness: 0.5 }),
      0,
      0.43,
      0,
    ),
  )
  guitar.add(mesh(new BoxGeometry(0.075, 0.16, 0.02), M.darkWood, 0, 0.75, 0))
  g.add(guitar)
  const stand = mesh(new BoxGeometry(0.3, 0.03, 0.3), M.black, -1.1, 0.25, 0.15)
  g.add(stand)
  g.add(mesh(new BoxGeometry(0.03, 0.5, 0.03), M.black, -1.1, 0.5, 0.05))

  const amp = new Group()
  amp.position.set(-1.35, 0, -0.55)
  amp.rotation.y = 0.35
  amp.add(mesh(new BoxGeometry(0.62, 0.5, 0.32), M.black, 0, 0.25, 0))
  amp.add(
    mesh(
      new PlaneGeometry(0.52, 0.32),
      new MeshStandardMaterial({ color: 0x2e2a24, roughness: 0.95 }),
      0,
      0.22,
      0.161,
    ),
  )
  for (let i = 0; i < 4; i++) {
    const knob = mesh(
      new CylinderGeometry(0.015, 0.015, 0.02, 8),
      M.brass,
      -0.18 + i * 0.1,
      0.43,
      0.165,
    )
    knob.rotation.x = Math.PI / 2
    amp.add(knob)
  }
  const tvTex = retroScreenTexture()
  track(tvTex)
  amp.add(mesh(new BoxGeometry(0.44, 0.34, 0.36), M.darkMetal, 0, 0.67, 0))
  amp.add(
    mesh(
      new PlaneGeometry(0.34, 0.25),
      new MeshBasicMaterial({ map: tvTex }),
      0,
      0.67,
      0.181,
    ),
  )
  g.add(amp)

  // Floor lamp.
  g.add(
    mesh(
      new CylinderGeometry(0.16, 0.18, 0.03, 16),
      M.brass,
      -0.7,
      0.015,
      -0.75,
    ),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.015, 0.015, 1.55, 8),
      M.brass,
      -0.7,
      0.78,
      -0.75,
    ),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.13, 0.26, 0.3, 20, 1, true),
      M.lampShade,
      -0.7,
      1.58,
      -0.75,
    ),
  )

  // Side table with cheese, and a racquetball racquet leaning on it.
  g.add(mesh(new CylinderGeometry(0.3, 0.3, 0.04, 24), M.wood, 0.95, 0.55, 0.1))
  g.add(
    mesh(
      new CylinderGeometry(0.04, 0.05, 0.55, 8),
      M.darkWood,
      0.95,
      0.27,
      0.1,
    ),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.2, 0.22, 0.03, 16),
      M.darkWood,
      0.95,
      0.015,
      0.1,
    ),
  )
  const cheeseMat = new MeshStandardMaterial({
    color: 0xf2c14e,
    roughness: 0.55,
  })
  const wedge = mesh(
    new CylinderGeometry(0.17, 0.17, 0.1, 24, 1, false, 0, Math.PI / 3),
    cheeseMat,
    0.9,
    0.62,
    0.12,
  )
  wedge.rotation.y = 0.6
  g.add(wedge)
  g.add(
    mesh(
      new CylinderGeometry(0.11, 0.11, 0.08, 24),
      new MeshStandardMaterial({ color: 0xe0a530, roughness: 0.5 }),
      1.07,
      0.61,
      -0.02,
    ),
  )
  const racquet = new Group()
  racquet.position.set(1.25, 0, 0.4)
  racquet.rotation.set(0, -0.5, 0.28)
  const head = mesh(
    new TorusGeometry(0.13, 0.012, 6, 32),
    new MeshStandardMaterial({
      color: 0x1d6fd8,
      metalness: 0.3,
      roughness: 0.4,
    }),
    0,
    0.42,
    0,
  )
  head.scale.set(1, 1.3, 1)
  racquet.add(head)
  racquet.add(
    decor(
      mesh(
        new CircleGeometry(0.125, 24),
        new MeshStandardMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.25,
          side: DoubleSide,
        }),
        0,
        0.42,
        0,
      ),
    ),
  )
  racquet.children[1].scale.set(1, 1.3, 1)
  racquet.add(
    mesh(new CylinderGeometry(0.016, 0.016, 0.25, 8), M.black, 0, 0.13, 0),
  )
  g.add(racquet)

  // A green recumbent trike, parked side-on.
  const trike = new Group()
  trike.position.set(2.5, 0, -0.1)
  trike.rotation.y = Math.PI / 2 + 0.35
  const frameMat = new MeshStandardMaterial({
    color: 0x2f8f4e,
    metalness: 0.6,
    roughness: 0.3,
  })
  const tyre = (radius: number) => new TorusGeometry(radius, 0.025, 8, 32)
  for (const x of [-0.42, 0.42]) {
    const w = mesh(tyre(0.24), M.black, x, 0.24, 0.55)
    w.rotation.y = Math.PI / 2
    trike.add(w)
  }
  const rear = mesh(tyre(0.3), M.black, 0, 0.3, -0.7)
  rear.rotation.y = Math.PI / 2
  trike.add(rear)
  const boom = mesh(
    new CylinderGeometry(0.025, 0.025, 1.7, 8),
    frameMat,
    0,
    0.3,
    0.12,
  )
  boom.rotation.x = Math.PI / 2
  trike.add(boom)
  const cross = mesh(
    new CylinderGeometry(0.022, 0.022, 0.84, 8),
    frameMat,
    0,
    0.26,
    0.55,
  )
  cross.rotation.z = Math.PI / 2
  trike.add(cross)
  trike.add(mesh(new BoxGeometry(0.42, 0.04, 0.42), M.black, 0, 0.36, -0.12))
  const seatBack = mesh(
    new BoxGeometry(0.42, 0.55, 0.04),
    M.black,
    0,
    0.58,
    -0.42,
  )
  seatBack.rotation.x = -0.55
  trike.add(seatBack)
  const ring = mesh(
    new CylinderGeometry(0.09, 0.09, 0.015, 20),
    M.steel,
    0.05,
    0.32,
    0.95,
  )
  ring.rotation.z = Math.PI / 2
  trike.add(ring)
  g.add(trike)
  return g
}

function buildFamily(M: Materials, track: (t: Texture) => void) {
  const g = new Group()
  g.userData.zone = 'family' satisfies SceneTarget
  g.position.copy(polar(9.6, 135, 0))
  faceCentre(g, 135)
  g.add(mesh(new BoxGeometry(2.2, 0.82, 0.55), M.wood, 0, 0.41, 0))
  g.add(mesh(new BoxGeometry(2.3, 0.04, 0.6), M.darkWood, 0, 0.84, 0))
  for (const x of [-0.55, 0.55]) {
    g.add(mesh(new BoxGeometry(0.98, 0.6, 0.01), M.darkWood, x, 0.43, 0.28))
    g.add(mesh(new SphereGeometry(0.02, 8, 6), M.brass, x, 0.55, 0.29))
  }
  // The middle frame holds the real photo of Steven and his wife; the
  // others are silhouettes for now: the six of them, and the four kids.
  const real = new TextureLoader().load(couplePhoto)
  real.colorSpace = SRGBColorSpace
  real.anisotropy = 4
  const photos: [Texture, number, number][] = [
    [photoTexture(200, 6), -0.75, 0.38],
    [real, -0.12, 0.5],
    [photoTexture(110, 4), 0.48, 0.38],
  ]
  for (const [tex, x, height] of photos) {
    track(tex)
    const frame = new Group()
    const w = height * 0.75
    frame.position.set(x, 0.86 + height / 2, 0)
    frame.rotation.x = -0.14
    frame.rotation.y = x * -0.15
    frame.add(mesh(new BoxGeometry(w + 0.06, height + 0.06, 0.03), M.darkWood))
    frame.add(
      mesh(
        new PlaneGeometry(w, height),
        new MeshStandardMaterial({
          map: tex,
          roughness: 0.5,
          // A little self-light so the real photo reads in the dim room.
          emissive: tex === real ? 0xffffff : 0x000000,
          emissiveMap: tex === real ? tex : null,
          emissiveIntensity: 0.35,
        }),
        0,
        0,
        0.017,
      ),
    )
    g.add(frame)
  }
  // Table lamp.
  g.add(mesh(new CylinderGeometry(0.08, 0.1, 0.05, 16), M.brass, 0.9, 0.885, 0))
  g.add(
    mesh(new CylinderGeometry(0.012, 0.012, 0.35, 8), M.brass, 0.9, 1.05, 0),
  )
  g.add(
    mesh(
      new CylinderGeometry(0.09, 0.17, 0.2, 20, 1, true),
      M.lampShade,
      0.9,
      1.25,
      0,
    ),
  )
  return g
}

function glowSprite(texture: Texture, colour: number, size: number) {
  const s = decor(
    new Sprite(
      new SpriteMaterial({
        map: texture,
        color: colour,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    ),
  )
  s.scale.setScalar(size)
  return s
}

// ------------------------------------------------------------------- views

type Shot = { pos: Vector3; target: Vector3 }

function zoneShot(theta: number, r: number, targetY = 1.0, offset = -10): Shot {
  return {
    pos: polar(r - 4.6, theta + offset, 2.6),
    target: polar(r, theta, targetY),
  }
}

const SHOTS: Record<View, Shot> = {
  overview: { pos: polar(8.4, 35, 4.4), target: new Vector3(0, 1.8, 0) },
  console: { pos: polar(3.9, 6, 2.9), target: new Vector3(0, 2.05, 0.6) },
  doors: { pos: polar(5.6, 4, 2.3), target: polar(ROOM_R - 0.4, 0, 1.8) },
  hobbies: zoneShot(90, 8.8, 0.8, -6),
  // Close in, so the photos on the sideboard can be made out.
  family: { pos: polar(6.7, 129, 1.75), target: polar(9.6, 135, 1.05) },
  chalkboard: zoneShot(270, 9, 2.0, 8),
  library: { pos: polar(6.2, 186, 4.9), target: polar(11.4, 180, 5.6) },
  // From the coat stand side, to see the car's front and side.
  garage: {
    pos: polar(8.0, 301, 1.75),
    target: APTERA_AT.clone().setY(0.7),
  },
  // The personality props (see props.ts for where each one stands).
  arcade: { pos: polar(7.4, 39, 1.65), target: polar(9.7, 35, 1.25) },
  balloons: { pos: polar(7.5, 58, 1.35), target: polar(9.3, 55, 0.3) },
  cheeseCave: { pos: polar(7.7, 174, 1.6), target: polar(10.9, 168, 0.8) },
  workbench: { pos: polar(8.3, 188, 1.6), target: polar(10.8, 192, 0.95) },
  piano: { pos: polar(7.8, 326, 1.6), target: polar(10.35, 330, 0.9) },
  coatStand: { pos: polar(7.0, 296, 1.55), target: polar(9.3, 300, 1.2) },
  // Out through the open doors, on the way back to the main menu.
  exit: { pos: polar(11.1, 0, 1.6), target: polar(15, 0, 1.6) },
}

/** The slowly turning overview, from whichever side the camera is on. */
function overviewFrom(camera: Vector3): Shot {
  const angle = MathUtils.radToDeg(Math.atan2(camera.x, camera.z))
  return { pos: polar(8.4, angle, 4.4), target: SHOTS.overview.target.clone() }
}

const BEACONS: Record<ZoneId, Vector3> = {
  console: new Vector3(0, 2.95, 1.05),
  doors: polar(ROOM_R - 0.8, 0, 3.75),
  hobbies: polar(8.7, 90, 2.3),
  family: polar(9.5, 135, 2.0),
  library: polar(10.9, 180, 7.35),
  chalkboard: polar(8.85, 270, 3.4),
  garage: polar(ROOM_R - 0.9, GARAGE_ANGLE, GARAGE_DOOR_H + 0.5),
}

// ------------------------------------------------------------------- start

// Phones and tablets get a lighter load: fewer pixels and no smoothing pass.
const isTouch = () => window.matchMedia('(pointer: coarse)').matches

export function startTardis(
  container: HTMLElement,
  options: TardisOptions,
): TardisHandle {
  // No built-in antialiasing: the bloom pass draws to its own buffers, which
  // are smoothed instead (see the composer).
  const renderer = new WebGLRenderer({
    antialias: false,
    powerPreference: 'high-performance',
  })
  try {
    return buildRoom(renderer, container, options)
  } catch (error) {
    // Don't leave a half-built room holding the GPU.
    renderer.forceContextLoss()
    renderer.dispose()
    renderer.domElement.remove()
    throw error
  }
}

function buildRoom(
  renderer: WebGLRenderer,
  container: HTMLElement,
  options: TardisOptions,
): TardisHandle {
  const touch = isTouch()
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, touch ? 1.25 : 1.75))
  renderer.toneMapping = ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.domElement.style.display = 'block'
  renderer.domElement.style.touchAction = 'none'
  container.appendChild(renderer.domElement)

  const textures = new Set<Texture>()
  const track = (t: Texture) => void textures.add(t)

  const scene = new Scene()
  scene.background = new Color(0x050302)
  const pmrem = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const envMap = pmrem.fromScene(room, 0.04).texture
  room.dispose()
  scene.environment = envMap
  scene.environmentIntensity = 0.28

  const camera = new PerspectiveCamera(55, 1, 0.05, 100)
  camera.position.copy(SHOTS.overview.pos)

  const M = makeMaterials()
  scene.add(buildShell(M))
  const consoleParts = buildConsole(M, track)
  scene.add(consoleParts.group)
  const lever = consoleParts.lever
  const rotor = buildRotor(M)
  scene.add(rotor.group)
  const doors = buildDoors(M, track)
  scene.add(doors.group)
  scene.add(buildLibrary(M))
  scene.add(buildChalkboard(M, track))
  scene.add(buildHobbies(M, track))
  scene.add(buildFamily(M, track))
  scene.add(buildGarage(M, track))
  const props = buildProps(M, track)
  scene.add(props.group)

  // Lights.
  scene.add(new HemisphereLight(0xffd9a8, 0x2a1a10, 0.55))
  scene.add(new AmbientLight(0xffffff, 0.08))
  const rotorLight = new PointLight(0xffa64a, 14, 0, 1)
  rotorLight.position.set(0, 2.7, 0)
  scene.add(rotorLight)
  const coreLight = new PointLight(0xff9a3c, 3, 5, 1.5)
  coreLight.position.set(0, 0.9, 0)
  scene.add(coreLight)
  const libraryLight = new PointLight(0xffc98a, 10, 9, 1.2)
  libraryLight.position.copy(polar(8.6, 180, 6.6))
  scene.add(libraryLight)
  // Where the armchair corner's floor lamp ends up in the room.
  const corner = new Object3D()
  corner.position.copy(polar(8.8, 90, 0))
  faceCentre(corner, 90)
  corner.updateMatrixWorld()
  const lampAt = corner.localToWorld(new Vector3(-0.7, 1.55, -0.75))
  const hobbyLamp = new PointLight(0xffb860, 5, 6, 1.2)
  hobbyLamp.position.copy(lampAt)
  scene.add(hobbyLamp)
  const familyLamp = new PointLight(0xffb860, 4, 5, 1.2)
  familyLamp.position.copy(polar(9.1, 133, 1.3))
  scene.add(familyLamp)
  const doorLight = new PointLight(0xa8ccff, 4, 7, 1.2)
  doorLight.position.copy(polar(ROOM_R - 1.4, 0, 2.4))
  scene.add(doorLight)
  const chalkLight = new PointLight(0xffd2a0, 4, 6, 1.2)
  chalkLight.position.copy(polar(7, 270, 3.2))
  scene.add(chalkLight)
  // Under the gallery (cheese cave and workbench), and by the piano.
  const underLight = new PointLight(0xffc98a, 5, 7, 1.2)
  underLight.position.copy(polar(9.6, 180, 2.6))
  scene.add(underLight)
  const pianoLight = new PointLight(0xffc98a, 2, 5, 1.2)
  pianoLight.position.copy(polar(8.4, 330, 2.8))
  scene.add(pianoLight)
  // Cool white over the car, as from the garage's strip lights.
  const garageLight = new PointLight(0xe4eeff, 5, 7, 1.2)
  garageLight.position.copy(APTERA_AT).setY(GARAGE_DOOR_H - 0.4)
  scene.add(garageLight)

  // Halos.
  const glow = glowTexture()
  track(glow)
  const rotorHalo = glowSprite(glow, 0xff9a3c, 2.6)
  rotorHalo.position.set(0, 2.75, 0)
  scene.add(rotorHalo)
  const lampHalo = glowSprite(glow, 0xffb860, 0.9)
  lampHalo.position.copy(lampAt)
  scene.add(lampHalo)

  // Beacons over each zone: a slowly turning ring of circle script.
  const beacons = new Map<ZoneId, Sprite>()
  let seed = 3
  for (const [zone, pos] of Object.entries(BEACONS) as [ZoneId, Vector3][]) {
    const tex = beaconTexture(seed++)
    track(tex)
    const s = new Sprite(
      new SpriteMaterial({
        map: tex,
        color: 0xffc27a,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: AdditiveBlending,
      }),
    )
    s.position.copy(pos)
    s.scale.setScalar(0.55)
    s.userData.zone = zone
    s.userData.home = pos.clone()
    scene.add(s)
    beacons.set(zone, s)
  }

  // Everything a click can land on, plus what stands in front of it.
  const pickables: Object3D[] = []
  scene.traverse((obj) => {
    if (obj.userData.decor) return
    if (obj instanceof Mesh || obj instanceof Sprite) pickables.push(obj)
  })
  const zoneOf = (obj: Object3D | null): SceneTarget | null => {
    for (let o = obj; o; o = o.parent) {
      if (o.userData.zone) return o.userData.zone as SceneTarget
    }
    return null
  }

  // Post-processing: bloom makes the roundels and rotor glow.
  // Its buffers are multisampled on desktop, to smooth edges.
  const composer = new EffectComposer(
    renderer,
    new WebGLRenderTarget(1, 1, {
      type: HalfFloatType,
      samples: touch ? 0 : 4,
    }),
  )
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new Vector2(1, 1), 0.45, 0.45, 0.9)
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
  controls.minDistance = 1.2
  controls.maxDistance = 10.5
  controls.minPolarAngle = 0.3
  controls.maxPolarAngle = 2.3
  controls.autoRotateSpeed = 0.5
  controls.update()

  // ---- sizing and the panel inset
  let width = 1
  let height = 1
  const inset = { x: 0, y: 0, tx: 0, ty: 0 }
  const applyView = () => {
    camera.aspect = width / height
    // Tall phone screens get a wider lens so the room still fits.
    camera.fov = camera.aspect < 1 ? 72 : 55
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
  // The room turns from the start, and again 4 s after the last drag.
  let lastInteraction = -Infinity
  let view: View = 'overview'
  let flight: {
    from: Shot
    to: Shot
    t: number
    duration: number
  } | null = null
  const focus = (next: View) => {
    view = next
    // What empty space means (step back, or nothing) has changed.
    pointerDirty = true
    const to = next === 'overview' ? overviewFrom(camera.position) : SHOTS[next]
    // Back in the overview, the room starts turning again straight away.
    if (next === 'overview') lastInteraction = -Infinity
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
      duration: 1.7,
    }
    controls.enabled = false
  }
  const flyStep = (dt: number) => {
    if (!flight) return
    flight.t = Math.min(1, flight.t + dt / flight.duration)
    const k = ease(flight.t)
    // Travel round the rotor (in cylindrical coordinates), not through it.
    const { from, to } = flight
    const a0 = Math.atan2(from.pos.x, from.pos.z)
    let a1 = Math.atan2(to.pos.x, to.pos.z)
    if (a1 - a0 > Math.PI) a1 -= Math.PI * 2
    if (a0 - a1 > Math.PI) a1 += Math.PI * 2
    const r0 = Math.hypot(from.pos.x, from.pos.z)
    const r1 = Math.hypot(to.pos.x, to.pos.z)
    const swing = Math.min(1, Math.abs(a1 - a0) / Math.PI) * 1.4
    const r = MathUtils.lerp(r0, r1, k) + Math.sin(Math.PI * k) * swing
    const a = MathUtils.lerp(a0, a1, k)
    camera.position.set(
      r * Math.sin(a),
      MathUtils.lerp(from.pos.y, to.pos.y, k),
      r * Math.cos(a),
    )
    controls.target.lerpVectors(from.target, to.target, k)
    camera.lookAt(controls.target)
    if (flight.t >= 1) {
      flight = null
      controls.enabled = true
      controls.update()
    }
  }

  const keepInside = () => {
    const p = camera.position
    const r = Math.hypot(p.x, p.z)
    const maxR = ROOM_R - 0.8
    if (r > maxR) {
      p.x *= maxR / r
      p.z *= maxR / r
    }
    // Not inside the console or the rotor column.
    const minR = p.y < 2.2 ? 2.3 : 0.9
    if (r < minR && r > 0.0001) {
      p.x *= minR / r
      p.z *= minR / r
    }
    p.y = MathUtils.clamp(p.y, 0.7, 8.5)
  }

  // ---- the overview turns by itself, pausing while someone drags
  const onControlStart = () => {
    lastInteraction = performance.now()
  }
  controls.addEventListener('start', onControlStart)

  // ---- picking
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  let pointerInside = false
  let pointerDirty = false
  let hovered: HoverTarget | null = null
  const zoomedIn = () => view !== 'overview' && view !== 'exit'
  const pick = (): SceneTarget | null => {
    raycaster.setFromCamera(pointer, camera)
    const hits = raycaster.intersectObjects(pickables, false)
    for (const hit of hits) {
      if (!hit.object.visible) continue
      return zoneOf(hit.object)
    }
    return null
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

  // ---- take-off
  let takeOff = -1
  const TAKE_OFF_TIME = 5

  // ---- loop
  let frame = 0
  let last = performance.now()
  let elapsed = 0
  let rotorPhase = 0
  let doorOpen = 0
  let running = true
  let contextLost = false
  const tick = (now: number) => {
    if (!running) return
    frame = requestAnimationFrame(tick)
    try {
      step(now)
    } catch (error) {
      // A broken frame would fail again 60 times a second: stop instead.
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

    // Take-off: everything surges, then settles.
    let surge = 0
    if (takeOff >= 0) {
      takeOff += dt
      surge = Math.sin(Math.PI * Math.min(1, takeOff / TAKE_OFF_TIME))
      if (takeOff >= TAKE_OFF_TIME) takeOff = -1
    }

    const motion = options.reducedMotion ? 0.35 : 1
    rotorPhase += dt * (1.1 + surge * 4) * motion
    const travel = 0.5 + 0.5 * Math.sin(rotorPhase)
    rotor.lower.position.y = rotor.bottom + 0.5 + travel * 0.4
    rotor.upper.position.y = rotor.top - 0.5 - travel * 0.4
    rotor.lower.rotation.y += dt * 0.2 * motion
    rotor.upper.rotation.y -= dt * 0.2 * motion
    const pulse = 0.85 + 0.15 * Math.sin(rotorPhase * 2)
    rotorLight.intensity =
      14 * pulse + surge * 24 * (0.6 + 0.4 * Math.sin(elapsed * 23))
    rotorHalo.material.opacity = 0.35 + 0.15 * pulse + surge * 0.4
    M.warmGlow.emissiveIntensity =
      1.5 + surge * 2.5 * (0.5 + 0.5 * Math.sin(elapsed * 17))
    bloom.strength = 0.45 + surge * 0.5

    // The doors open while their zone is in view.
    const doorGoal = view === 'doors' || view === 'exit' ? 1 : 0
    doorOpen +=
      (doorGoal - doorOpen) *
      Math.min(1, dt * (options.reducedMotion ? 20 : 2.5))
    // The take-off lever: pulled at the start of take-off, back at the end.
    const pulled = takeOff >= 0 && takeOff < TAKE_OFF_TIME - 0.6
    const leverGoal = pulled ? LEVER_PULLED : LEVER_REST
    lever.pivot.rotation.x +=
      (leverGoal - lever.pivot.rotation.x) * Math.min(1, dt * 9)
    lever.knobMat.emissiveIntensity =
      hovered === 'lever' ? 3.5 : 1.8 + 0.8 * Math.sin(elapsed * 3) * motion
    // The arcade's Start button blinks once the arcade is in view.
    props.arcadeStart.emissiveIntensity =
      view === 'arcade'
        ? hovered === 'arcadeStart' || Math.sin(elapsed * 6) > 0
          ? 1.4
          : 0.3
        : 0.6
    doors.left.rotation.y = -doorOpen * deg(75)
    doors.right.rotation.y = doorOpen * deg(75)

    for (const [zone, beacon] of beacons) {
      const home = beacon.userData.home as Vector3
      beacon.visible = view !== zone
      beacon.position.y =
        home.y + Math.sin(elapsed * 1.6 + home.x) * 0.06 * motion
      beacon.material.rotation += dt * 0.4 * motion
      const goal = hovered === zone ? 0.8 : 0.55
      beacon.scale.setScalar(
        beacon.scale.x + (goal - beacon.scale.x) * Math.min(1, dt * 10),
      )
      beacon.material.opacity = hovered === zone ? 1 : 0.8
    }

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
        now - lastInteraction > 4000
      // Pass the frame time so the turning speed doesn't depend on the
      // screen's frame rate.
      controls.update(dt)
      keepInside()
    }

    if (pointerDirty && !flight) {
      pointerDirty = false
      const next = pointerInside
        ? (pick() ?? (zoomedIn() ? 'room' : null))
        : null
      if (next !== hovered) {
        hovered = next
        canvas.style.cursor =
          next === 'room' ? 'zoom-out' : next ? 'pointer' : ''
        options.onHover(next)
      }
    }

    // Shake the camera during take-off, without disturbing the controls.
    let shaken: Vector3 | null = null
    if (surge > 0 && !options.reducedMotion) {
      shaken = camera.position.clone()
      camera.position.x += (Math.random() - 0.5) * 0.06 * surge
      camera.position.y += (Math.random() - 0.5) * 0.06 * surge
    }
    composer.render()
    if (shaken) camera.position.copy(shaken)
  }
  precompile(renderer, composer, scene, camera)
  frame = requestAnimationFrame(tick)

  // Phones can take the GPU away, for example after the tab sat in the
  // background. Stop drawing and let the page restart the room.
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
    takeOff() {
      if (takeOff < 0) takeOff = 0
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
        if (obj instanceof Mesh || obj instanceof Sprite) {
          geometries.add(obj.geometry)
          const mats = Array.isArray(obj.material)
            ? obj.material
            : [obj.material]
          for (const m of mats) materials.add(m)
        }
      })
      for (const g of geometries) g.dispose()
      for (const m of materials) {
        const map = (m as MeshStandardMaterial).map
        if (map) map.dispose()
        m.dispose()
      }
      for (const t of textures) t.dispose()
      envMap.dispose()
      pmrem.dispose()
      bloom.dispose()
      composer.dispose()
      // Hand the GPU context back now, not whenever garbage collection runs:
      // browsers only allow a handful at once.
      if (!contextLost) renderer.forceContextLoss()
      renderer.dispose()
      canvas.remove()
    },
  }
}
