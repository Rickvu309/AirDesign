import fc from "fast-check"
import { expect, it } from "vitest"

import { type Box, readTimeline, TimelineFault } from "./timeline-input.js"
import { layTimeline, type Timeline } from "./timeline-layout.js"

const box = { x: 100, y: 100, w: 1500, h: 900 }
const lanes = ["one", "two", "three", "four"]
const words = fc.record({ w: fc.integer({ min: 20, max: 260 }), h: fc.integer({ min: 20, max: 60 }) })
const lane = fc.constantFrom(...lanes)

const asking = (zoomed: boolean) =>
  fc
    .record({
      spans: fc.array(
        fc.record({ lane, from: fc.integer({ min: 0, max: 90 }), long: fc.integer({ min: 1, max: 40 }), label: words }),
        { minLength: 1, maxLength: 9 },
      ),
      moments: fc.array(fc.record({ lane, at: fc.integer({ min: 0, max: 130 }), label: words }), { maxLength: 6 }),
      sent: fc.array(fc.record({ from: fc.nat(), to: fc.nat(), share: fc.integer({ min: 0, max: 4 }), label: words }), {
        maxLength: 5,
      }),
      zoom: zoomed ? fc.integer({ min: 0, max: 110 }) : fc.constant(undefined),
    })
    .map(({ spans: drawn, moments, sent, zoom }) => {
      const spans = drawn.map(({ long, ...span }, at) => ({ id: `s${String(at)}`, ...span, to: span.from + long }))
      const messages = sent.flatMap(({ from: one, to: two, share, label }) => {
        const [from, to] = [spans[one % spans.length]!, spans[two % spans.length]!]
        const [first, last] = [Math.max(from.from, to.from), Math.min(from.to, to.to)]
        if (first > last || from.lane === to.lane) return []
        return [{ from: from.id, to: to.id, at: first + ((last - first) * share) / 4, label }]
      })
      return {
        box,
        lanes,
        spans,
        moments: moments.map((moment, at) => ({ id: `m${String(at)}`, ...moment })),
        messages,
        ...(zoom === undefined ? {} : { zoom: [{ from: zoom, to: zoom + 9 }] }),
      }
    })

type Asked = ReturnType<typeof asking> extends fc.Arbitrary<infer T> ? T : never

function drawn(given: Asked): Timeline | undefined {
  try {
    return layTimeline(readTimeline(given))
  } catch (thrown) {
    if (thrown instanceof TimelineFault) return undefined
    throw thrown
  }
}

const slack = 0.05
const meets = (a: Box, b: Box) =>
  a.x + slack < b.x + b.w && b.x + slack < a.x + a.w && a.y + slack < b.y + b.h && b.y + slack < a.y + a.h

type Line = NonNullable<Timeline["spans"][number]["leader"]> | Timeline["messages"][number]["line"]

function strokeOf(line: Line, boxes: ReadonlyMap<string, Box>) {
  const spot = (end: Line["from"] | Line["to"]) => {
    if (!("layer" in end)) return end
    const on = boxes.get(end.layer)!
    return { x: on.x + on.w * (end.along ?? 0), y: end.side === "top" ? on.y : on.y + on.h }
  }
  const [a, b] = [spot(line.from), spot(line.to)]
  expect(Math.abs(a.x - b.x)).toBeLessThan(0.1)
  return { x: a.x - 1, y: Math.min(a.y, b.y), w: 2, h: Math.abs(a.y - b.y) }
}

type Named = { readonly of: string; readonly box: Box }

function check(given: Asked, result: Timeline) {
  const items = [...result.spans, ...result.moments]
  const boxes = new Map(items.map((item) => [item.id, item.box]))
  const labels = [
    ...items.flatMap(({ id, label }) => (label === undefined ? [] : [{ of: id, box: label }])),
    ...result.messages.map(({ label }, at) => ({ of: `message ${String(at)}`, box: label! })),
  ]
  const inside = new Set(result.spans.filter((span) => span.inside === true).map(({ id }) => id))
  const strokes = [
    ...result.messages.map(({ line }) => strokeOf(line, boxes)),
    ...items.flatMap(({ leader }) => (leader === undefined ? [] : [strokeOf(leader, boxes)])),
  ]
  const every = [
    ...boxes.values(),
    ...labels.map((label) => label.box),
    ...strokes,
    ...result.ticks.map((tick) => tick.label),
    ...result.lanes.map((each) => each.box),
    ...(result.zoom?.boxes ?? []),
  ]
  const outside = every.filter(
    ({ x, y, w, h }) =>
      x < box.x - slack || y < box.y - slack || x + w > box.x + box.w + slack || y + h > box.y + box.h + slack,
  )
  expect(outside).toEqual([])
  expect(labels.length).toBe(given.spans.length + given.moments.length + given.messages.length)
  const clashes: string[] = []
  const apart = (one: Named, two: Named) => {
    if (meets(one.box, two.box)) clashes.push(`${one.of} and ${two.of}`)
  }
  const pairs = (list: readonly Named[]) =>
    list.forEach((one, at) => list.slice(at + 1).forEach((two) => apart(one, two)))
  pairs(labels)
  pairs(result.spans.map((span) => ({ of: span.id, box: span.box })))
  pairs(result.ticks.map((tick) => ({ of: `tick ${String(tick.at)}`, box: tick.label })))
  for (const one of labels) {
    for (const stroke of strokes) apart(one, { of: "a line", box: stroke })
    for (const { id: of, box: on } of items) if (of !== one.of || !inside.has(of)) apart(one, { of, box: on })
  }
  expect(clashes).toEqual([])
}

function lengthsHold(given: Asked, result: Timeline) {
  const [zoom] = given.zoom ?? []
  const times = result.zoom?.times ?? 1
  const drawnLength = (from: number, to: number) => {
    const large = zoom === undefined ? 0 : Math.max(0, Math.min(to, zoom.to) - Math.max(from, zoom.from))
    return to - from + large * (times - 1)
  }
  const units = given.spans.map(({ from, to }, at) => result.spans[at]!.box.w / drawnLength(from, to))
  for (const unit of units) expect(unit).toBeCloseTo(units[0]!, 1)
}

it.each([
  ["at one scale", false],
  ["with a stretch enlarged", true],
])("keeps every part in the box and every label clear %s, true to scale, or refuses", (_, zoomed) => {
  let landed = 0
  let tried = 0
  fc.assert(
    fc.property(asking(zoomed), (given) => {
      const result = drawn(given)
      tried += 1
      if (result === undefined) return
      landed += 1
      check(given, result)
      lengthsHold(given, result)
      expect(drawn(given)).toEqual(result)
    }),
    { numRuns: 150 },
  )
  expect(landed / tried).toBeGreaterThan(0.3)
})
