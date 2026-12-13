import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"

export type Grain = { kind: "brushed" | "turned"; pitch: number; strength: number }
const marks = counts({ frequency: 2 * Math.PI, variation: 0.63, depth: 0.32, minimum: 2, blend: 3 })

export function grainOf(grain: Grain, center: Point, axes: readonly [Point, Point, Point], size: Point) {
  const [a, b, c] = axes
  const [sx, sy, sz] = size
  const [mx, my, mz] = center
  const { pitch, strength, kind } = grain
  const rate = marks.frequency / pitch
  return (x: number, y: number, z: number, scale: number, nx: number, ny: number, nz: number) => {
    const dx = x - mx,
      dy = y - my,
      dz = z - mz
    const v = (dx * b[0] + dy * b[1] + dz * b[2]) / sy
    const top = Math.abs(nx * c[0] + ny * c[1] + nz * c[2])
    const rings = kind === "turned" && top > 1 / 2
    const spacing = kind === "brushed" ? sy : rings ? Math.min(sx, sy) : sz
    const span = pitch * spacing * scale * nz
    if (span <= marks.minimum) return 1
    const distance =
      kind === "brushed"
        ? v
        : rings
          ? Math.hypot((dx * a[0] + dy * a[1] + dz * a[2]) / sx, v)
          : (dx * c[0] + dy * c[1] + dz * c[2]) / sz
    const t = rate * distance
    const wave = Math.sin(t) * Math.cos(t * marks.variation)
    return 1 + strength * marks.depth * wave * Math.min(1, (span - marks.minimum) / marks.blend)
  }
}
