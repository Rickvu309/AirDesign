import { counts } from "../../tree/index.js"
import type { Point } from "./camera.js"
import { figureFacts } from "./facts.js"
import { type Emit, type Vertex, refuse } from "./mesh-math.js"
import { cylinderBands, revolve } from "./mesh-revolve.js"
import {
  type Shape,
  amount,
  around,
  choice,
  circle,
  flag,
  hexagon,
  hexPrism,
  lifted,
  machineFacts,
  ring,
  segmentsOf,
  wall,
  zip,
} from "./mesh-machine-kit.js"
import { helical, metric, threadFacts, threadRadius } from "./mesh-thread.js"

type Sizes = {
  readonly flats: number
  readonly head: number
  readonly nut: number
  readonly cap: number
  readonly socket: number
  readonly hole: number
  readonly washer: number
  readonly thick: number
}

const iso: Readonly<Record<string, Sizes>> = {
  M3: counts({ flats: 5.5, head: 2, nut: 2.4, cap: 5.5, socket: 2.5, hole: 3.2, washer: 7, thick: 0.5 }),
  M4: counts({ flats: 7, head: 2.8, nut: 3.2, cap: 7, socket: 3, hole: 4.3, washer: 9, thick: 0.8 }),
  M5: counts({ flats: 8, head: 3.5, nut: 4.7, cap: 8.5, socket: 4, hole: 5.3, washer: 10, thick: 1 }),
  M6: counts({ flats: 10, head: 4, nut: 5.2, cap: 10, socket: 5, hole: 6.4, washer: 12, thick: 1.6 }),
  M8: counts({ flats: 13, head: 5.3, nut: 6.8, cap: 13, socket: 6, hole: 8.4, washer: 16, thick: 1.6 }),
  M10: counts({ flats: 16, head: 6.4, nut: 8.4, cap: 16, socket: 8, hole: 10.5, washer: 20, thick: 2 }),
  M12: counts({ flats: 18, head: 7.5, nut: 10.8, cap: 18, socket: 10, hole: 13, washer: 24, thick: 2.5 }),
  M14: counts({ flats: 21, head: 8.8, nut: 12.8, cap: 21, socket: 12, hole: 15, washer: 28, thick: 2.5 }),
  M16: counts({ flats: 24, head: 10, nut: 14.8, cap: 24, socket: 14, hole: 17, washer: 30, thick: 3 }),
  M20: counts({ flats: 30, head: 12.5, nut: 18, cap: 30, socket: 17, hole: 21, washer: 37, thick: 3 }),
  M24: counts({ flats: 36, head: 15, nut: 21.5, cap: 36, socket: 19, hole: 25, washer: 44, thick: 4 }),
}

const fastenerFacts = counts({
  threaded: 2,
  extra: 6,
  socketDepth: 0.55,
  edge: 0.08,
  mostLength: 400,
})

const forms = ["hex bolt", "socket screw", "hex nut", "washer"] as const

export function fastener(shape: Shape, emit: Emit, phase: number) {
  const form = choice(shape, "form", forms)
  const size = shape.size
  const sizes = typeof size === "string" && Object.hasOwn(iso, size) ? iso[size] : undefined
  if (!sizes) refuse(`a fastener size is one of ${Object.keys(iso).join(", ")}`)
  const major = Number((size as string).slice(1))
  const pitch = metric[size as string]!
  const segments = segmentsOf(shape, threadFacts.segments)
  const bolt = form === "hex bolt" || form === "socket screw"
  if (!bolt && shape.length !== undefined) refuse(`a ${form} takes no length`)
  if (form === "washer" && shape.thread !== undefined) refuse("a washer takes no thread")
  const threaded = flag(shape, "thread", true)
  if (form === "washer") {
    revolve(cylinderBands(sizes.washer / 2, sizes.thick, sizes.hole / 2, 0), segments, lifted(emit, sizes.thick / 2))
    return
  }
  const outer = threadRadius(0, pitch, major, !bolt)
  const inner = outer - threadFacts.depth * pitch
  if (form === "hex nut") {
    const { bottom, top } = hexPrism(sizes.flats, 0, sizes.nut, [true, true], emit)
    zip(bottom, circle(outer, 0, segments), false, emit)
    zip(top, circle(outer, sizes.nut, segments), true, emit)
    if (threaded)
      helical({ pitch, major, phase, internal: true, from: 0, to: sizes.nut, ends: [outer, outer], segments }, emit)
    else wall(ring(outer, 0, segments, true), ring(outer, sizes.nut, segments, true), emit)
    return
  }
  const length = amount(shape, "length", 2 * pitch, Math.min(figureFacts.reach, fastenerFacts.mostLength))
  const thread = Math.min(length, fastenerFacts.threaded * major + fastenerFacts.extra)
  const plain = threaded ? length - thread : length
  if (plain > 0) wall(ring(outer, -plain, segments, false), ring(outer, 0, segments, false), emit)
  if (threaded)
    helical({ pitch, major, phase, internal: false, from: -length, to: -plain, ends: [inner, outer], segments }, emit)
  const tip = threaded ? inner : outer
  zip(circle(tip, -length, segments), [[0, 0, -length]], false, emit)
  if (form === "hex bolt") {
    const { bottom, top } = hexPrism(sizes.flats, 0, sizes.head, [false, true], emit)
    zip(bottom, circle(outer, 0, segments), false, emit)
    zip(top, [[0, 0, sizes.head]], true, emit)
    return
  }
  socketHead(sizes, major, outer, segments, emit)
}

function socketHead(sizes: Sizes, major: number, shank: number, segments: number, emit: Emit) {
  const radius = sizes.cap / 2
  const height = major
  const edge = fastenerFacts.edge * major
  const round = segments * 2
  const side = (z: number, r: number, n: (angle: number) => Point) =>
    Array.from({ length: round + 1 }, (_, at): Vertex => {
      const angle = (2 * Math.PI * at) / round
      return { p: around(r, angle, z), n: n(angle) }
    })
  const outward = (angle: number) => around(1, angle, 0)
  const slant = (angle: number) => {
    const [x, y] = around(Math.SQRT1_2, angle, 0)
    return [x, y, Math.SQRT1_2] as Point
  }
  wall(side(0, radius, outward), side(height - edge, radius, outward), emit)
  wall(side(height - edge, radius, slant), side(height, radius - edge, slant), emit)
  zip(circle(radius, 0, round), circle(shank, 0, segments), false, emit)
  const depth = fastenerFacts.socketDepth * major
  const spokes = hexagon(sizes.socket, machineFacts.perSide)
  const socket = (z: number) =>
    spokes.map(({ angle, radius: r, n }): Vertex => ({ p: around(r, angle, z), n: [-n[0], -n[1], 0] }))
  zip(
    circle(radius - edge, height, round),
    socket(height).map((v) => v.p),
    true,
    emit,
  )
  wall(socket(height - depth), socket(height), emit)
  zip(
    socket(height - depth).map((v) => v.p),
    [[0, 0, height - depth]],
    true,
    emit,
  )
}
