import { pathSegments, type Point } from "@airdesign/doom"
import fc from "fast-check"
import { expect, it } from "vitest"

import { FlowFault, readFlow, type Box } from "./flow-input.js"
import { drawFlow, type FlowDrawing } from "./flow-layout.js"

const chords = 24
const close = 0.02

function outline(d: string): Point[] {
  const points: Point[] = []
  for (const segment of pathSegments(d, true)) {
    if (segment.kind === "close") continue
    const from = points.at(-1)
    if (segment.kind === "cubic" && from !== undefined)
      for (let step = 1; step <= chords; step += 1) {
        const t = step / chords
        const u = 1 - t
        const at = (axis: "x" | "y") =>
          u ** 3 * from[axis] +
          3 * u * u * t * segment.c1[axis] +
          3 * u * t * t * segment.c2[axis] +
          t ** 3 * segment.to[axis]
        points.push({ x: at("x"), y: at("y") })
      }
    else points.push(segment.to)
  }
  return points
}

type Shape = { readonly points: readonly Point[]; readonly around: Box }

function shapeOf(points: readonly Point[]): Shape {
  const xs = points.map(({ x }) => x)
  const ys = points.map(({ y }) => y)
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { points, around: { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y } }
}

const covers = ({ points, around: { x, y, w, h } }: Shape, point: Point) =>
  point.x > x && point.x < x + w && point.y > y && point.y < y + h && holds(points, point) && !edgeNear(points, point)

function holds(shape: readonly Point[], { x, y }: Point) {
  let inside = false
  shape.forEach((a, at) => {
    const b = shape[(at + 1) % shape.length]!
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  })
  return inside
}

function edgeNear(shape: readonly Point[], { x, y }: Point) {
  return shape.some((a, at) => {
    const b = shape[(at + 1) % shape.length]!
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
    const t = length === 0 ? 0 : Math.min(1, Math.max(0, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / length))
    return Math.hypot(a.x + t * (b.x - a.x) - x, a.y + t * (b.y - a.y) - y) < 0.1
  })
}

const corners = ({ x, y, w, h }: Box): Point[] => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
]

const spread = ({ x, y, w, h }: Box, across: number, down: number): Point[] =>
  Array.from({ length: across * down }, (_, at) => ({
    x: x + (w * ((at % across) + 0.5)) / across,
    y: y + (h * (Math.floor(at / across) + 0.5)) / down,
  }))

const size = fc.option(fc.record({ w: fc.integer({ min: 40, max: 200 }), h: fc.integer({ min: 24, max: 70 }) }), {
  nil: undefined,
})
const box = fc.record({
  x: fc.integer({ min: 0, max: 200 }),
  y: fc.integer({ min: 0, max: 300 }),
  w: fc.integer({ min: 1100, max: 1728 }),
  h: fc.integer({ min: 450, max: 900 }),
})

const funnel = fc
  .record({
    box,
    first: fc.integer({ min: 100, max: 5000 }),
    steps: fc.array(
      fc.record({
        lost: fc.array(fc.double({ min: 0.02, max: 0.3, noNaN: true }), { maxLength: 2 }),
        each: fc.constantFrom(1, 1, 1, 0.5, 3),
        label: size,
        exit: size,
      }),
      { minLength: 1, maxLength: 5 },
    ),
    loops: fc.boolean(),
    loop: size,
    last: size,
    fixed: fc.boolean(),
  })
  .map(({ box: into, first, steps, loops, loop, last, fixed }) => {
    const flows: Record<string, unknown>[] = []
    let amount = first
    steps.forEach(({ lost, each, exit }, at) => {
      const gone = lost.map((share) => Math.max(1, Math.round(amount * share)))
      const kept = amount - gone.reduce((sum, one) => sum + one, 0)
      flows.push({ from: `S${String(at)}`, to: `S${String(at + 1)}`, amount: kept, becomes: kept * each })
      for (const one of gone) flows.push({ from: `S${String(at)}`, amount: one, label: exit })
      amount = kept * each
    })
    if (loops && steps.length > 1) {
      const back = Math.min(first, amount) / 2
      flows.push({ from: `S${String(steps.length)}`, to: "S0", amount: back, label: loop })
      flows.push({ from: `S${String(steps.length)}`, amount: amount - back })
    }
    const stages = [...steps.map(({ label }) => label), last].map((label, at) => ({
      name: `S${String(at)}`,
      label,
      ...(fixed ? { x: into.x + 140 + Math.round(((into.w - 420) * at) / steps.length) } : {}),
    }))
    return { box: into, stages, flows }
  })

const tree = fc
  .record({
    box,
    roots: fc.array(fc.integer({ min: 100, max: 1000 }), { minLength: 1, maxLength: 2 }),
    splits: fc.array(fc.array(fc.integer({ min: 1, max: 9 }), { minLength: 1, maxLength: 3 }), {
      minLength: 2,
      maxLength: 5,
    }),
    labels: fc.array(size, { minLength: 1, maxLength: 12 }),
    exit: fc.boolean(),
    fixed: fc.boolean(),
  })
  .map(({ box: into, roots, splits, labels, exit, fixed }) => {
    const flows: Record<string, unknown>[] = []
    const stages = roots.map((amount, at) => ({ name: `R${String(at)}`, amount }))
    splits.forEach((parts, at) => {
      const parent = stages[at]
      if (parent === undefined) return
      const all = parts.reduce((sum, part) => sum + part, 0)
      parts.forEach((part, each) => {
        const child = { name: `${parent.name}.${String(each)}`, amount: (parent.amount * part) / all }
        stages.push(child)
        flows.push({ from: parent.name, to: child.name, amount: child.amount })
      })
    })
    const used = stages.filter(({ name }) => flows.some(({ from, to }) => from === name || to === name))
    const end = used.at(-1)!
    if (exit) flows.push({ from: end.name, amount: end.amount, label: labels[0] })
    const depth = ({ name }: { name: string }) => name.split(".").length - 1
    const pitch = Math.round((into.w - 260) / Math.max(1, ...used.map(depth)))
    return {
      box: into,
      stages: used.map((stage, at) => ({
        name: stage.name,
        label: labels[at % labels.length],
        ...(fixed ? { x: into.x + pitch * depth(stage) } : {}),
      })),
      flows,
    }
  })

function check(ask: { box: Box; flows: Record<string, unknown>[] }, drawing: FlowDrawing) {
  const { x, y, w, h } = ask.box
  const { scale, stages, flows } = drawing
  const bands = flows.map(({ d }) => outline(d))
  const labels = [...stages, ...flows].flatMap(({ label }) => (label === undefined ? [] : [label]))
  const boxes = [...stages.map((stage) => stage.box), ...labels, ...flows.flatMap(({ run }) => run ?? [])]
  const outside = [...bands.flat(), ...boxes.flatMap(corners)].filter(
    (point) => point.x < x - close || point.x > x + w + close || point.y < y - close || point.y > y + h + close,
  )
  expect(outside).toEqual([])
  const boxOf = new Map(stages.map((stage) => [stage.name, stage.box]))
  const meets = (band: readonly Point[], stage: Box) => {
    const ends = band.filter((point) => Math.abs(point.x - stage.x) < close && point.y > stage.y - close)
    return ends.filter((point) => point.y < stage.y + stage.h + close).map((point) => point.y)
  }
  const tiles = new Map<string, number[][]>()
  ask.flows.forEach((flow, at) => {
    const amount = Number(flow.amount)
    const out = meets(bands[at]!, boxOf.get(String(flow.from))!)
    expect(Math.max(...out) - Math.min(...out)).toBeCloseTo(amount * scale, 1)
    tiles.set(`${String(flow.from)} out`, [...(tiles.get(`${String(flow.from)} out`) ?? []), out])
    if (flow.to === undefined) {
      expect(flows[at]!.run!.w).toBeCloseTo(amount * scale, 1)
      return
    }
    const into = meets(bands[at]!, boxOf.get(String(flow.to))!)
    expect(Math.max(...into) - Math.min(...into)).toBeCloseTo(Number(flow.becomes ?? amount) * scale, 1)
    tiles.set(`${String(flow.to)} in`, [...(tiles.get(`${String(flow.to)} in`) ?? []), into])
  })
  for (const each of tiles.values()) {
    const ends = each.map((ys) => [Math.min(...ys), Math.max(...ys)] as const).sort((a, b) => a[0] - b[0])
    ends.slice(1).forEach(([start], at) => expect(start).toBeCloseTo(ends[at]![1], 5))
  }
  const shapes = bands.map(shapeOf)
  expect(spread(ask.box, 60, 40).filter((point) => shapes.filter((shape) => covers(shape, point)).length > 1)).toEqual(
    [],
  )
  const solid = [...shapes, ...stages.map((stage) => shapeOf(corners(stage.box)))]
  for (const [at, label] of labels.entries()) {
    const points = [...spread(label, 12, 6), ...corners(label)]
    expect(points.filter((point) => solid.some((shape) => covers(shape, point)))).toEqual([])
    for (const other of labels.slice(at + 1))
      expect(
        label.x + label.w <= other.x + close ||
          other.x + other.w <= label.x + close ||
          label.y + label.h <= other.y + close ||
          other.y + other.h <= label.y + close,
      ).toBe(true)
  }
}

it.each([
  ["a funnel", funnel],
  ["a splitting flow", tree],
] as const)("keeps %s to scale, inside its box and clear of every label, or says why not", (_, asks) => {
  const seen = { drawn: 0, refused: 0 }
  fc.assert(
    fc.property(asks, (ask) => {
      let drawing: FlowDrawing
      try {
        drawing = drawFlow(readFlow(ask))
      } catch (caught) {
        expect(caught).toBeInstanceOf(FlowFault)
        expect((caught as FlowFault).message).toMatch(/[.]$/)
        seen.refused += 1
        return
      }
      seen.drawn += 1
      check(ask, drawing)
      expect(drawFlow(readFlow(ask))).toEqual(drawing)
    }),
    { numRuns: 200 },
  )
  expect(seen.drawn).toBeGreaterThan(seen.refused)
})

it("answers extreme numbers with finite ones, or refuses in plain words", () => {
  const any = fc.oneof(
    fc.double({ min: 0, minExcluded: true, noNaN: true, noDefaultInfinity: true }),
    fc.integer({ min: 1, max: 1000 }),
  )
  const numbers = (value: unknown): number[] =>
    typeof value === "number"
      ? [value]
      : typeof value === "object" && value !== null
        ? Object.values(value).flatMap(numbers)
        : []
  fc.assert(
    fc.property(any, any, any, any, fc.option(any, { nil: undefined }), (w, h, on, gone, scale) => {
      const ask = {
        box: { x: 0, y: 0, w, h },
        scale,
        stages: [{ name: "A" }, { name: "B" }],
        flows: [
          { from: "A", to: "B", amount: on },
          { from: "A", amount: gone },
        ],
      }
      try {
        const drawing = drawFlow(readFlow(ask))
        expect(numbers(drawing).filter((each) => !Number.isFinite(each))).toEqual([])
        expect(drawing.flows.map(({ d }) => d).join("")).not.toMatch(/NaN|Infinity/)
      } catch (caught) {
        if (!(caught instanceof FlowFault)) throw caught
        expect(caught.message).not.toMatch(/NaN|Infinity/)
      }
    }),
    { numRuns: 500 },
  )
})
