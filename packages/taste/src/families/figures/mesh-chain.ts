import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { chainPath, pathFacts } from "./mesh-chain-path.js"
import { seatedPins } from "./mesh-chain-seat.js"
import { type Shape, amount, choice, count as counted, lifted } from "./mesh-machine-kit.js"
import { type Emit, type Pair, type Vertex, face, quad, refuse } from "./mesh-math.js"
import { sprocketFacts } from "./mesh-sprocket.js"
import { extrude, tube, tubeFrames } from "./mesh-sweep.js"

export const chainFields = ["link", "pitch", "circles", "points", "closed", "width", "phase", "segments"]

const links = ["roller", "belt", "track", "bead"] as const
type Link = (typeof links)[number]

const chainFacts = counts({
  rollerSpan: 1,
  beltSpan: 2,
  trackSpan: 3,
  beadSpan: 0.6,
  plate: 0.12,
  platesAcross: 8,
  plateReach: 0.4,
  waist: 0.8,
  pin: 0.12,
  pinOut: 0.4,
  band: 0.22,
  toothDepth: 0.28,
  toothBase: 0.5,
  toothTip: 0.28,
  shoe: 0.14,
  clearance: 0.04,
  grouser: 0.2,
  grouserWide: 0.14,
  rail: 0.26,
  railWide: 0.12,
  railAt: 0.22,
  cord: 0.08,
  arcSteps: 6,
  segments: 12,
  fewestSegments: 8,
  mostSegments: 32,
  leastPitch: 0.5,
  thinnest: 0.1,
  hundredths: 100,
  rings: 8,
})

type Frame = { readonly a: Pair; readonly b: Pair; readonly u: Pair; readonly left: Pair; readonly span: number }

const along = (f: Frame, x: number, y: number): Pair => [
  f.a[0] + f.u[0] * x + f.left[0] * y,
  f.a[1] + f.u[1] * x + f.left[1] * y,
]

function slab(outline: readonly Pair[], from: number, to: number, emit: Emit) {
  extrude(outline, [], to - from, lifted(emit, (from + to) / 2))
}

const disc = (center: Pair, radius: number, segments: number): readonly Pair[] =>
  Array.from({ length: segments }, (_, at) => {
    const angle = (2 * Math.PI * at) / segments
    return [center[0] + radius * Math.cos(angle), center[1] + radius * Math.sin(angle)]
  })

function plate(f: Frame, reach: number, segments: number): readonly Pair[] {
  const half = Math.max(2, Math.round(segments / 2))
  const end = (x: number, from: number) =>
    Array.from({ length: half + 1 }, (_, at): Pair => {
      const angle = from + (Math.PI * at) / half
      return along(f, x + reach * Math.cos(angle), reach * Math.sin(angle))
    })
  return [
    ...end(f.span, -Math.PI / 2).slice(1, -1),
    along(f, f.span / 2, reach * chainFacts.waist),
    ...end(0, Math.PI / 2).slice(1, -1),
    along(f, f.span / 2, -reach * chainFacts.waist),
  ]
}

function roller(
  frames: readonly Frame[],
  pins: readonly Pair[],
  shift: number,
  pitch: number,
  width: number,
  segments: number,
  emit: Emit,
) {
  const thick = Math.min(pitch * chainFacts.plate, width / chainFacts.platesAcross)
  const inner = width / 2 - 2 * thick
  for (const [at, f] of frames.entries()) {
    const outline = plate(f, pitch * chainFacts.plateReach, segments)
    const from = (at + shift) % 2 ? inner + thick : inner
    slab(outline, from, from + thick, emit)
    slab(outline, -from - thick, -from, emit)
  }
  const out = width / 2 + thick * chainFacts.pinOut
  for (const pin of pins) {
    slab(disc(pin, (pitch * sprocketFacts.roller) / 2, segments), -inner, inner, emit)
    slab(disc(pin, pitch * chainFacts.pin, segments), -out, out, emit)
  }
}

function miters(frames: readonly Frame[], closed: boolean): readonly Pair[] {
  return frames.map((f, at) => {
    const before = frames[at - 1] ?? (closed ? frames.at(-1)! : f)
    const sum: Pair = [f.left[0] + before.left[0], f.left[1] + before.left[1]]
    const cos = (sum[0] * f.left[0] + sum[1] * f.left[1]) / Math.hypot(...sum)
    const size = Math.hypot(...sum) * Math.max(cos, figureFacts.half)
    return [sum[0] / size, sum[1] / size]
  })
}

function belt(frames: readonly Frame[], closed: boolean, pitch: number, width: number, emit: Emit) {
  const turn = miters(frames, closed)
  const band = pitch * chainFacts.band
  for (const [at, f] of frames.entries()) {
    const start = turn[at]!
    const end = closed || at + 1 < frames.length ? turn[(at + 1) % turn.length]! : f.left
    slab(
      [
        f.a,
        [f.a[0] - start[0] * band, f.a[1] - start[1] * band],
        [f.b[0] - end[0] * band, f.b[1] - end[1] * band],
        f.b,
      ],
      -width / 2,
      width / 2,
      emit,
    )
    const base = (pitch * chainFacts.toothBase) / 2,
      tip = (pitch * chainFacts.toothTip) / 2,
      depth = pitch * chainFacts.toothDepth
    const middle = f.span / 2
    slab(
      [
        along(f, middle + base, 0),
        along(f, middle + tip, depth),
        along(f, middle - tip, depth),
        along(f, middle - base, 0),
      ],
      -width / 2,
      width / 2,
      emit,
    )
  }
}

function track(frames: readonly Frame[], pitch: number, across: number, emit: Emit) {
  const gap = pitch * chainFacts.clearance,
    shoe = pitch * chainFacts.shoe
  for (const f of frames) {
    const from = gap,
      to = f.span - gap
    const lip = pitch * chainFacts.grouser,
      bar = pitch * chainFacts.grouserWide
    slab(
      [
        along(f, from, 0),
        along(f, to, 0),
        along(f, to, -shoe),
        along(f, to - bar, -shoe - lip),
        along(f, to - 2 * bar, -shoe),
        along(f, from, -shoe),
      ],
      -across / 2,
      across / 2,
      emit,
    )
    const rail = pitch * chainFacts.rail,
      wide = pitch * chainFacts.railWide,
      at = across * chainFacts.railAt
    const guide = [along(f, from, rail), along(f, from, 0), along(f, to, 0), along(f, to, rail)]
    slab(guide, at, at + wide, emit)
    slab(guide, -at - wide, -at, emit)
  }
}

function ball(center: Pair, radius: number, segments: number, emit: Emit) {
  const rings = Math.max(2, Math.round(segments / 2))
  const at = (ring: number, step: number): Vertex => {
    const up = Math.PI * (ring / rings - figureFacts.half),
      around = (2 * Math.PI * step) / segments
    const n: Point = [Math.cos(up) * Math.cos(around), Math.cos(up) * Math.sin(around), Math.sin(up)]
    return { p: [center[0] + radius * n[0], center[1] + radius * n[1], radius * n[2]], n }
  }
  for (let ring = 0; ring < rings; ring++)
    for (let step = 0; step < segments; step++) {
      const a = at(ring, step),
        b = at(ring, step + 1),
        c = at(ring + 1, step + 1),
        d = at(ring + 1, step)
      if (ring === 0) face(emit, a, c, d)
      else if (ring === rings - 1) face(emit, a, b, c)
      else quad(emit, a, b, c, d)
    }
}

function bead(
  frames: readonly Frame[],
  pins: readonly Pair[],
  pitch: number,
  width: number,
  segments: number,
  emit: Emit,
) {
  for (const pin of pins) ball(pin, width / 2, segments, emit)
  const cord = Math.min(pitch * chainFacts.cord, width / 2 - figureFacts.smallest)
  for (const f of frames)
    if (f.span > figureFacts.smallest * 2)
      tube(
        tubeFrames(
          [
            [...f.a, 0],
            [...f.b, 0],
          ],
          Math.max(chainFacts.rings, Math.round(segments / 2)),
          false,
        ),
        cord,
        emit,
      )
}

export function chain(shape: Shape, emit: Emit) {
  const link: Link = choice(shape, "link", links, "roller")
  const pitch = amount(shape, "pitch", chainFacts.leastPitch, figureFacts.reach)
  const fallback = {
    roller: chainFacts.rollerSpan,
    belt: chainFacts.beltSpan,
    track: chainFacts.trackSpan,
    bead: chainFacts.beadSpan,
  }[link]
  const hundredths = (value: number) => Math.ceil(value * chainFacts.hundredths) / chainFacts.hundredths
  const width = amount(shape, "width", hundredths(pitch * chainFacts.thinnest), figureFacts.reach, pitch * fallback)
  const given =
    shape.phase === undefined ? undefined : amount(shape, "phase", -pathFacts.mostPhase, pathFacts.mostPhase)
  const phase = given ?? 0
  const segments = counted(shape, "segments", chainFacts.fewestSegments, chainFacts.mostSegments, chainFacts.segments)
  const path = chainPath(shape)
  const most = Math.floor((path.length / pathFacts.fewestLinks) * chainFacts.hundredths) / chainFacts.hundredths
  if (pitch > most)
    refuse(
      most < chainFacts.leastPitch
        ? `this chain's path is ${String(hundredths(path.length))} long: lengthen it to at least ${String(chainFacts.leastPitch * pathFacts.fewestLinks)}`
        : `this chain's path is ${String(Math.round(path.length))} long: lower pitch to at most ${String(most)} so it holds 4 links`,
    )
  const exact = path.length / pitch
  const count = path.closed
    ? link === "roller"
      ? Math.max(pathFacts.fewestLinks, 2 * Math.round(exact / 2))
      : Math.round(exact)
    : Math.floor(exact + figureFacts.slack) + 1
  if (count > pathFacts.mostLinks)
    refuse(
      `this chain needs ${String(count)} links and holds ${String(pathFacts.mostLinks)}: raise pitch to at least ${String(hundredths(path.length / pathFacts.mostLinks))}`,
    )
  const step = path.closed ? path.length / count : pitch
  const whole = Math.floor(phase)
  const offset = (phase - whole) * step
  const placed = Array.from({ length: count }, (_, at) => offset + at * step).filter(
    (s) => path.closed || s <= path.length + figureFacts.slack,
  )
  const pins =
    (given === undefined && path.closed ? seatedPins(path.pieces, pitch, link === "roller") : undefined) ??
    placed.map((s) => path.at(s))
  const frames: Frame[] = []
  for (let at = 0; at < pins.length - (path.closed ? 0 : 1); at++) {
    const a = pins[at]!,
      b = pins[(at + 1) % pins.length]!
    const size = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (size < figureFacts.smallest) continue
    const u: Pair = [(b[0] - a[0]) / size, (b[1] - a[1]) / size]
    frames.push({ a, b, u, left: [-u[1], u[0]], span: size })
  }
  const shift = ((whole % 2) + 2) % 2
  if (link === "roller") roller(frames, pins, shift, pitch, width, segments, emit)
  else if (link === "belt") belt(frames, path.closed, pitch, width, emit)
  else if (link === "track") track(frames, pitch, width, emit)
  else bead(frames, pins, pitch, width, segments, emit)
}
