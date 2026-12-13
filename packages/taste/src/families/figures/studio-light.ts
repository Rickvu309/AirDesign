import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { cross, unit } from "./mesh-math.js"
import type { Studio } from "./studio-scene.js"
import { pixel, sampling } from "./studio-depth.js"

type Environment = Studio["environment"]
type Preset = Environment["preset"]
const optics = counts({
  edge: 0.025,
  spread: 1.25,
  wrap: 0.18,
  area: 4,
  cubic: 3,
  levels: 6,
  resolution: 160,
  minimum: 24,
})
const white: Point = [1, 1, 1]
const tints = counts({ coolRed: 0.73, coolGreen: 0.86, warmGreen: 0.87, warmBlue: 0.71 })
const cool: Point = [tints.coolRed, tints.coolGreen, 1]
const warm: Point = [1, tints.warmGreen, tints.warmBlue]

function panel(direction: Point, span: number, rise: number, power: number, edge: number, color = white) {
  const axis = unit(direction)
  const across = unit(Math.abs(axis[1]) > sampling.parallel ? cross(axis, [1, 0, 0]) : cross([0, -1, 0], axis))
  return { axis, across, up: cross(axis, across), span, rise, power, edge, color }
}

type Card = { east: number; down: number; front: number; span: number; rise: number; power: number; edge: number }
function card({ east, down, front, span, rise, power, edge }: Card, color = white) {
  return panel([east, down, front], span, rise, power, edge, color)
}

const rooms = {
  softbox: {
    ambient: counts({ floor: 0.21, horizon: 0.042, sky: 0.34 }),
    key: counts({ span: 0.42, rise: 0.16, power: 8.7 }),
    panels: [
      card(counts({ east: -0.4, down: -1, front: -0.35, span: 0.38, rise: 0.38, power: 2.8, edge: 0.085 })),
      card(counts({ east: 0.92, down: -0.16, front: -0.43, span: 0.066, rise: 0.8, power: 6, edge: 0.032 }), cool),
      card(counts({ east: -1, down: -0.21, front: -0.07, span: 0.095, rise: 0.68, power: 3.5, edge: 0.055 }), warm),
      card(counts({ east: 0.52, down: -0.12, front: 0.84, span: 0.11, rise: 0.63, power: 1.9, edge: 0.105 }), cool),
      card(counts({ east: 0.43, down: -0.4, front: -1, span: 0.48, rise: 0.105, power: 1.45, edge: 0.09 })),
      card(counts({ east: -0.35, down: 0.48, front: 0.82, span: 0.6, rise: 0.19, power: 1.5, edge: 0.13 })),
      card(counts({ east: -0.64, down: -0.07, front: 0.75, span: 0.065, rise: 0.54, power: 2.6, edge: 0.065 })),
    ],
  },
  dark: {
    ambient: counts({ floor: 0.046, horizon: 0.012, sky: 0.14 }),
    key: counts({ span: 0.32, rise: 0.16, power: 9 }),
    panels: [
      card(counts({ east: -0.84, down: -0.1, front: -0.58, span: 0.06, rise: 0.75, power: 5, edge: 0.04 }), warm),
      card(counts({ east: 0.83, down: -0.14, front: -0.53, span: 0.12, rise: 0.8, power: 7, edge: 0.06 }), cool),
      card(counts({ east: 0, down: -0.68, front: -0.74, span: 0.77, rise: 0.07, power: 2, edge: 0.045 })),
    ],
  },
  daylight: {
    ambient: counts({ floor: 0.26, horizon: 0.16, sky: 0.78 }),
    key: counts({ span: 0.23, rise: 0.23, power: 12 }),
    panels: [
      card(counts({ east: 0.9, down: -0.32, front: 0.4, span: 0.36, rise: 0.6, power: 1.6, edge: 0.05 }), cool),
      card(counts({ east: 0.75, down: -0.35, front: -0.72, span: 0.34, rise: 0.6, power: 1.6, edge: 0.05 }), cool),
      card(counts({ east: -0.82, down: -0.35, front: -0.3, span: 0.55, rise: 0.5, power: 1.1, edge: 0.25 }), warm),
    ],
  },
  technical: {
    ambient: counts({ floor: 0.36, horizon: 0.21, sky: 0.55 }),
    key: counts({ span: 0.52, rise: 0.38, power: 2.2 }),
    panels: [
      card(counts({ east: 0, down: -0.85, front: 0.55, span: 0.78, rise: 0.36, power: 0.88, edge: 0.28 })),
      card(counts({ east: 1, down: -0.3, front: -0.25, span: 0.3, rise: 0.64, power: 1.35, edge: 0.2 })),
      card(counts({ east: -1, down: -0.3, front: -0.25, span: 0.3, rise: 0.64, power: 1.35, edge: 0.2 })),
    ],
  },
}

export const wrap = optics.wrap
function energy(light: ReturnType<typeof panel>, x: number, y: number, z: number, roughness: number) {
  const { axis, across, up, span, rise, power, edge } = light
  const facing = x * axis[0] + y * axis[1] + z * axis[2]
  const diffuse = power * (optics.area / Math.PI) * span * rise * Math.max(0, (facing + wrap) / (1 + wrap))
  if (roughness >= 1) return diffuse
  const blur = roughness * roughness
  if (facing <= 0) return diffuse * blur
  const dx = Math.abs(x * across[0] + y * across[1] + z * across[2])
  const dy = Math.abs(x * up[0] + y * up[1] + z * up[2])
  const soft = edge + optics.spread * blur
  const tx = Math.max(0, Math.min(1, (span + soft - dx) / (2 * soft)))
  const ty = Math.max(0, Math.min(1, (rise + soft - dy) / (2 * soft)))
  const area = (span * rise) / Math.sqrt((span * span + soft * soft) * (rise * rise + soft * soft))
  const specular =
    power * area * tx * tx * (optics.cubic - 2 * tx) * ty * ty * (optics.cubic - 2 * ty) * Math.min(1, facing / wrap)
  return specular * (1 - blur) + diffuse * blur
}

function panorama(preset: Preset, level: number) {
  const { ambient: room, panels } = rooms[preset]
  const roughness = level / optics.levels
  const side = Math.round(optics.minimum + (optics.resolution - optics.minimum) * (1 - roughness) ** 2)
  const map = new Float32Array((side + 1) ** 2 * pixel.rgb)
  for (let row = 0, i = 0; row <= side; row++) {
    for (let col = 0; col <= side; col++, i += pixel.rgb) {
      const u = (2 * col) / side - 1,
        v = (2 * row) / side - 1
      const depth = 1 - Math.abs(u) - Math.abs(v)
      const [x, vertical, z] = unit(
        depth >= 0 ? [u, v, depth] : [Math.sign(u) * (1 - Math.abs(v)), Math.sign(v) * (1 - Math.abs(u)), depth],
      )
      const sky = room.horizon + (vertical < 0 ? room.sky : room.floor) * Math.abs(vertical)
      const ambient =
        sky + roughness * roughness * ((room.sky + room.floor + (room.floor - room.sky) * vertical) / 2 - sky)
      let r = ambient,
        g = ambient,
        b = ambient
      for (const light of panels) {
        const value = energy(light, x, vertical, z, roughness)
        r += light.color[0] * value
        g += light.color[1] * value
        b += light.color[2] * value
      }
      map[i] = r
      map[i + 1] = g
      map[i + 2] = b
    }
  }
  return { side, map }
}

const images = new Map<Preset, ReturnType<typeof panorama>[]>()

function sample({ side, map }: ReturnType<typeof panorama>, u: number, v: number, weight: number, out: Float64Array) {
  const x = ((1 + u) * side) / 2,
    y = ((1 + v) * side) / 2
  const col = Math.min(side - 1, Math.floor(x)),
    row = Math.min(side - 1, Math.floor(y))
  const dx = x - col,
    dy = y - row
  const top = (row * (side + 1) + col) * pixel.rgb,
    bottom = top + (side + 1) * pixel.rgb
  for (let i = 0; i < pixel.rgb; i++) {
    const a = map[top + i]! * (1 - dx) + map[top + i + pixel.rgb]! * dx
    const b = map[bottom + i]! * (1 - dx) + map[bottom + i + pixel.rgb]! * dx
    out[i] = out[i]! + weight * (a * (1 - dy) + b * dy)
  }
}

export function lighting({ preset, key, sin, cos, intensity, lights }: Environment) {
  let levels = images.get(preset)
  if (!levels) {
    levels = Array.from({ length: optics.levels + 1 }, (_, level) => panorama(preset, level))
    images.set(preset, levels)
  }
  const { span, rise, power } = rooms[preset].key
  const main = panel(key, span, rise, power * intensity, optics.edge)
  const extra = lights.map(({ direction, size, intensity, color }) =>
    panel(direction, size, size, intensity, optics.edge, color),
  )
  return (out: Float64Array, x: number, y: number, z: number, roughness: number, visible: number) => {
    const a = cos * x - sin * z,
      c = sin * x + cos * z
    const d = Math.abs(a) + Math.abs(y) + Math.abs(c)
    const u = c >= 0 ? a / d : (a < 0 ? -1 : 1) * (1 - Math.abs(y) / d)
    const v = c >= 0 ? y / d : (y < 0 ? -1 : 1) * (1 - Math.abs(a) / d)
    const level = roughness * optics.levels,
      lo = Math.floor(level),
      f = level - lo
    const direct = energy(main, x, y, z, roughness) * visible
    out[0] = out[1] = out[2] = direct
    sample(levels[lo]!, u, v, intensity * (1 - f), out)
    if (f > 0) sample(levels[lo + 1]!, u, v, intensity * f, out)
    for (const light of extra) {
      const value = energy(light, x, y, z, roughness)
      for (let i = 0; i < pixel.rgb; i++) out[i] = out[i]! + value * light.color[i]!
    }
  }
}
