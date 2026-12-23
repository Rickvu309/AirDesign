import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, threadMs } from "../index.js"
import { memoryDecks } from "../testing/memory-decks.js"
import { readTimeline, TimelineFault } from "./timeline-input.js"
import { layTimeline } from "./timeline-layout.js"

const box = { x: 380, y: 200, w: 1480, h: 800 }
const label = { w: 120, h: 28 }
const lay = (asked: Record<string, unknown>) => layTimeline(readTimeline({ box, ...asked }))
const refused = (asked: Record<string, unknown>) => {
  try {
    lay(asked)
  } catch (thrown) {
    if (thrown instanceof TimelineFault) return { field: thrown.field, note: thrown.message }
    throw thrown
  }
  return undefined
}

const heaviest = (count: number) => ({
  box: { x: 0, y: 0, w: 6000, h: 9000 },
  lanes: ["A", "B"],
  moments: Array.from({ length: count }, (_, at) => ({
    id: `m${String(at)}`,
    lane: "A",
    at: at * 0.55,
    label: { w: 8 + ((at * 7) % 21), h: 9 + ((at * 23) % 51) },
  })),
  zoom: [{ from: 0, to: 0.4 }],
})

const order = {
  lanes: ["App", "Courier", "Kitchen"],
  spans: [
    { id: "ride", lane: "Courier", from: 16, to: 24, label },
    { id: "cook", lane: "Kitchen", from: 2, to: 17, label },
    { id: "cold", lane: "Kitchen", from: 17, to: 24, label },
  ],
  moments: [
    { id: "ordered", lane: "App", at: 0, label },
    { id: "sent", lane: "App", at: 2, label },
  ],
  messages: [{ from: "ride", to: "cold", at: 24 }],
}

describe("a timeline", () => {
  it("draws equal lengths of time at equal lengths", () => {
    const { spans } = lay(order)
    const perMinute = spans.map(({ box: { w } }, at) => w / (order.spans[at]!.to - order.spans[at]!.from))
    for (const each of perMinute) expect(each).toBeCloseTo(perMinute[0]!, 1)
    expect(spans[1]!.box.x + spans[1]!.box.w).toBeCloseTo(spans[2]!.box.x, 1)
  })

  it("puts what runs at the same time on two rows of its lane, and steps in a row on one", () => {
    const { spans } = lay({
      lanes: ["Proposed"],
      spans: [
        { id: "auth", lane: "Proposed", from: 0, to: 30 },
        { id: "cart", lane: "Proposed", from: 30, to: 65 },
        { id: "inventory", lane: "Proposed", from: 30, to: 75 },
        { id: "card", lane: "Proposed", from: 75, to: 160 },
      ],
    })
    const [auth, cart, inventory, card] = spans.map((span) => span.box)
    expect([cart!.y, card!.y]).toEqual([auth!.y, auth!.y])
    expect(inventory!.y).toBeGreaterThanOrEqual(cart!.y + cart!.h)
  })

  it("ends each message on both its layers at its own time", () => {
    const { messages, spans } = lay(order)
    const { from, to, route } = messages[0]!.line
    const [ride, , cold] = spans.map((span) => span.box)
    expect(route).toBe("straight")
    expect([from.layer, from.side, to.layer, to.side]).toEqual(["ride", "bottom", "cold", "top"])
    expect(ride!.x + ride!.w * from.along).toBeCloseTo(cold!.x + cold!.w * to.along, 1)
  })

  it("grows a short, busy stretch by a whole number and says so", () => {
    const { zoom, spans, ticks } = lay({
      lanes: ["Phone", "Card"],
      spans: [
        { id: "wait", lane: "Phone", from: 1, to: 4 },
        { id: "charge", lane: "Card", from: 0, to: 0.48, label },
      ],
      zoom: [{ from: 0, to: 0.5 }],
    })
    expect(Number.isInteger(zoom!.times)).toBe(true)
    const plain = spans[0]!.box.w / 3
    expect(spans[1]!.box.w / 0.48 / plain).toBeCloseTo(zoom!.times, 1)
    expect(zoom!.boxes[0]!.w).toBeGreaterThanOrEqual(box.w * 0.4)
    expect(ticks.filter(({ at }) => at > 0 && at < 0.5).length).toBeGreaterThan(1)
  })

  it("draws every enlarged stretch at one scale", () => {
    const { zoom } = lay({
      lanes: ["Phone"],
      spans: [{ id: "wait", lane: "Phone", from: 0, to: 4.3 }],
      zoom: [
        { from: 4, to: 4.3 },
        { from: 0, to: 0.6 },
      ],
    })
    expect(zoom!.boxes[0]!.w).toBeCloseTo(zoom!.boxes[1]!.w * 2, 0)
  })

  it.each([
    [0, 36, [0, 5, 10, 15, 20, 25, 30, 35]],
    [0, 410, [0, 100, 200, 300, 400]],
    [0.2, 0.9, [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]],
  ])("ticks %d to %d at round values", (from, to, at) => {
    const { ticks } = lay({ lanes: ["A"], spans: [{ id: "a", lane: "A", from, to }] })
    expect(ticks.map((tick) => tick.at)).toEqual(at)
  })

  it("ticks where it is told, for months and days", () => {
    const { ticks } = lay({ lanes: ["A"], spans: [{ id: "a", lane: "A", from: 0, to: 90 }], ticks: [59, 0, 31] })
    expect(ticks.map((tick) => tick.at)).toEqual([0, 31, 59])
  })

  it("joins a label set further off to its moment with a line", () => {
    const moments = [0, 4, 8, 12, 100].map((at) => ({
      id: `m${String(at)}`,
      lane: "A",
      at,
      label: { ...label, w: 200 },
    }))
    const found = lay({ lanes: ["A"], moments }).moments
    const led = found.filter(({ leader }) => leader !== undefined)
    expect(led.length).toBeGreaterThan(0)
    for (const { id, leader } of led) expect(leader!.from.layer).toBe(id)
  })

  it("leaves each label a pixel more than its measured words, so paint does not wrap them", () => {
    const exact = { w: 129.53125, h: 30.796875 }
    const spans = [{ id: "a", lane: "A", from: 0, to: 9, label: exact }]
    const moments = [{ id: "b", lane: "A", at: 9, label: exact }]
    const result = lay({ lanes: ["A"], spans, moments })
    for (const { label: placed } of [...result.spans, ...result.moments])
      expect(placed).toMatchObject({ w: 131, h: 31 })
  })

  it("says when a message passes over another layer", () => {
    const spans = ["A", "B", "C"].map((lane) => ({ id: lane, lane, from: 0, to: 9 }))
    const { notes } = lay({ lanes: ["A", "B", "C"], spans, messages: [{ from: "A", to: "C", at: 4 }] })
    expect(notes).toEqual([expect.stringContaining('passes over "B"')])
  })

  it.each([
    ["nothing to draw", { lanes: ["A"] }, "spans", "at least one"],
    ["an unknown lane", { lanes: ["A"], spans: [{ id: "a", lane: "B", from: 0, to: 1 }] }, "lanes", '"B"'],
    [
      "a span that ends before it starts",
      { lanes: ["A"], spans: [{ id: "a", lane: "A", from: 3, to: 1 }] },
      "spans[0].to",
      "before it starts",
    ],
    [
      "a message sent when its span is over",
      { ...order, messages: [{ from: "cook", to: "ride", at: 20 }] },
      "messages[0].from",
      "2 to 17",
    ],
    [
      "a span too short to see",
      {
        lanes: ["A"],
        spans: [
          { id: "a", lane: "A", from: 0, to: 1 },
          { id: "b", lane: "A", from: 1, to: 900 },
        ],
      },
      "spans",
      "zoom",
    ],
    [
      "moments that would touch",
      { lanes: ["A"], moments: [0, 1, 900].map((at) => ({ id: String(at), lane: "A", at })) },
      "moments",
      "zoom",
    ],
    [
      "labels with no room",
      {
        ...order,
        moments: Array.from({ length: 24 }, (_, at) => ({
          id: `n${String(at)}`,
          lane: "App",
          at,
          label: { w: 700, h: 28 },
        })),
      },
      "label",
      "zoom",
    ],
    ["lanes taller than the box", { ...order, box: { ...box, h: 180 } }, "box", "180"],
    ["a zoom over most of the time", { ...order, zoom: [{ from: 0, to: 20 }] }, "zoom", "shorter"],
    [
      "more items than a slide holds",
      { ...heaviest(20), messages: Array.from({ length: 11 }, () => ({ from: "m0", to: "m1", at: 0 })) },
      "spans",
      "30",
    ],
    [
      "times too far apart to work out",
      { lanes: ["A"], spans: [{ id: "a", lane: "A", from: -1.7e308, to: 1.7e308 }] },
      "box",
      "smaller numbers",
    ],
    ["a box too large to work out", { ...order, box: { ...box, x: 1.7e308, w: 1.7e308 } }, "box", "smaller numbers"],
    ["ticks that would touch", { ...order, ticks: [0, 1] }, "ticks", "close"],
  ])("refuses %s, and says what to change", (_, asked, field, words) => {
    const fault = refused(asked)
    expect(fault?.field).toBe(field)
    expect(fault?.note).toContain(words)
  })
})

it("works out the heaviest timeline it takes in under 100 ms of processor time", () => {
  const spent = Array.from({ length: 3 }, () => {
    const from = threadMs()
    expect(refused(heaviest(30))).toBeUndefined()
    return threadMs() - from
  })
  expect(Math.min(...spent)).toBeLessThan(100)
})

it("hands a script boxes and lines that insert takes as they are, and the line follows its bar", async () => {
  const started = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom
  const decks = memoryDecks(() => started, new Map([["time", started]]))
  const script = `
    const slide = get().slides[0].id ?? get().slides[0]
    const bar = () => insert({ parent: slide, kind: "shape", shape: "rect", box: { x: 0, y: 0, w: 9, h: 9 } })
    const [ride, cook] = [bar(), bar()]
    const t = timelineGeometry({ box: ${JSON.stringify(box)}, lanes: ["Courier", "Kitchen"], spans: [
      { id: ride, lane: "Courier", from: 0, to: 9 }, { id: cook, lane: "Kitchen", from: 2, to: 7 }
    ], messages: [{ from: ride, to: cook, at: 4 }] })
    for (const span of t.spans) update({ target: span.id, box: span.box })
    insert({ parent: slide, kind: "line", ...t.messages[0].line })`
  const session = { agent: "time", mint: () => "m", once: "time" }
  const answer = await callTool("airdesign_execute", { deck: "time", script }, session, decks)
  expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
  const nodes = [...decks.decks.get("time" as DeckId)!.nodes.values()]
  const line = nodes.map((node) => doom.propOf(node, "geometry")).find((geometry) => geometry?.kind === "line")
  expect(line).toMatchObject({ start: { site: "b", along: 0.444444 }, end: { site: "t", along: 0.4 } })
})
