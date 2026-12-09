import { describe, expect, it } from "vitest"

import { paintFigure, readScene, type Scene } from "../../../families/figures/index.js"
import { viseScene } from "./sample.js"
import { frameScene, trayScene } from "./testing/scenes.js"

type Flat = readonly [number, number]
type Solid = { readonly name: string; readonly footprint: readonly Flat[]; readonly z0: number; readonly z1: number }

const radians = Math.PI / 180
const room = {
  w: 1200,
  h: 700,
  pad: 6,
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ] as const,
  litBody: 0.85,
  litShade: [0.55, 0.64, 0.72, 0.79],
  marks: { tail: 0.2, dot: 0.18 },
}
const azimuths = Array.from({ length: 12 }, (_, at) => at * 30 - 165)
const elevations = [15, 35, 60]

function rayOf(azimuth: number, elevation: number) {
  const [sinA, cosA, sinE, cosE] = [
    Math.sin(azimuth * radians),
    Math.cos(azimuth * radians),
    Math.sin(elevation * radians),
    Math.cos(elevation * radians),
  ]
  const screen = (x: number, y: number, z: number): Flat => [
    x * sinA - y * cosA,
    (x * cosA + y * sinA) * sinE - z * cosE,
  ]
  const at = ([sx, sy]: Flat, depth: number) => {
    const u = sy * sinE + depth * cosE
    return [u * cosA + sx * sinA, u * sinA - sx * cosA, -sy * cosE + depth * sinE] as const
  }
  return { screen, at }
}

function span(solid: Solid, ray: ReturnType<typeof rayOf>, point: Flat): readonly [number, number] | undefined {
  const origin = ray.at(point, 0)
  const step = ray.at(point, 1).map((value, axis) => value - origin[axis]!)
  let low = -1e9
  let high = 1e9
  const keep = (base: number, slope: number) => {
    if (Math.abs(slope) < 1e-12) {
      if (base < 0) high = -Infinity
      return
    }
    const cut = -base / slope
    if (slope > 0) low = Math.max(low, cut)
    else high = Math.min(high, cut)
  }
  keep(origin[2] - solid.z0, step[2]!)
  keep(solid.z1 - origin[2], -step[2]!)
  const ring = solid.footprint
  let area = 0
  for (let at = 0; at < ring.length; at += 1) {
    const [ax, ay] = ring[at]!
    const [bx, by] = ring[(at + 1) % ring.length]!
    area += ax * by - bx * ay
  }
  const turn = area > 0 ? 1 : -1
  for (let at = 0; at < ring.length; at += 1) {
    const [ax, ay] = ring[at]!
    const [bx, by] = ring[(at + 1) % ring.length]!
    const cross = (x: number, y: number) => turn * ((bx - ax) * (y - ay) - (by - ay) * (x - ax))
    keep(cross(origin[0], origin[1]), cross(origin[0] + step[0]!, origin[1] + step[1]!) - cross(origin[0], origin[1]))
  }
  return high - low > 1e-6 ? [low, high] : undefined
}

function boundsOf(solid: Solid, ray: ReturnType<typeof rayOf>) {
  const flat = solid.footprint.flatMap(([x, y]) => [ray.screen(x, y, solid.z0), ray.screen(x, y, solid.z1)])
  const xs = flat.map(([x]) => x)
  const ys = flat.map(([, y]) => y)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
}

function misordered(scene: Scene, azimuth: number, elevation: number): readonly string[] {
  const posed = { ...scene, camera: { azimuth, elevation } }
  const solids = paintFigure(posed, room).solids as unknown as readonly Solid[]
  const order = new Map(solids.map(({ name }, at) => [name, at]))
  const ray = rayOf(azimuth, elevation)
  const bounds = solids.map((solid) => boundsOf(solid, ray))
  const faults: string[] = []
  for (let i = 0; i < solids.length; i += 1)
    for (let j = i + 1; j < solids.length; j += 1) {
      const [ax0, ay0, ax1, ay1] = bounds[i]!
      const [bx0, by0, bx1, by1] = bounds[j]!
      const [x0, y0, x1, y1] = [Math.max(ax0, bx0), Math.max(ay0, by0), Math.min(ax1, bx1), Math.min(ay1, by1)]
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) continue
      const fronts = new Set<boolean>()
      for (let gx = 0; gx < 6; gx += 1)
        for (let gy = 0; gy < 6; gy += 1) {
          const point: Flat = [x0 + ((x1 - x0) * (gx + 0.5)) / 6, y0 + ((y1 - y0) * (gy + 0.5)) / 6]
          const a = span(solids[i]!, ray, point)
          const b = span(solids[j]!, ray, point)
          if (a !== undefined && b !== undefined) fronts.add(a[1] > b[1])
        }
      if (fronts.size !== 1) continue
      const [front, back] = fronts.has(true) ? [solids[i]!, solids[j]!] : [solids[j]!, solids[i]!]
      if (order.get(front.name)! < order.get(back.name)!)
        faults.push(
          `${front.name} drawn under ${back.name} at azimuth ${String(azimuth)}, elevation ${String(elevation)}`,
        )
    }
  return faults
}

const scenes = { vise: viseScene, frame: frameScene, tray: trayScene }

describe("figure depth order", () => {
  for (const [name, raw] of Object.entries(scenes))
    it(`paints the ${name} scene back to front at 12 azimuths and 3 elevations`, { timeout: 60_000 }, () => {
      const scene = readScene(raw)
      const faults = azimuths.flatMap((azimuth) =>
        elevations.flatMap((elevation) => misordered(scene, azimuth, elevation)),
      )
      expect(faults).toEqual([])
    })

  it("paints the vise back to front when it is taken apart", { timeout: 60_000 }, () => {
    const scene = readScene({ ...viseScene, pose: { apart: 1 } })
    const faults = azimuths.flatMap((azimuth) => misordered(scene, azimuth, 35))
    expect(faults).toEqual([])
  })

  it("draws the tray of 150 parts under the layer cap with every path under the path cap", () => {
    const scene = readScene(trayScene)
    expect(scene.parts.length).toBeGreaterThanOrEqual(150)
    const { layers } = paintFigure(scene, room)
    expect(layers.length).toBeLessThanOrEqual(1500)
    const longest = Math.max(...layers.map((layer) => (layer.props?.geometry as { d: string }).d.length))
    expect(longest).toBeLessThanOrEqual(4000)
  })
})
