import { type Scene, sketchFigure } from "../../../../families/figures/index.js"

type Flat = readonly [number, number]
type Point = readonly [number, number, number]
type Solid = {
  readonly name: string
  readonly part: string
  readonly planes: readonly (readonly [number, number, number, number])[]
  readonly points: readonly Point[]
}

const radians = Math.PI / 180
export const room = {
  w: 1600,
  h: 900,
  pad: 6,
  shade: [
    "{opacity.figure.shade.0}",
    "{opacity.figure.shade.1}",
    "{opacity.figure.shade.2}",
    "{opacity.figure.shade.3}",
  ] as const,
  finish: { base: 0.92, structure: 0.78, subject: 0.65 },
  shadowReach: 0.3,
  litBody: 0.48,
  litShade: [-0.42, -0.19, 0.01, 0.22],
  marks: { tail: 0.2, dot: 0.18 },
}

const elevations = [10, 25, 40, 60, 80]
export const angles = Array.from({ length: 24 }, (_, at) => at).flatMap((at) =>
  elevations.filter((_, up) => (at + up) % 2 === 0).map((elevation) => [at * 15 - 172.5, elevation] as const),
)

function camera(azimuth: number, elevation: number) {
  const [sinA, cosA, sinE, cosE] = [
    Math.sin(azimuth * radians),
    Math.cos(azimuth * radians),
    Math.sin(elevation * radians),
    Math.cos(elevation * radians),
  ]
  const screen = ([x, y, z]: Point): Flat => [x * sinA - y * cosA, (x * cosA + y * sinA) * sinE - z * cosE]
  const origin = ([sx, sy]: Flat): Point => [sx * sinA + sy * cosA * sinE, -sx * cosA + sy * sinA * sinE, -sy * cosE]
  const toward: Point = [cosA * cosE, sinA * cosE, sinE]
  return { screen, origin, toward }
}

function span(solid: Solid, start: Point, step: Point): readonly [number, number] | undefined {
  let [low, high] = [-Infinity, Infinity]
  for (const [nx, ny, nz, d] of solid.planes) {
    const slope = nx * step[0] + ny * step[1] + nz * step[2]
    const room = d - (nx * start[0] + ny * start[1] + nz * start[2])
    if (Math.abs(slope) < 1e-12) {
      if (room < 0) return undefined
      continue
    }
    if (slope > 0) high = Math.min(high, room / slope)
    else low = Math.max(low, room / slope)
  }
  return high - low > 1e-6 ? [low, high] : undefined
}

function coveredFront(
  under: Solid,
  over: Solid,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  view: ReturnType<typeof camera>,
  grid: number,
): boolean {
  let covered = false
  for (let gx = 0; gx < grid; gx += 1)
    for (let gy = 0; gy < grid; gy += 1) {
      const start = view.origin([x0 + ((x1 - x0) * (gx + 0.5)) / grid, y0 + ((y1 - y0) * (gy + 0.5)) / grid])
      const near = span(under, start, view.toward)
      const far = near && span(over, start, view.toward)
      if (near === undefined || far === undefined) continue
      if (near[1] <= far[1]) return false
      covered = true
    }
  return covered
}

export function misordered(scene: Scene, azimuth: number, elevation: number, grid = 12): readonly string[] {
  const { solids } = sketchFigure({ ...scene, camera: { azimuth, elevation } }, room, undefined, { rough: true })
  const view = camera(azimuth, elevation)
  const boxes = solids.map(({ points }) => {
    const flat = points.map(view.screen)
    const xs = flat.map(([x]) => x)
    const ys = flat.map(([, y]) => y)
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const
  })
  const faults: string[] = []
  for (let i = 0; i < solids.length; i += 1)
    for (let j = i + 1; j < solids.length; j += 1) {
      const [a, b] = [solids[i]!, solids[j]!]
      if (a.part === b.part) continue
      const [ax0, ay0, ax1, ay1] = boxes[i]!
      const [bx0, by0, bx1, by1] = boxes[j]!
      const [x0, y0, x1, y1] = [Math.max(ax0, bx0), Math.max(ay0, by0), Math.min(ax1, bx1), Math.min(ay1, by1)]
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) continue
      if (coveredFront(a, b, [x0, y0, x1, y1], view, grid))
        faults.push(`${a.name} drawn under ${b.name} at azimuth ${String(azimuth)}, elevation ${String(elevation)}`)
    }
  return faults
}
