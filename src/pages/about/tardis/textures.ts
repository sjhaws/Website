import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'

// Every surface pattern in the console room is drawn here on a canvas, so the
// page ships no image files for the 3D scene.

function canvas(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2D canvas unavailable')
  return { el, ctx }
}

function toTexture(el: HTMLCanvasElement, repeatX = 1, repeatY = 1): Texture {
  const texture = new CanvasTexture(el)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  if (repeatX !== 1 || repeatY !== 1) {
    texture.wrapS = RepeatWrapping
    texture.wrapT = RepeatWrapping
    texture.repeat.set(repeatX, repeatY)
  }
  return texture
}

function hexPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i + Math.PI / 6
    const x = cx + r * Math.cos(a)
    const y = cy + r * Math.sin(a)
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
}

/** Bronze hexagon panelling for the walls. Tiles seamlessly. */
export function hexWallTexture(repeatX: number, repeatY: number) {
  const size = 256
  const { el, ctx } = canvas(size, size)
  ctx.fillStyle = '#2a1d12'
  ctx.fillRect(0, 0, size, size)
  // A hex grid whose period matches the canvas: two columns, two rows.
  const r = size / 4 / Math.cos(Math.PI / 6)
  const w = size / 2
  const h = r * 1.5
  for (let row = -1; row < size / h + 1; row++) {
    for (let col = -1; col < 3; col++) {
      const cx = col * w + (row % 2 ? w / 2 : 0)
      const cy = row * h
      const grad = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r)
      grad.addColorStop(0, '#8a5a32')
      grad.addColorStop(0.5, '#5e3d22')
      grad.addColorStop(1, '#3a2614')
      hexPath(ctx, cx, cy, r - 6)
      ctx.fillStyle = grad
      ctx.fill()
      ctx.lineWidth = 3
      ctx.strokeStyle = '#b07a45'
      ctx.stroke()
      hexPath(ctx, cx, cy, r * 0.45)
      ctx.strokeStyle = 'rgba(20, 12, 6, 0.7)'
      ctx.lineWidth = 4
      ctx.stroke()
    }
  }
  return toTexture(el, repeatX, repeatY)
}

/** Dark perforated metal for the floor. */
export function floorTexture(repeat: number) {
  const size = 128
  const { el, ctx } = canvas(size, size)
  ctx.fillStyle = '#1b1c1f'
  ctx.fillRect(0, 0, size, size)
  ctx.fillStyle = '#07080a'
  for (let y = 8; y < size; y += 16) {
    for (let x = 8; x < size; x += 16) {
      ctx.beginPath()
      ctx.arc(x, y, 3.2, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.strokeStyle = '#2c2e33'
  ctx.lineWidth = 2
  ctx.strokeRect(0, 0, size, size)
  return toTexture(el, repeat, repeat)
}

/** Circles-and-arcs script, loosely like the swirls on a Time Lord console. */
export function circleScript(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  seed: number,
) {
  let s = seed
  const rand = () => {
    s = (s * 9301 + 49297) % 233280
    return s / 233280
  }
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2)
  ctx.stroke()
  const n = 3 + Math.floor(rand() * 4)
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2
    const d = r * (0.3 + rand() * 0.4)
    const cr = r * (0.12 + rand() * 0.18)
    ctx.beginPath()
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, cr, 0, Math.PI * 2)
    ctx.stroke()
    if (rand() > 0.5) {
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * (d + cr), cy + Math.sin(a) * (d + cr))
      ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82)
      ctx.stroke()
    }
    if (rand() > 0.6) {
      ctx.beginPath()
      ctx.arc(
        cx + Math.cos(a) * d,
        cy + Math.sin(a) * d,
        cr * 0.25,
        0,
        Math.PI * 2,
      )
      ctx.fill()
    }
  }
}

/** The chalkboard, written with the same list as the Toolkit zone. */
export function chalkboardTexture() {
  const W = 1024
  const H = 640
  const { el, ctx } = canvas(W, H)
  ctx.fillStyle = '#1f2b25'
  ctx.fillRect(0, 0, W, H)
  // Smudges left by an eraser.
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.03})`
    ctx.beginPath()
    ctx.ellipse(
      Math.random() * W,
      Math.random() * H,
      40 + Math.random() * 120,
      10 + Math.random() * 30,
      Math.random() * Math.PI,
      0,
      Math.PI * 2,
    )
    ctx.fill()
  }
  const chalk = 'rgba(240, 238, 225, 0.92)'
  ctx.fillStyle = chalk
  ctx.strokeStyle = chalk
  ctx.lineCap = 'round'
  const hand = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
  ctx.font = `bold 56px ${hand}`
  ctx.fillText('Toolkit', 60, 90)
  ctx.lineWidth = 4
  ctx.beginPath()
  ctx.moveTo(56, 106)
  ctx.lineTo(300, 100)
  ctx.stroke()

  const left = [
    'HR → HRIS → IT',
    'System admin',
    'IT management',
    'Project management',
    'Linux',
  ]
  const right = ['NetSuite', 'Workday', 'Active Directory', '(hybrid!)', 'AR']
  ctx.font = `34px ${hand}`
  left.forEach((t, i) => ctx.fillText(t, 70, 175 + i * 58))
  right.forEach((t, i) => ctx.fillText(t, 560, 175 + i * 58))
  ctx.font = `28px ${hand}`
  ctx.fillText('Bigger on the inside?', 600, 560)
  ctx.beginPath()
  ctx.moveTo(530, 140)
  ctx.lineTo(520, 450)
  ctx.lineWidth = 2
  ctx.stroke()

  ctx.lineWidth = 3
  circleScript(ctx, 200, 520, 70, 7)
  circleScript(ctx, 385, 545, 45, 13)
  return toTexture(el)
}

/** The console's scanner screen. */
export function scannerTexture(lines: string[]) {
  const W = 512
  const H = 320
  const { el, ctx } = canvas(W, H)
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, '#0d2a33')
  grad.addColorStop(1, '#061217')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = 'rgba(120, 220, 255, 0.25)'
  ctx.lineWidth = 1
  for (let y = 0; y < H; y += 4) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(W, y)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(120, 220, 255, 0.6)'
  ctx.lineWidth = 2
  circleScript(ctx, 420, 220, 70, 3)
  ctx.fillStyle = '#9fe8ff'
  ctx.font = 'bold 30px "Courier New", monospace'
  ctx.fillText(lines[0] ?? '', 24, 52)
  ctx.font = '22px "Courier New", monospace'
  lines.slice(1).forEach((t, i) => ctx.fillText(t, 24, 96 + i * 32))
  return toTexture(el)
}

/** Brushed-copper detail for console panels, with dials drawn on. */
export function consolePanelTexture(seed: number) {
  const W = 256
  const H = 256
  const { el, ctx } = canvas(W, H)
  const grad = ctx.createLinearGradient(0, 0, W, H)
  grad.addColorStop(0, '#9c6a3c')
  grad.addColorStop(1, '#5a3a1f')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 80; i++) {
    ctx.strokeStyle = `rgba(255,220,180,${Math.random() * 0.06})`
    ctx.beginPath()
    const y = Math.random() * H
    ctx.moveTo(0, y)
    ctx.lineTo(W, y + Math.random() * 6 - 3)
    ctx.stroke()
  }
  ctx.strokeStyle = 'rgba(30, 18, 8, 0.8)'
  ctx.fillStyle = 'rgba(30, 18, 8, 0.8)'
  ctx.lineWidth = 3
  circleScript(ctx, W / 2, H * 0.55, 70, seed)
  ctx.strokeRect(10, 10, W - 20, H - 20)
  return toTexture(el)
}

/** A warm, softly lit photo for the sideboard frames. No real photos. */
export function photoTexture(hue: number, figures: number) {
  const W = 192
  const H = 256
  const { el, ctx } = canvas(W, H)
  const grad = ctx.createLinearGradient(0, 0, 0, H)
  grad.addColorStop(0, `hsl(${hue}, 45%, 62%)`)
  grad.addColorStop(1, `hsl(${hue + 30}, 35%, 30%)`)
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = 'rgba(25, 18, 14, 0.75)'
  for (let i = 0; i < figures; i++) {
    const x = ((i + 1) * W) / (figures + 1)
    const tall = i < 2 ? 1 : 0.7
    const top = H - 150 * tall
    ctx.beginPath()
    ctx.arc(x, top, 16 * tall, 0, Math.PI * 2)
    ctx.fill()
    ctx.beginPath()
    ctx.ellipse(x, H - 40 * tall, 22 * tall, 90 * tall, 0, 0, Math.PI * 2)
    ctx.fill()
  }
  return toTexture(el)
}

/** The inside of the police-box-style doors: panels and frosted windows. */
export function doorTexture() {
  const W = 256
  const H = 512
  const { el, ctx } = canvas(W, H)
  ctx.fillStyle = '#10264a'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#081530'
  ctx.lineWidth = 10
  ctx.strokeRect(5, 5, W - 10, H - 10)
  // Window, six panes.
  ctx.fillStyle = '#d8e6f2'
  const wx = 30
  const wy = 30
  const ww = W - 60
  const wh = 150
  ctx.fillRect(wx, wy, ww, wh)
  ctx.strokeStyle = '#10264a'
  ctx.lineWidth = 8
  for (let i = 1; i < 3; i++) {
    ctx.beginPath()
    ctx.moveTo(wx + (ww / 3) * i, wy)
    ctx.lineTo(wx + (ww / 3) * i, wy + wh)
    ctx.stroke()
  }
  ctx.beginPath()
  ctx.moveTo(wx, wy + wh / 2)
  ctx.lineTo(wx + ww, wy + wh / 2)
  ctx.stroke()
  // Lower panels.
  ctx.strokeStyle = '#081530'
  ctx.lineWidth = 6
  for (let i = 0; i < 3; i++) {
    ctx.strokeRect(30, 210 + i * 97, W - 60, 80)
  }
  return toTexture(el)
}

/** A soft round glow, used for sprites and halos. */
export function glowTexture() {
  const size = 128
  const { el, ctx } = canvas(size, size)
  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  )
  grad.addColorStop(0, 'rgba(255,255,255,1)')
  grad.addColorStop(0.25, 'rgba(255,255,255,0.6)')
  grad.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  return toTexture(el)
}

/** A glowing circle-script ring, used as the clickable beacon over a zone. */
export function beaconTexture(seed: number) {
  const size = 256
  const { el, ctx } = canvas(size, size)
  ctx.strokeStyle = 'rgba(255, 200, 120, 1)'
  ctx.fillStyle = 'rgba(255, 200, 120, 1)'
  ctx.lineWidth = 6
  ctx.shadowColor = 'rgba(255, 170, 60, 1)'
  ctx.shadowBlur = 12
  circleScript(ctx, size / 2, size / 2, size * 0.4, seed)
  return toTexture(el)
}

/** Deep space, seen through the doors when they open. */
export function starfieldTexture() {
  const W = 512
  const H = 640
  const { el, ctx } = canvas(W, H)
  ctx.fillStyle = '#02030a'
  ctx.fillRect(0, 0, W, H)
  const nebula = ctx.createRadialGradient(
    W * 0.65,
    H * 0.35,
    10,
    W * 0.6,
    H * 0.4,
    W * 0.7,
  )
  nebula.addColorStop(0, 'rgba(120, 70, 200, 0.55)')
  nebula.addColorStop(0.45, 'rgba(40, 90, 180, 0.25)')
  nebula.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = nebula
  ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 500; i++) {
    const b = Math.random()
    ctx.fillStyle = `rgba(255, ${230 + b * 25}, ${200 + b * 55}, ${0.3 + b * 0.7})`
    const r = b > 0.97 ? 2.2 : b > 0.85 ? 1.3 : 0.7
    ctx.beginPath()
    ctx.arc(Math.random() * W, Math.random() * H, r, 0, Math.PI * 2)
    ctx.fill()
  }
  return toTexture(el)
}

/** A little pixel landscape for the retro TV in the armchair corner. */
export function retroScreenTexture() {
  const px = 8
  const cols = 32
  const rows = 24
  const { el, ctx } = canvas(cols * px, rows * px)
  const cell = (x: number, y: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(x * px, y * px, px, px)
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) cell(x, y, y < 16 ? '#3b6cff' : '#43b047')
  }
  // Sun, hills, a hero and a coin.
  for (let y = 2; y < 6; y++)
    for (let x = 24; x < 28; x++) cell(x, y, '#fbd000')
  for (let x = 0; x < cols; x++) {
    const h = Math.round(3 + 2 * Math.sin(x / 3))
    for (let y = 16 - h; y < 16; y++) cell(x, y, '#2c7a35')
  }
  const hero = ['.RR.', 'RRRR', '.SS.', 'BBBB', 'B..B']
  hero.forEach((row, y) =>
    [...row].forEach((c, x) => {
      const color = { R: '#e52521', S: '#f6c79a', B: '#1d3fa8' }[c]
      if (color) cell(8 + x, 11 + y, color)
    }),
  )
  cell(16, 10, '#fbd000')
  cell(19, 9, '#fbd000')
  return toTexture(el)
}

/** The Linux box's monitor: a terminal. */
export function terminalTexture() {
  const W = 512
  const H = 320
  const { el, ctx } = canvas(W, H)
  ctx.fillStyle = '#0a0f0a'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#5cff7a'
  ctx.font = '20px "Courier New", monospace'
  const lines = [
    'steven@tardis:~$ uptime',
    ' 21:14  up 903 years,  1 user',
    'steven@tardis:~$ sudo apt upgrade',
    'Reading package lists... Done',
    '0 upgraded, 0 newly installed.',
    'steven@tardis:~$ ./print rotor.gcode',
    'Printing... 42%',
    'steven@tardis:~$ █',
  ]
  lines.forEach((t, i) => ctx.fillText(t, 18, 36 + i * 36))
  return toTexture(el)
}

/** The arcade's lit marquee, in the site's own pixel font. */
export function marqueeTexture() {
  const W = 512
  const H = 128
  const { el, ctx } = canvas(W, H)
  const draw = () => {
    const grad = ctx.createLinearGradient(0, 0, 0, H)
    grad.addColorStop(0, '#16083a')
    grad.addColorStop(1, '#3b0f5c')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, W, H)
    ctx.font = '44px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#43b047'
    ctx.fillText('HAWSFUN', W / 2 + 4, H / 2 + 4)
    ctx.fillStyle = '#fbd000'
    ctx.fillText('HAWSFUN', W / 2, H / 2)
  }
  draw()
  const texture = toTexture(el)
  // The font may still be loading; redraw once it is ready.
  document.fonts
    ?.load('44px "Press Start 2P"')
    .then(() => {
      draw()
      texture.needsUpdate = true
    })
    .catch(() => {})
  return texture
}

/** A piano keyboard, seen from above: 4 octaves. */
export function pianoKeysTexture() {
  const whites = 28
  const W = whites * 24
  const H = 96
  const { el, ctx } = canvas(W, H)
  ctx.fillStyle = '#f4f1e8'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#8a8579'
  ctx.lineWidth = 2
  for (let i = 1; i < whites; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 24, 0)
    ctx.lineTo(i * 24, H)
    ctx.stroke()
  }
  ctx.fillStyle = '#141414'
  for (let i = 0; i < whites; i++) {
    // Black keys follow C D (E) F G A (B).
    if ([0, 1, 3, 4, 5].includes(i % 7))
      ctx.fillRect(i * 24 + 16, 0, 15, H * 0.6)
  }
  return toTexture(el)
}

/** Handwritten sheet music on the piano's music rest. */
export function sheetMusicTexture() {
  const W = 256
  const H = 192
  const { el, ctx } = canvas(W, H)
  ctx.fillStyle = '#f3ecd8'
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = '#3a3226'
  ctx.fillStyle = '#3a3226'
  ctx.lineWidth = 1.2
  let s = 5
  const rand = () => (s = (s * 9301 + 49297) % 233280) / 233280
  for (let staff = 0; staff < 4; staff++) {
    const top = 22 + staff * 42
    for (let l = 0; l < 5; l++) {
      ctx.beginPath()
      ctx.moveTo(12, top + l * 5)
      ctx.lineTo(W - 12, top + l * 5)
      ctx.stroke()
    }
    for (let x = 30; x < W - 20; x += 16 + rand() * 8) {
      const y = top + Math.round(rand() * 8) * 2.5
      ctx.beginPath()
      ctx.ellipse(x, y, 3.2, 2.4, -0.4, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.moveTo(x + 3, y)
      ctx.lineTo(x + 3, y - 14)
      ctx.stroke()
    }
  }
  return toTexture(el)
}

/** Text in the site's pixel font, redrawn once the font has loaded. */
function pixelText(
  el: HTMLCanvasElement,
  texture: Texture,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const ctx = el.getContext('2d')
  if (!ctx) return
  draw(ctx)
  document.fonts
    ?.load('16px "Press Start 2P"')
    .then(() => {
      draw(ctx)
      texture.needsUpdate = true
    })
    .catch(() => {})
}

/** The label on the arcade's Start button. */
export function startLabelTexture() {
  const { el } = canvas(256, 96)
  const texture = toTexture(el)
  pixelText(el, texture, (ctx) => {
    ctx.fillStyle = '#c4161c'
    ctx.fillRect(0, 0, 256, 96)
    ctx.fillStyle = '#ffffff'
    ctx.font = '34px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('START', 128, 52)
  })
  return texture
}

/** The arcade's attract screen: the pixel landscape with PRESS START. */
export function arcadeScreenTexture() {
  const base = retroScreenTexture()
  const el = base.image as HTMLCanvasElement
  const landscape = document.createElement('canvas')
  landscape.width = el.width
  landscape.height = el.height
  landscape.getContext('2d')?.drawImage(el, 0, 0)
  pixelText(el, base, (ctx) => {
    ctx.drawImage(landscape, 0, 0)
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)'
    ctx.fillRect(0, el.height * 0.32, el.width, 34)
    ctx.fillStyle = '#fbd000'
    ctx.font = '14px "Press Start 2P", monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('PRESS START', el.width / 2, el.height * 0.32 + 18)
  })
  return base
}

/**
 * The Aptera's paint, wrapped round its body (see garage.ts): across is the
 * way round the body (the middle is the top), down runs nose to tail. Returns
 * the colour and a glow map for the light bars.
 */
export function apteraTextures() {
  const W = 1024
  const H = 512
  const paint = canvas(W, H)
  const lights = canvas(W, H)
  const { ctx } = paint
  // Around the body: 0° is the top, ±90° the sides at mid height.
  const x = (angle: number) => W / 2 + (angle / 360) * W
  const y = (t: number) => t * H
  const band = (
    c: CanvasRenderingContext2D,
    from: number,
    to: number,
    t0: number,
    t1: number,
    radius = 10,
  ) => {
    c.beginPath()
    c.roundRect(x(from), y(t0), x(to) - x(from), y(t1) - y(t0), radius)
    c.fill()
  }

  // Pearl white paint, darker underneath.
  ctx.fillStyle = '#e8ebee'
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = '#2c2f33'
  ctx.fillRect(0, 0, x(-125), H)
  ctx.fillRect(x(125), 0, W - x(125), H)

  // Glass: the wrap-round windscreen and the side windows.
  const glass = ctx.createLinearGradient(0, y(0.2), 0, y(0.6))
  glass.addColorStop(0, '#1d2a33')
  glass.addColorStop(1, '#0a0f13')
  ctx.fillStyle = glass
  band(ctx, -78, 78, 0.205, 0.4, 24)
  for (const s of [-1, 1]) {
    const [a, b] = s < 0 ? [-80, -46] : [46, 80]
    band(ctx, a, b, 0.39, 0.47, 14)
    band(ctx, a + s * 4, b, 0.48, 0.58, 14)
  }

  // Solar panels: the hood, the roof and down the tail.
  const solar = (from: number, to: number, t0: number, t1: number) => {
    ctx.fillStyle = '#0f1a30'
    band(ctx, from, to, t0, t1, 12)
    ctx.strokeStyle = 'rgba(90, 120, 170, 0.55)'
    ctx.lineWidth = 1
    for (let gx = x(from) + 9; gx < x(to) - 4; gx += 9) {
      ctx.beginPath()
      ctx.moveTo(gx, y(t0) + 3)
      ctx.lineTo(gx, y(t1) - 3)
      ctx.stroke()
    }
    for (let gy = y(t0) + 9; gy < y(t1) - 4; gy += 9) {
      ctx.beginPath()
      ctx.moveTo(x(from) + 3, gy)
      ctx.lineTo(x(to) - 3, gy)
      ctx.stroke()
    }
  }
  solar(-52, 52, 0.085, 0.19)
  solar(-42, 42, 0.41, 0.6)
  solar(-36, 36, 0.62, 0.9)

  // Door seams.
  ctx.strokeStyle = 'rgba(60, 64, 70, 0.6)'
  ctx.lineWidth = 2
  for (const s of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(x(s * 84), y(0.58))
    ctx.lineTo(x(s * 100), y(0.58))
    ctx.moveTo(x(s * 84), y(0.37))
    ctx.lineTo(x(s * 102), y(0.4))
    ctx.stroke()
  }

  // Light bars: one across the nose and one across the tail.
  const glow = lights.ctx
  glow.fillStyle = '#000'
  glow.fillRect(0, 0, W, H)
  for (const s of [-1, 1]) {
    for (const c of [ctx, glow]) {
      c.fillStyle = '#ffffff'
      band(c, s * 80 - 4, s * 80 + 4, 0, 0.085, 4)
      c.fillStyle = '#ff2a1a'
      band(c, s * 78 - 4, s * 78 + 4, 0.955, 1, 4)
    }
  }

  return { map: toTexture(paint.el), glow: toTexture(lights.el) }
}

/** Yellow and black hazard stripes, for the garage's threshold. */
export function hazardTexture() {
  const { el, ctx } = canvas(512, 32)
  ctx.fillStyle = '#1a1a1a'
  ctx.fillRect(0, 0, 512, 32)
  ctx.fillStyle = '#f2b51c'
  for (let i = -1; i < 17; i++) {
    ctx.beginPath()
    ctx.moveTo(i * 32, 32)
    ctx.lineTo(i * 32 + 16, 32)
    ctx.lineTo(i * 32 + 48, 0)
    ctx.lineTo(i * 32 + 32, 0)
    ctx.fill()
  }
  return toTexture(el)
}
