import {
  BoxGeometry,
  CylinderGeometry,
  DoubleSide,
  Group,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SphereGeometry,
  TorusGeometry,
  type Texture,
} from 'three'
import type { PropId } from '../content.tsx'
import { faceCentre, mesh, polar, seeded, type Materials } from './kit.ts'
import {
  arcadeScreenTexture,
  marqueeTexture,
  pianoKeysTexture,
  sheetMusicTexture,
  startLabelTexture,
  terminalTexture,
} from './textures.ts'

// Personality props: things to discover around the room. Each group is tagged
// with its PropId so hovering and clicking can find it (see content.tsx).
//   35° arcade · 55° water balloons · 168° cheese cave (under the gallery)
//   192° workbench (under the gallery) · 330° piano

type Track = (t: Texture) => void

function placed(id: PropId, r: number, theta: number) {
  const g = new Group()
  g.userData.zone = id
  g.position.copy(polar(r, theta, 0))
  faceCentre(g, theta)
  return g
}

const std = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
  new MeshStandardMaterial(params)

function buildArcade(M: Materials, track: Track) {
  const g = placed('arcade', 9.7, 35)
  g.rotation.y += 0.2
  const cabinet = std({ color: 0x1d2a6b, metalness: 0.2, roughness: 0.45 })
  const trim = std({ color: 0xfbd000, metalness: 0.3, roughness: 0.4 })
  g.add(mesh(new BoxGeometry(0.74, 0.95, 0.62), cabinet, 0, 0.475, -0.05))
  g.add(mesh(new BoxGeometry(0.74, 0.78, 0.46), cabinet, 0, 1.34, -0.13))
  // Yellow edging up the front corners.
  for (const x of [-0.375, 0.375]) {
    g.add(mesh(new BoxGeometry(0.02, 1.9, 0.02), trim, x, 0.95, 0.27))
  }

  const panel = new Group()
  panel.position.set(0, 1.0, 0.24)
  panel.rotation.x = 0.28
  panel.add(mesh(new BoxGeometry(0.74, 0.06, 0.34), M.black))
  panel.add(
    mesh(new CylinderGeometry(0.012, 0.012, 0.1, 8), M.steel, -0.2, 0.08, 0),
  )
  panel.add(
    mesh(
      new SphereGeometry(0.035, 12, 10),
      std({ color: 0xe52521, roughness: 0.3 }),
      -0.2,
      0.14,
      0,
    ),
  )
  const colours = [0xe52521, 0x049cd8, 0x43b047, 0xfbd000]
  colours.forEach((c, i) => {
    panel.add(
      mesh(
        new CylinderGeometry(0.028, 0.028, 0.03, 14),
        std({ color: 0x111111, emissive: c, emissiveIntensity: 1.6 }),
        0.02 + i * 0.08,
        0.04,
        i % 2 ? 0.05 : -0.02,
      ),
    )
  })
  // The Start button: once zoomed in, it opens the games page.
  const startLabel = startLabelTexture()
  track(startLabel)
  const startMat = std({
    map: startLabel,
    emissive: 0xffffff,
    emissiveMap: startLabel,
    emissiveIntensity: 0.6,
    roughness: 0.4,
  })
  const start = new Group()
  start.userData.zone = 'arcadeStart'
  start.position.set(-0.02, 0.03, 0.12)
  start.add(mesh(new BoxGeometry(0.17, 0.025, 0.07), M.black, 0, 0.0125, 0))
  const label = mesh(new PlaneGeometry(0.15, 0.056), startMat, 0, 0.026, 0)
  label.rotation.x = -Math.PI / 2
  start.add(label)
  panel.add(start)
  g.add(panel)

  const screenTex = arcadeScreenTexture()
  track(screenTex)
  const screen = mesh(
    new PlaneGeometry(0.56, 0.42),
    new MeshBasicMaterial({ map: screenTex }),
    0,
    1.38,
    0.15,
  )
  screen.rotation.x = -0.18
  g.add(screen)

  const marquee = marqueeTexture()
  track(marquee)
  const marqueeMat = new MeshBasicMaterial({ map: marquee })
  g.add(
    mesh(
      new BoxGeometry(0.74, 0.22, 0.3),
      [cabinet, cabinet, cabinet, cabinet, marqueeMat, cabinet],
      0,
      1.84,
      -0.02,
    ),
  )
  return { group: g, startMat }
}

function buildBalloons(M: Materials) {
  const g = placed('balloons', 9.3, 55)
  const bucket = std({ color: 0x2f6fd8, metalness: 0.2, roughness: 0.5 })
  const bucketSide = std({
    color: 0x2f6fd8,
    metalness: 0.2,
    roughness: 0.5,
    side: DoubleSide,
  })
  g.add(
    mesh(
      new CylinderGeometry(0.24, 0.19, 0.38, 24, 1, true),
      bucketSide,
      0,
      0.19,
      0,
    ),
  )
  g.add(mesh(new CylinderGeometry(0.19, 0.19, 0.02, 24), bucket, 0, 0.01, 0))
  const handle = mesh(
    new TorusGeometry(0.24, 0.008, 6, 24, Math.PI),
    M.steel,
    0,
    0.38,
    0,
  )
  handle.rotation.y = 0.4
  g.add(handle)

  const colours = [0xe52521, 0xfbd000, 0x43b047, 0x049cd8, 0xff6fb5, 0xff8a1f]
  const balloonGeo = new SphereGeometry(0.075, 14, 10)
  const rand = seeded(21)
  const balloon = (x: number, y: number, z: number) => {
    const b = mesh(
      balloonGeo,
      std({
        color: colours[Math.floor(rand() * colours.length)],
        roughness: 0.25,
        metalness: 0,
      }),
      x,
      y,
      z,
    )
    b.scale.set(1, 1.2, 1)
    b.rotation.set(rand(), rand(), rand())
    g.add(b)
  }
  for (let i = 0; i < 14; i++) {
    const a = rand() * Math.PI * 2
    const d = rand() * 0.14
    balloon(Math.cos(a) * d, 0.3 + rand() * 0.14, Math.sin(a) * d)
  }
  balloon(0.38, 0.075, 0.2)
  balloon(-0.32, 0.075, 0.28)

  // A pump-action water blaster leaning on the bucket.
  const blaster = new Group()
  blaster.position.set(0.35, 0.3, -0.05)
  blaster.rotation.set(0, 0.5, 1.1)
  const neon = std({ color: 0x7cf03a, roughness: 0.35 })
  blaster.add(mesh(new BoxGeometry(0.1, 0.5, 0.07), neon))
  blaster.add(
    mesh(
      new CylinderGeometry(0.07, 0.07, 0.22, 16),
      std({
        color: 0xff8a1f,
        roughness: 0.3,
        transparent: true,
        opacity: 0.85,
      }),
      0,
      0.05,
      0.08,
    ),
  )
  blaster.add(
    mesh(new CylinderGeometry(0.018, 0.018, 0.22, 8), neon, 0, 0.35, 0),
  )
  blaster.add(mesh(new BoxGeometry(0.05, 0.12, 0.05), neon, 0, -0.18, -0.07))
  g.add(blaster)
  return g
}

function buildCheeseCave(M: Materials) {
  const g = placed('cheeseCave', 10.9, 168)
  // An open rack of three shelves.
  for (const x of [-0.66, 0.66]) {
    g.add(mesh(new BoxGeometry(0.05, 1.7, 0.45), M.wood, x, 0.85, 0))
  }
  const shelves = [0.25, 0.8, 1.35]
  for (const y of shelves) {
    g.add(mesh(new BoxGeometry(1.36, 0.04, 0.45), M.wood, 0, y, 0))
  }
  const cheeses = [
    std({ color: 0xf2c14e, roughness: 0.6 }),
    std({ color: 0xe0a530, roughness: 0.6 }),
    std({ color: 0xd8c690, roughness: 0.8 }),
    std({ color: 0xa8241c, roughness: 0.35 }), // red wax
    std({ color: 0x2b2b2b, roughness: 0.4 }), // black wax
  ]
  const rand = seeded(17)
  for (const y of shelves) {
    let x = -0.5
    while (x < 0.5) {
      const r = 0.1 + rand() * 0.06
      const h = 0.08 + rand() * 0.06
      const wheel = mesh(
        new CylinderGeometry(r, r, h, 24),
        cheeses[Math.floor(rand() * cheeses.length)],
        x + r - 0.08,
        y + 0.02 + h / 2,
        (rand() - 0.5) * 0.1,
      )
      g.add(wheel)
      x += r * 2 + 0.06
    }
  }
  // A cheese press beside the rack.
  const press = new Group()
  press.position.set(1.05, 0, 0.1)
  press.add(mesh(new BoxGeometry(0.4, 0.05, 0.4), M.wood, 0, 0.025, 0))
  for (const x of [-0.15, 0.15]) {
    press.add(
      mesh(new CylinderGeometry(0.012, 0.012, 0.6, 8), M.steel, x, 0.32, 0),
    )
  }
  press.add(
    mesh(
      new CylinderGeometry(0.1, 0.1, 0.16, 20),
      std({ color: 0xc7c2b8, metalness: 0.7, roughness: 0.3 }),
      0,
      0.13,
      0,
    ),
  )
  press.add(mesh(new BoxGeometry(0.38, 0.04, 0.1), M.wood, 0, 0.42, 0))
  press.add(mesh(new CylinderGeometry(0.01, 0.01, 0.3, 8), M.steel, 0, 0.5, 0))
  const wheel = mesh(new TorusGeometry(0.06, 0.008, 6, 20), M.steel, 0, 0.64, 0)
  wheel.rotation.x = Math.PI / 2
  press.add(wheel)
  g.add(press)
  return g
}

function buildWorkbench(M: Materials, track: Track) {
  const g = placed('workbench', 10.8, 192)
  g.add(mesh(new BoxGeometry(1.9, 0.05, 0.7), M.darkWood, 0, 0.76, 0))
  for (const x of [-0.9, 0.9]) {
    for (const z of [-0.3, 0.3]) {
      g.add(mesh(new BoxGeometry(0.05, 0.76, 0.05), M.darkMetal, x, 0.38, z))
    }
  }

  // The Linux box: a tower, and a monitor showing a terminal.
  g.add(
    mesh(
      new BoxGeometry(0.22, 0.48, 0.46),
      std({ color: 0x1b1d22, metalness: 0.6, roughness: 0.4 }),
      -0.72,
      0.24,
      0,
    ),
  )
  g.add(
    mesh(
      new BoxGeometry(0.02, 0.02, 0.01),
      std({ color: 0x111111, emissive: 0x40ff80, emissiveIntensity: 3 }),
      -0.72,
      0.42,
      0.235,
    ),
  )
  const term = terminalTexture()
  track(term)
  const monitor = new Group()
  monitor.position.set(-0.35, 0.79, -0.15)
  monitor.rotation.y = 0.25
  monitor.add(mesh(new BoxGeometry(0.2, 0.02, 0.15), M.black, 0, 0.01, 0))
  monitor.add(mesh(new BoxGeometry(0.04, 0.22, 0.04), M.black, 0, 0.12, -0.02))
  monitor.add(mesh(new BoxGeometry(0.62, 0.4, 0.04), M.black, 0, 0.42, 0))
  monitor.add(
    mesh(
      new PlaneGeometry(0.58, 0.36),
      new MeshBasicMaterial({ map: term }),
      0,
      0.42,
      0.021,
    ),
  )
  g.add(monitor)
  g.add(
    mesh(
      new BoxGeometry(0.42, 0.02, 0.14),
      std({ color: 0x2a2a2a, roughness: 0.6 }),
      -0.33,
      0.795,
      0.16,
    ),
  )

  // A 3D printer, partway through a print.
  const printer = new Group()
  printer.position.set(0.45, 0.785, -0.05)
  const frame = std({ color: 0x1a1a1a, metalness: 0.7, roughness: 0.35 })
  printer.add(mesh(new BoxGeometry(0.44, 0.07, 0.44), frame, 0, 0.035, 0))
  printer.add(
    mesh(
      new BoxGeometry(0.32, 0.012, 0.32),
      std({ color: 0x3a3a3a, metalness: 0.3, roughness: 0.5 }),
      0,
      0.1,
      0.02,
    ),
  )
  for (const x of [-0.2, 0.2]) {
    printer.add(mesh(new BoxGeometry(0.03, 0.5, 0.03), frame, x, 0.3, -0.18))
  }
  printer.add(mesh(new BoxGeometry(0.43, 0.03, 0.03), frame, 0, 0.55, -0.18))
  printer.add(mesh(new BoxGeometry(0.43, 0.025, 0.025), frame, 0, 0.25, -0.16))
  printer.add(
    mesh(
      new BoxGeometry(0.06, 0.07, 0.06),
      std({ color: 0x2b2b2b, metalness: 0.5, roughness: 0.4 }),
      0.02,
      0.22,
      -0.12,
    ),
  )
  printer.add(
    mesh(
      new CylinderGeometry(0.035, 0.045, 0.06, 20),
      std({ color: 0xff8a1f, roughness: 0.5 }),
      0.02,
      0.136,
      0.0,
    ),
  )
  printer.add(
    mesh(
      new CylinderGeometry(0.08, 0.08, 0.06, 20),
      std({ color: 0x43b047, roughness: 0.5 }),
      0.17,
      0.62,
      -0.18,
    ).rotateZ(Math.PI / 2),
  )
  g.add(printer)

  // An Aryzon-style AR headset: a fold-out viewer with a phone in it.
  const headset = new Group()
  headset.position.set(0.0, 0.785, 0.2)
  headset.rotation.y = -0.4
  headset.add(
    mesh(
      new BoxGeometry(0.2, 0.08, 0.12),
      std({ color: 0xb08a5a, roughness: 0.9 }),
      0,
      0.04,
      0,
    ),
  )
  const reflector = mesh(
    new PlaneGeometry(0.18, 0.1),
    std({
      color: 0xbfe0ff,
      metalness: 0.6,
      roughness: 0.1,
      transparent: true,
      opacity: 0.45,
      side: DoubleSide,
    }),
    0,
    0.11,
    0.05,
  )
  reflector.rotation.x = -0.6
  headset.add(reflector)
  g.add(headset)
  return g
}

function buildPiano(M: Materials, track: Track) {
  const g = placed('piano', 10.35, 330)
  const lacquer = std({ color: 0x0b0b0c, metalness: 0.3, roughness: 0.18 })
  g.add(mesh(new BoxGeometry(1.5, 1.25, 0.5), lacquer, 0, 0.625, -0.1))
  for (const x of [-0.72, 0.72]) {
    g.add(mesh(new BoxGeometry(0.06, 0.72, 0.45), lacquer, x, 0.36, 0.25))
  }
  g.add(mesh(new BoxGeometry(1.5, 0.06, 0.3), lacquer, 0, 0.7, 0.3))
  const keysTex = pianoKeysTexture()
  track(keysTex)
  const keys = mesh(
    new PlaneGeometry(1.36, 0.16),
    std({ map: keysTex, color: 0xcfcbc0, roughness: 0.55 }),
    0,
    0.732,
    0.36,
  )
  keys.rotation.x = -Math.PI / 2
  g.add(keys)
  // Music rest with an arrangement in progress.
  const music = sheetMusicTexture()
  track(music)
  const rest = new Group()
  rest.position.set(0, 1.0, 0.17)
  rest.rotation.x = -0.25
  rest.add(mesh(new BoxGeometry(0.7, 0.32, 0.02), lacquer))
  rest.add(
    mesh(
      new PlaneGeometry(0.36, 0.27),
      std({ map: music, roughness: 0.8 }),
      -0.17,
      0.01,
      0.012,
    ),
  )
  const second = mesh(
    new PlaneGeometry(0.36, 0.27),
    std({ map: music, roughness: 0.8 }),
    0.19,
    0.01,
    0.012,
  )
  second.rotation.y = -0.08
  rest.add(second)
  g.add(rest)
  // Brass candle sconces, and the bench.
  for (const x of [-0.6, 0.6]) {
    g.add(
      mesh(new CylinderGeometry(0.03, 0.04, 0.05, 12), M.brass, x, 1.27, 0.0),
    )
  }
  g.add(mesh(new BoxGeometry(0.9, 0.07, 0.36), lacquer, 0, 0.5, 0.82))
  for (const x of [-0.4, 0.4]) {
    for (const z of [0.68, 0.96]) {
      g.add(mesh(new BoxGeometry(0.04, 0.47, 0.04), lacquer, x, 0.235, z))
    }
  }
  return g
}

export function buildProps(M: Materials, track: Track) {
  const g = new Group()
  const arcade = buildArcade(M, track)
  g.add(arcade.group)
  g.add(buildBalloons(M))
  g.add(buildCheeseCave(M))
  g.add(buildWorkbench(M, track))
  g.add(buildPiano(M, track))
  return { group: g, arcadeStart: arcade.startMat }
}
