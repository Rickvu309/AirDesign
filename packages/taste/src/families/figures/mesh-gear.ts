import earcut from "earcut"

import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import {
  type Emit,
  type Pair,
  type Vertex,
  creaseCos,
  edgeNormals,
  face,
  quad,
  radiansPer,
  refuse,
  smoothed,
} from "./mesh-math.js"
import { type Shape, amount, circle, count, ring, wall, zip } from "./mesh-machine-kit.js"

export const gearFacts = counts({
  fewestTeeth: 6,
  mostTeeth: 200,
  pressure: 20,
  leastPressure: 14.5,
  mostPressure: 30,
  mostHelix: 45,
  dedendum: 1.25,
  backlash: 0.04,
  thinnestTip: 0.1,
  fineFlank: 5,
  coarseFlank: 3,
  coarseFrom: 60,
  twistStep: 0.5,
  mostLayers: 16,
  boreSegments: 48,
  halvings: 40,
  flankBias: 1.5,
  rootSteps: 3,
  footSlack: 0.001,
})

const involute = (angle: number) => Math.tan(angle) - angle

export function toothLoop(
  teeth: number,
  module: number,
  pressure: number,
  inside = false,
  count = teeth,
): readonly (readonly [number, number])[] {
  const pitch = (module * teeth) / 2
  const base = pitch * Math.cos(pressure * radiansPer)
  const root = inside ? Math.max(pitch - module, base) : pitch - gearFacts.dedendum * module
  const play = inside ? gearFacts.backlash : -gearFacts.backlash
  const half = (r: number) =>
    Math.PI / (2 * teeth) +
    play / (2 * teeth) +
    involute(pressure * radiansPer) -
    involute(Math.acos(Math.min(1, base / Math.max(r, base))))
  const thinnest = (gearFacts.thinnestTip * Math.PI) / (2 * teeth)
  let tip = inside ? pitch + gearFacts.dedendum * module : pitch + module
  if (half(tip) < thinnest) {
    let low = pitch
    for (let step = 0; step < gearFacts.halvings; step++) {
      const middle = (low + tip) / 2
      if (half(middle) < thinnest) tip = middle
      else low = middle
    }
  }
  const start = Math.max(root, base)
  const flank = teeth >= gearFacts.coarseFrom ? gearFacts.coarseFlank : gearFacts.fineFlank
  const radii = Array.from(
    { length: flank + 1 },
    (_, at) => start + (tip - start) * (at / flank) ** gearFacts.flankBias,
  )
  const loop: (readonly [number, number])[] = []
  for (let tooth = 0; tooth < count; tooth++) {
    const centre = (2 * Math.PI * tooth) / teeth
    const next = (2 * Math.PI * (tooth + 1)) / teeth
    if (root < base) loop.push([root, centre - half(base)])
    for (const r of radii) loop.push([r, centre - half(r)])
    loop.push([tip, centre])
    for (const r of [...radii].reverse()) loop.push([r, centre + half(r)])
    if (root < base) loop.push([root, centre + half(base)])
    const from = centre + half(start)
    const to = next - half(start)
    for (let step = 1; step < gearFacts.rootSteps; step++)
      loop.push([root, from + ((to - from) * step) / gearFacts.rootSteps])
  }
  return loop
}

const gearOutline = (teeth: number, module: number, pressure: number): readonly Pair[] =>
  toothLoop(teeth, module, pressure).map(([r, angle]): Pair => [r * Math.cos(angle), r * Math.sin(angle)])

const turned = ([x, y]: Pair, angle: number): Pair => [
  x * Math.cos(angle) - y * Math.sin(angle),
  x * Math.sin(angle) + y * Math.cos(angle),
]

export function extrude(
  outline: readonly Pair[],
  normals: readonly Pair[],
  twistPer: number,
  width: number,
  teeth: number,
  emit: Emit,
) {
  const twist = Math.abs(twistPer * width)
  const layers = Math.min(
    gearFacts.mostLayers,
    Math.max(1, Math.ceil(twist / ((gearFacts.twistStep * 2 * Math.PI) / teeth))),
  )
  const heights = Array.from({ length: layers + 1 }, (_, at) => -width / 2 + (width * at) / layers)
  const vertex = (p: Pair, n: Pair, z: number): Vertex => {
    const angle = z * twistPer
    const [x, y] = turned(p, angle)
    const [nx, ny] = turned(n, angle)
    const lean = -(nx * -y + ny * x) * twistPer
    const size = Math.hypot(nx, ny, lean)
    return { p: [x, y, z], n: [nx / size, ny / size, lean / size] }
  }
  const total = outline.length
  for (let at = 0; at < total; at++) {
    const next = (at + 1) % total
    const own = normals[at]!
    const after = normals[next]!
    const startN = smoothed(normals, at, (at + total - 1) % total)
    const endN = own[0] * after[0] + own[1] * after[1] < creaseCos ? own : smoothed(normals, next, at)
    for (let layer = 0; layer < layers; layer++) {
      const low = heights[layer]!
      const high = heights[layer + 1]!
      quad(
        emit,
        vertex(outline[at]!, startN, low),
        vertex(outline[next]!, endN, low),
        vertex(outline[next]!, endN, high),
        vertex(outline[at]!, startN, high),
      )
    }
  }
  return { vertex, heights }
}

export function gear(shape: Shape, emit: Emit) {
  const module = amount(shape, "module", figureFacts.smallest, figureFacts.reach)
  const teeth = count(shape, "teeth", gearFacts.fewestTeeth, gearFacts.mostTeeth)
  const width = amount(shape, "width", figureFacts.smallest, figureFacts.reach)
  const pressure = amount(shape, "pressure", gearFacts.leastPressure, gearFacts.mostPressure, gearFacts.pressure)
  const helix = amount(shape, "helix", -gearFacts.mostHelix, gearFacts.mostHelix, 0)
  const pitch = (module * teeth) / 2
  const root = pitch - gearFacts.dedendum * module
  if (module * teeth > figureFacts.reach)
    refuse(`a gear's teeth times its module can be at most ${String(figureFacts.reach)}`)
  const bore = amount(shape, "bore", 0, root, 0)
  if (bore > root - module)
    refuse(`a gear's bore can be at most ${String(Math.max(0, root - module))}, one module inside its root`)
  const hub = shape.hub === undefined ? undefined : hubOf(shape.hub, bore, root)
  const outline = gearOutline(teeth, module, pressure)
  const twistPer = Math.tan(helix * radiansPer) / pitch
  const { vertex } = extrude(outline, edgeNormals(outline), twistPer, width, teeth, emit)
  const total = outline.length
  const rim = (z: number): readonly Point[] => outline.map((p) => vertex(p, [1, 0], z).p)
  const foot = outline.map(([x, y]) => Math.hypot(x, y) <= root + gearFacts.footSlack)
  const first = foot.indexOf(true)
  const teethAt = (z: number, up: boolean, inner: readonly Point[]) => {
    const points = rim(z)
    zip(
      points.filter((_, at) => foot[at]),
      inner,
      up,
      emit,
    )
    let run: Point[] = []
    for (let step = 1; step <= total; step++) {
      const at = (first + step) % total
      run.push(points[at]!)
      if (foot[at] && run.length > 1) {
        const polygon = [points[(at + total - run.length) % total]!, ...run]
        const corners = earcut(polygon.flatMap(([x, y]) => [x, y]))
        const n: Point = [0, 0, up ? 1 : -1]
        for (let k = 0; k + 2 < corners.length; k += figureFacts.triple)
          face(
            emit,
            { p: polygon[corners[k]!]!, n },
            { p: polygon[corners[k + 1]!]!, n },
            { p: polygon[corners[k + 2]!]!, n },
          )
      }
      if (foot[at]) run = []
    }
  }
  const centre = (z: number): readonly Point[] => (bore > 0 ? circle(bore, z, gearFacts.boreSegments) : [[0, 0, z]])
  const top = width / 2
  teethAt(-top, false, centre(-top))
  if (hub) {
    const [radius, reach] = hub
    teethAt(top, true, circle(radius, top, gearFacts.boreSegments))
    wall(
      ring(radius, top, gearFacts.boreSegments, false),
      ring(radius, top + reach, gearFacts.boreSegments, false),
      emit,
    )
    zip(circle(radius, top + reach, gearFacts.boreSegments), centre(top + reach), true, emit)
  } else teethAt(top, true, centre(top))
  if (bore > 0)
    wall(
      ring(bore, -top, gearFacts.boreSegments, true),
      ring(bore, top + (hub ? hub[1] : 0), gearFacts.boreSegments, true),
      emit,
    )
}

function hubOf(value: unknown, bore: number, root: number): readonly [number, number] {
  if (
    !Array.isArray(value) ||
    value.length !== 2 ||
    !value.every(
      (n: unknown) =>
        typeof n === "number" && Number.isFinite(n) && n >= figureFacts.smallest && n <= figureFacts.reach,
    )
  )
    refuse("a gear's hub is [diameter, length]")
  const [diameter, reach] = value as readonly number[]
  if (diameter! / 2 <= bore || diameter! / 2 >= root)
    refuse(`a gear's hub diameter must be wider than its bore and at most ${String(2 * root)}, its root diameter`)
  return [diameter! / 2, reach!]
}
