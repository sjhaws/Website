import {
  DoubleSide,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'

// Shared measurements, helpers and materials for building the console room.

export const ROOM_R = 12
export const WALL_H = 7
export const GALLERY_Y = 4.2
export const PLATFORM_Y = 0.5
export const DECK_TOP = 1.78

export const deg = MathUtils.degToRad

export function polar(r: number, thetaDeg: number, y: number) {
  const t = deg(thetaDeg)
  return new Vector3(r * Math.sin(t), y, r * Math.cos(t))
}

/** Turn an object at angle θ so its local +z faces the middle of the room. */
export function faceCentre(obj: Object3D, thetaDeg: number) {
  obj.rotation.y = deg(thetaDeg) + Math.PI
}

export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function mesh(
  geometry: BufferGeometry,
  material: Material | Material[],
  x = 0,
  y = 0,
  z = 0,
) {
  const m = new Mesh(geometry, material)
  m.position.set(x, y, z)
  return m
}

/** Decorations that should never block a click on what is behind them. */
export function decor<T extends Object3D>(obj: T): T {
  obj.userData.decor = true
  obj.raycast = () => {}
  return obj
}

export function makeMaterials() {
  const std = (params: ConstructorParameters<typeof MeshStandardMaterial>[0]) =>
    new MeshStandardMaterial(params)
  return {
    copper: std({ color: 0xb87333, metalness: 0.85, roughness: 0.32 }),
    brass: std({ color: 0xc9a25a, metalness: 0.9, roughness: 0.3 }),
    darkMetal: std({ color: 0x2c2724, metalness: 0.75, roughness: 0.5 }),
    steel: std({ color: 0xa0a4aa, metalness: 0.9, roughness: 0.28 }),
    wood: std({ color: 0x6b4428, metalness: 0.05, roughness: 0.65 }),
    darkWood: std({ color: 0x3b2516, metalness: 0.05, roughness: 0.7 }),
    leather: std({ color: 0x6a2a1c, metalness: 0.1, roughness: 0.55 }),
    black: std({ color: 0x111111, metalness: 0.3, roughness: 0.6 }),
    doorBlue: std({ color: 0x10264a, metalness: 0.1, roughness: 0.6 }),
    amberGlow: std({
      color: 0x2a1300,
      emissive: 0xff9a3c,
      emissiveIntensity: 2,
    }),
    warmGlow: std({
      color: 0x222222,
      emissive: 0xffd9a0,
      emissiveIntensity: 1.5,
    }),
    coolGlow: std({
      color: 0x111111,
      emissive: 0xcfe6ff,
      emissiveIntensity: 3,
    }),
    lampShade: std({
      color: 0xf3d9a8,
      emissive: 0xffb860,
      emissiveIntensity: 1.6,
      side: DoubleSide,
    }),
  }
}
export type Materials = ReturnType<typeof makeMaterials>
