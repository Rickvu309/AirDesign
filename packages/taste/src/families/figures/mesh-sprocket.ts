import earcut from "earcut"

import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { extrude, gearFacts } from "./mesh-gear.js"
import { type Shape, amount, count, ring, wall } from "./mesh-machine-kit.js"
import { type Emit, type Pair, type Vertex, edgeNormals, face, refuse } from "./mesh-math.js"

export const sprocketFacts = counts({
  roller: 0.625,
  leastRoller: 0.3,
  mostRoller: 0.8,
  seat: 0.505,
  addendum: 0.6,
  toothFace: 0.45,
  boreRoom: 0.25,
  tipRoom: 0.98,
  seatSteps: 6,
  flankSteps: 4,
  coarseSeat: 3,
  coarseFlank: 2,
  coarseFrom: 60,
  hundredths: 100,
})

export const sprocketTakes = ["pitch", "teeth", "width", "roller", "bore"]

const hundredths = (value: number) => Math.floor(value * sprocketFacts.hundredths) / sprocketFacts.hundredths
const up = (value: number) => Math.ceil(value * sprocketFacts.hundredths) / sprocketFacts.hundredths

export const pitchRadius = (pitch: number, teeth: number) => pitch / (2 * Math.sin(Math.PI / teeth))

const point = (centre: Pair, radius: number, angle: number): Pair => [
  centre[0] + radius * Math.cos(angle),
  centre[1] + radius * Math.sin(angle),
]

function outline(pitch: number, teeth: number, seat: number, outside: number): readonly Pair[] {
  const step = (2 * Math.PI) / teeth
  const rp = pitchRadius(pitch, teeth)
  const flank = pitch - seat
  const crest = rp * Math.cos(step / 2) + Math.sqrt(flank * flank - (pitch / 2) ** 2)
  const tip = Math.min(outside, crest * sprocketFacts.tipRoom + (1 - sprocketFacts.tipRoom) * rp)
  const swing = Math.acos(Math.max(-1, Math.min(1, (tip * tip - rp * rp - flank * flank) / (2 * rp * flank))))
  const coarse = teeth >= sprocketFacts.coarseFrom
  const seatSteps = coarse ? sprocketFacts.coarseSeat : sprocketFacts.seatSteps
  const flankSteps = coarse ? sprocketFacts.coarseFlank : sprocketFacts.flankSteps
  const loop: Pair[] = []
  for (let gap = 0; gap < teeth; gap++) {
    const a = gap * step
    const here = point([0, 0], rp, a)
    const next = point([0, 0], rp, a + step)
    const from = a - step / 2 - Math.PI / 2
    for (let at = 0; at <= seatSteps; at++) loop.push(point(here, seat, from + ((step - Math.PI) * at) / seatSteps))
    const rise = a + step / 2 - Math.PI / 2
    const top = a + step - swing
    for (let at = 1; at <= flankSteps; at++) loop.push(point(next, flank, rise + ((top - rise) * at) / flankSteps))
    loop.push(point([0, 0], tip, a + step / 2))
    const fall = a + swing
    const foot = a + step / 2 + Math.PI / 2
    for (let at = 0; at < flankSteps; at++) loop.push(point(here, flank, fall + ((foot - fall) * at) / flankSteps))
  }
  return loop
}

export function sprocket(shape: Shape, emit: Emit) {
  const pitch = amount(shape, "pitch", figureFacts.smallest, figureFacts.reach)
  const teeth = count(shape, "teeth", gearFacts.fewestTeeth, gearFacts.mostTeeth)
  const roller = amount(
    shape,
    "roller",
    up(pitch * sprocketFacts.leastRoller),
    hundredths(pitch * sprocketFacts.mostRoller),
    pitch * sprocketFacts.roller,
  )
  const width = amount(shape, "width", figureFacts.smallest, figureFacts.reach, pitch * sprocketFacts.toothFace)
  const rp = pitchRadius(pitch, teeth)
  const outside = (pitch * (sprocketFacts.addendum + 1 / Math.tan(Math.PI / teeth))) / 2
  if (2 * outside > figureFacts.reach)
    refuse(
      `a sprocket's outside diameter can be at most ${String(figureFacts.reach)}: lower its pitch or teeth (now ${String(hundredths(2 * outside))})`,
    )
  const seat = roller * sprocketFacts.seat
  const root = rp - seat
  const most = hundredths(root - pitch * sprocketFacts.boreRoom)
  const bore = amount(shape, "bore", 0, figureFacts.reach, 0)
  if (bore > most)
    refuse(`a sprocket's bore can be at most ${String(Math.max(0, most))}, a quarter pitch inside its root`)
  const loop = outline(pitch, teeth, seat, outside)
  extrude(loop, edgeNormals(loop), 0, width, teeth, emit)
  const segments = gearFacts.boreSegments
  const hole: readonly Pair[] =
    bore > 0 ? Array.from({ length: segments }, (_, at) => point([0, 0], bore, (2 * Math.PI * at) / segments)) : []
  const flatAll = [...loop, ...hole].flat()
  const corners = earcut(flatAll, bore > 0 ? [loop.length] : undefined)
  const all = [...loop, ...hole]
  for (const z of [-width / 2, width / 2]) {
    const n: Point = [0, 0, Math.sign(z)]
    const at = (k: number): Vertex => ({ p: [all[corners[k]!]![0], all[corners[k]!]![1], z], n })
    for (let k = 0; k + 2 < corners.length; k += figureFacts.triple) face(emit, at(k), at(k + 1), at(k + 2))
  }
  if (bore > 0) wall(ring(bore, -width / 2, segments, true), ring(bore, width / 2, segments, true), emit)
}
