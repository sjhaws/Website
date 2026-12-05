import {
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three'
import { seeded } from '../../about/tardis/kit.ts'

// The bridge's surfaces, drawn on canvases: console screens in the style of
// 24th-century starship displays (black, with rounded bars of colour), the
// panelled walls and the carpet. No image files.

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

export const LCARS = {
  orange: '#ff9c33',
  peach: '#ffcc99',
  lilac: '#cc99cc',
  blue: '#8fa8ff',
  sky: '#99ccff',
  red: '#e2574c',
  gold: '#ffbb44',
}
const SCREEN_COLOURS = [
  LCARS.orange,
  LCARS.peach,
  LCARS.lilac,
  LCARS.blue,
  LCARS.sky,
  LCARS.gold,
]

/** A console screen: an elbow frame, rows of buttons and a few readouts. */
export function screenTexture(seed: number, width = 512, height = 256) {
  const { el, ctx } = canvas(width, height)
  const rand = seeded(seed)
  const colour = () =>
    SCREEN_COLOURS[Math.floor(rand() * SCREEN_COLOURS.length)]
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)
  const pad = width * 0.03
  const bar = height * 0.09
  // The elbow: a bar down the left that sweeps round into one along the top.
  ctx.fillStyle = colour()
  ctx.beginPath()
  ctx.moveTo(pad, height - pad)
  ctx.lineTo(pad, pad + bar * 1.5)
  ctx.quadraticCurveTo(pad, pad, pad + bar * 1.5, pad)
  ctx.lineTo(width * 0.62, pad)
  ctx.lineTo(width * 0.62, pad + bar)
  ctx.lineTo(pad + bar * 2.6, pad + bar)
  ctx.quadraticCurveTo(
    pad + bar * 1.6,
    pad + bar,
    pad + bar * 1.6,
    pad + bar * 2,
  )
  ctx.lineTo(pad + bar * 1.6, height - pad)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = colour()
  ctx.beginPath()
  ctx.roundRect(width * 0.64, pad, width - pad - width * 0.64, bar, bar / 2)
  ctx.fill()

  // Rows of rounded buttons.
  const left = pad + bar * 2.4
  const rows = 4 + Math.floor(rand() * 2)
  const rowH = (height - pad * 2 - bar * 1.8) / rows
  for (let r = 0; r < rows; r++) {
    let x = left
    const y = pad + bar * 1.8 + r * rowH
    while (x < width - pad - 30) {
      const w = 34 + rand() * 70
      if (x + w > width - pad) break
      if (rand() < 0.75) {
        ctx.fillStyle = colour()
        ctx.beginPath()
        ctx.roundRect(x, y, w, rowH * 0.62, rowH * 0.31)
        ctx.fill()
        if (rand() < 0.5) {
          ctx.fillStyle = '#000'
          ctx.font = `bold ${Math.round(rowH * 0.34)}px sans-serif`
          ctx.fillText(
            String(Math.floor(rand() * 9000) + 100),
            x + w - rowH * 1.3,
            y + rowH * 0.45,
          )
        }
      }
      x += w + 8
    }
  }
  return toTexture(el)
}

/** The bridge's walls: pale panels with a blue band and dark seams. */
export function wallTexture(repeatX: number) {
  const { el, ctx } = canvas(256, 256)
  ctx.fillStyle = '#a8977f'
  ctx.fillRect(0, 0, 256, 256)
  const grad = ctx.createLinearGradient(0, 0, 256, 0)
  grad.addColorStop(0, 'rgba(255,255,255,0.06)')
  grad.addColorStop(1, 'rgba(0,0,0,0.08)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 256, 256)
  // A blue band at waist height and a darker skirting.
  ctx.fillStyle = '#4c5a78'
  ctx.fillRect(0, 150, 256, 12)
  ctx.fillStyle = '#6e6152'
  ctx.fillRect(0, 226, 256, 30)
  // Panel seams.
  ctx.strokeStyle = 'rgba(40, 30, 20, 0.45)'
  ctx.lineWidth = 2
  ctx.strokeRect(1, 1, 254, 140)
  ctx.beginPath()
  ctx.moveTo(0, 170)
  ctx.lineTo(256, 170)
  ctx.moveTo(128, 170)
  ctx.lineTo(128, 226)
  ctx.stroke()
  return toTexture(el, repeatX, 1)
}

/** Grey carpet with a fine weave. */
export function carpetTexture(repeat: number) {
  const { el, ctx } = canvas(128, 128)
  ctx.fillStyle = '#5b5e66'
  ctx.fillRect(0, 0, 128, 128)
  const rand = seeded(5)
  for (let i = 0; i < 1400; i++) {
    const v = 70 + Math.floor(rand() * 40)
    ctx.fillStyle = `rgba(${v}, ${v + 2}, ${v + 10}, 0.5)`
    ctx.fillRect(rand() * 128, rand() * 128, 1.5, 1.5)
  }
  return toTexture(el, repeat, repeat)
}

/** The brass dedication plaque, with the registry the visitor needs. */
export function plaqueTexture() {
  const { el, ctx } = canvas(512, 340)
  const brass = ctx.createLinearGradient(0, 0, 512, 340)
  brass.addColorStop(0, '#d8b46a')
  brass.addColorStop(0.5, '#b38a45')
  brass.addColorStop(1, '#8a6631')
  ctx.fillStyle = brass
  ctx.fillRect(0, 0, 512, 340)
  ctx.strokeStyle = '#5a3f1a'
  ctx.lineWidth = 6
  ctx.strokeRect(14, 14, 484, 312)
  ctx.fillStyle = '#3a2810'
  ctx.textAlign = 'center'
  ctx.font = 'bold 44px sans-serif'
  ctx.fillText('U.S.S. DEFIANT', 256, 92)
  ctx.font = 'bold 64px sans-serif'
  ctx.fillText('NX-74205', 256, 172)
  ctx.font = '22px sans-serif'
  ctx.fillText('DEFIANT CLASS', 256, 222)
  ctx.fillText('STARFLEET ADVANCED STARSHIP', 256, 262)
  ctx.fillText('DESIGN BUREAU', 256, 292)
  return toTexture(el)
}

/** The turbolift door: blue-grey with a stripe and a label. */
export function doorTexture() {
  const { el, ctx } = canvas(256, 512)
  ctx.fillStyle = '#56637d'
  ctx.fillRect(0, 0, 256, 512)
  ctx.fillStyle = '#48546b'
  ctx.fillRect(122, 0, 12, 512)
  ctx.fillStyle = '#6b7896'
  ctx.fillRect(30, 250, 70, 14)
  ctx.fillRect(156, 250, 70, 14)
  ctx.fillStyle = '#c8442f'
  ctx.fillRect(60, 40, 136, 26)
  ctx.fillStyle = '#fff'
  ctx.font = 'bold 16px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText('TURBOLIFT', 128, 59)
  return toTexture(el)
}
