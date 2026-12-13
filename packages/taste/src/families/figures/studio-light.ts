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
const cool: Point = [0.73, 0.86, 1]
const warm: Point = [1, 0.87, 0.71]

function panel(direction: Point, width: number, height: number, power: number, edge: number, color = white) {
  const axis = unit(direction)
  const across = unit(Math.abs(axis[1]) > sampling.parallel ? cross(axis, [1, 0, 0]) : cross([0, -1, 0], axis))
  return { axis, across, up: cross(axis, across), width, height, power, edge, color }
}

const rooms = {
  softbox: {
    floor: 0.132,
    horizon: 0.042,
    sky: 0.34,
    key: counts({ width: 0.42, height: 0.16, power: 8.7 }),
    panels: [
      panel([-0.4, -1, -0.35], 0.38, 0.38, 2.8, 0.085),
      panel([0.92, -0.16, -0.43], 0.066, 0.8, 6, 0.032, cool),
      panel([-1, -0.21, -0.07], 0.095, 0.68, 3.5, 0.055, warm),
      panel([0.52, -0.12, 0.84], 0.11, 0.63, 1.9, 0.105, cool),
      panel([0.43, -0.4, -1], 0.48, 0.105, 1.45, 0.09),
      panel([-0.45, 0.42, 0.82], 0.34, 0.15, 0.76, 0.12),
      panel([-0.64, -0.07, 0.75], 0.035, 0.54, 1.75, 0.045),
    ],
  },
  dark: {
    floor: 0.046,
    horizon: 0.012,
    sky: 0.14,
    key: counts({ width: 0.32, height: 0.16, power: 9 }),
    panels: [
      panel([-0.84, -0.1, -0.58], 0.06, 0.75, 5, 0.04, warm),
      panel([0.83, -0.14, -0.53], 0.12, 0.8, 7, 0.06, cool),
      panel([0, -0.68, -0.74], 0.77, 0.07, 2, 0.045),
    ],
  },
  daylight: {
    floor: 0.26,
    horizon: 0.16,
    sky: 0.78,
    key: counts({ width: 0.23, height: 0.23, power: 12 }),
    panels: [
      panel([0.9, -0.32, 0.4], 0.36, 0.6, 1.6, 0.05, cool),
      panel([0.75, -0.35, -0.72], 0.34, 0.6, 1.6, 0.05, cool),
      panel([-0.82, -0.35, -0.3], 0.55, 0.5, 1.1, 0.25, warm),
    ],
  },
  technical: {
    floor: 0.36,
    horizon: 0.21,
    sky: 0.55,
    key: counts({ width: 0.52, height: 0.38, power: 2.2 }),
    panels: [
      panel([0, -0.85, 0.55], 0.78, 0.36, 0.88, 0.28),
      panel([1, -0.3, -0.25], 0.3, 0.64, 1.35, 0.2),
      panel([-1, -0.3, -0.25], 0.3, 0.64, 1.35, 0.2),
    ],
  },
}

export const wrap = optics.wrap
function energy(light: ReturnType<typeof panel>, x: number, y: number, z: number, roughness: number) {
  const { axis, across, up, width, height, power, edge } = light
  const facing = x * axis[0] + y * axis[1] + z * axis[2]
  const diffuse = power * (optics.area / Math.PI) * width * height * Math.max(0, (facing + wrap) / (1 + wrap))
  if (roughness >= 1) return diffuse
  const blur = roughness * roughness
  if (facing <= 0) return diffuse * blur
  const dx = Math.abs(x * across[0] + y * across[1] + z * across[2])
  const dy = Math.abs(x * up[0] + y * up[1] + z * up[2])
  const soft = edge + optics.spread * blur
  const tx = Math.max(0, Math.min(1, (width + soft - dx) / (2 * soft)))
  const ty = Math.max(0, Math.min(1, (height + soft - dy) / (2 * soft)))
  const area = (width * height) / Math.sqrt((width * width + soft * soft) * (height * height + soft * soft))
  const specular =
    power * area * tx * tx * (optics.cubic - 2 * tx) * ty * ty * (optics.cubic - 2 * ty) * Math.min(1, facing / wrap)
  return specular * (1 - blur) + diffuse * blur
}

function panorama(preset: Preset, level: number) {
  const room = rooms[preset]
  const roughness = level / optics.levels
  const side = Math.round(optics.minimum + (optics.resolution - optics.minimum) * (1 - roughness) ** 2)
  const map = new Float32Array((side + 1) ** 2 * pixel.rgb)
  for (let row = 0, i = 0; row <= side; row++) {
    for (let col = 0; col <= side; col++, i += pixel.rgb) {
      const u = (2 * col) / side - 1,
        v = (2 * row) / side - 1
      const depth = 1 - Math.abs(u) - Math.abs(v)
      const [x, y, z] = unit(
        depth >= 0 ? [u, v, depth] : [Math.sign(u) * (1 - Math.abs(v)), Math.sign(v) * (1 - Math.abs(u)), depth],
      )
      const sky = room.horizon + (y < 0 ? room.sky : room.floor) * Math.abs(y)
      const ambient = sky + roughness * roughness * ((room.sky + room.floor + (room.floor - room.sky) * y) / 2 - sky)
      let r = ambient,
        g = ambient,
        b = ambient
      for (const light of room.panels) {
        const value = energy(light, x, y, z, roughness)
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
  const { width, height, power } = rooms[preset].key
  const main = panel(key, width, height, power * intensity, optics.edge)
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
