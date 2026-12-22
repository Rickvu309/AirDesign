import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { BlockPropertyError } from "../../../tree/index.js"
import { block, formats, styles, variablesOf } from "../../../index.js"
import { lineProblems } from "../../../line-problems.js"
import { isText, layersOf } from "../../../testing/layers.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const measure = doom.measureWith({})

it.each(formats)("centers the five-state payment lifecycle and its retry loop in $name", (format) => {
  const { theme } = styles[0]!
  const layers = layersOf("state-machine", theme, format)
  const states = layers.filter(({ name }) => name.startsWith("State: "))
  const chart = layers.find(({ name }) => name === "Lifecycle")!
  const bodyW = Number(variablesOf(theme, format.size)["layout.region.body.w"])
  expect(states).toHaveLength(5)
  expect(new Set(states.map(({ box }) => box.y)).size).toBe(format.name === "wide" ? 2 : 3)
  expect(chart.box.x + chart.box.w / 2).toBe(bodyW / 2)
  const awaitingCard = "awaiting_card"
  const state = states.find(({ name }) => name === `State: ${awaitingCard}`)!
  const id = layers.find(({ name }) => name === `State ID: ${awaitingCard}`)!
  const stateName = layers.find(({ name }) => name === `State name: ${awaitingCard}`)!
  expect(id.chars?.replaceAll("\n", "")).toBe(awaitingCard)
  expect(stateName.chars).toBe("Awaiting card")
  expect(id.box.y - stateName.box.y - stateName.box.h).toBeGreaterThanOrEqual(-0.01)
  expect(id.box.y + id.box.h).toBeLessThanOrEqual(state.box.y + state.box.h)
  const loop = layers.find(({ name }) => name === `Transition: ${awaitingCard} → ${awaitingCard}`)!
  expect(loop.ends).toEqual([state.id, state.id])
  expect(loop.hasArrowhead).toBe(true)
  expect(loop.box.w).toBeGreaterThanOrEqual(120)
  expect(loop.box.x).toBeGreaterThan(state.box.x)
  expect(loop.box.y + loop.box.h).toBeCloseTo(state.box.y)
  const label = layers.find(({ name }) => name === `Transition label: ${awaitingCard} → ${awaitingCard}`)!
  expect(label.chars).toMatch(/Decline\s+if can retry\s+\/ Request card/u)
  expect(label.chars).not.toMatch(/[[\]]/u)
  const labelGap = loop.box.y - (label.box.y + label.box.h)
  expect(labelGap).toBeGreaterThanOrEqual(0)
  expect(labelGap).toBeLessThan(12)
  expect(layers.find(({ name }) => name === "Initial dot")?.shape).toBe("ellipse")
  expect(layers.find(({ name }) => name === "Final ring")?.shape).toBe("ellipse")
  expect(layers.find(({ name }) => name === "Final dot")?.shape).toBe("ellipse")
})

it("places the refund trigger beside its vertical transition in the wide state-machine sample", () => {
  const layers = layersOf("state-machine", styles[0]!.theme, formats[0]!)
  const route = layers.find(({ name }) => name === "Transition: captured → refund_pending")!
  const label = layers.filter(isText).find(({ name }) => name === "Transition label: captured → refund_pending")!
  expect(route.box.w).toBe(0)
  const { x, w } = label.ink
  const gap = Math.min(Math.abs(route.box.x - x), Math.abs(route.box.x - x - w))
  expect(gap).toBeGreaterThan(0)
  expect(gap).toBeLessThan(16)
})

it("names both close blocks when the transition signature is missing", () => {
  expect(() =>
    block("state-machine", { transitions: [] }, { theme: styles[0]!.theme, size: formats[0]!.size }),
  ).toThrow(
    expect.objectContaining({ constructor: BlockPropertyError, message: expect.stringMatching(/flowchart.*cycle/u) }),
  )
})

it.each(formats)("fits six states and eight transitions in $name", ({ size }) => {
  const states = ["New", "Queued", "Running", "Paused", "Resuming", "Finished"].map((name) => ({
    id: name.toLowerCase(),
    name,
  }))
  const transitions = [
    { from: "$initial", to: "new" },
    { from: "new", to: "queued", event: "Submit", guard: "valid", effect: "Queue" },
    { from: "queued", to: "running", event: "Start" },
    { from: "running", to: "paused", event: "Pause" },
    { from: "paused", to: "resuming", event: "Resume" },
    { from: "resuming", to: "finished", event: "Complete" },
    { from: "finished", to: "$final" },
    { from: "finished", to: "finished", event: "Read result" },
  ]
  const theme = styles[0]!.theme
  const tree = block(
    "state-machine",
    { heading: "A valid job enters the queue", object: "Batch job", states, transitions },
    { theme, size },
  )
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  expect(lineProblems(grown.doom, doom.resolveSlide(grown.doom, grown.slides[0]!, measure))).toEqual([])
})

it("reads as UML notation with no key under it", () => {
  const layers = layersOf("state-machine", styles[0]!.theme, formats[0]!)
  expect(layers.filter(({ name }) => name.startsWith("Notation key"))).toEqual([])
})

const litTransitions = (props: object) => {
  const theme = styles[0]!.theme
  const size = formats[0]!.size
  const tree = block("state-machine", props, { theme, size })
  const { doom: drawn } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  return [...drawn.nodes.values()]
    .filter(
      (node) =>
        doom.propOf(node, "name")?.startsWith("Transition: ") === true &&
        JSON.stringify(doom.propOf(node, "strokes")).includes("accent1"),
    )
    .map((node) => doom.propOf(node, "name"))
}

it("lights the last guarded transition by default, whatever the heading says", () => {
  expect(litTransitions({})).toEqual(["Transition: captured → refund_pending"])
  expect(litTransitions({ heading: "A refund can wait for funds" })).toEqual(["Transition: captured → refund_pending"])
})

it("lights the transition named in focus and clears it with an empty list", () => {
  expect(litTransitions({ focus: ["authorized -> captured"] })).toEqual(["Transition: authorized → captured"])
  expect(litTransitions({ focus: [] })).toEqual([])
  expect(() => litTransitions({ focus: ["captured -> nowhere"] })).toThrow(/no transition runs/)
})

const lifecycle = (count: number, full = true) => ({
  states: Array.from({ length: count }, (_, at) => ({ id: `s${String(at)}`, name: `State ${String(at)}` })),
  transitions: [
    { from: "$initial", to: "s0" },
    ...Array.from({ length: count - 1 }, (_, at) => ({
      from: `s${String(at)}`,
      to: `s${String(at + 1)}`,
      event: "Go",
      ...(full && at === 0 ? { guard: "ready", effect: "Log" } : {}),
    })),
    { from: `s${String(count - 1)}`, to: "$final" },
  ],
})

it("notes a lifecycle with no full signature and one past six states, which it refuses in px", () => {
  expect(notedDraw("state-machine", {}).notes).toEqual([])
  const plain = notedDraw("state-machine", lifecycle(3, false))
  expect(plain).toMatchObject({ refused: undefined, problems: [] })
  expect(plain.notes).toEqual([
    { field: "transitions", code: "block-form", note: expect.stringMatching(/guard.*flowchart.*cycle/) },
  ])
  const many = notedDraw("state-machine", lifecycle(7))
  expect(many.notes).toEqual([{ field: "states", code: "block-count", note: expect.stringContaining("7 states") }])
  expect(many.refused).toMatch(/^box: .*px of height/)
})
