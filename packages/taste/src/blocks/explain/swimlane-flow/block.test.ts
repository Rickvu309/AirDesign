import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { drawnBlock } from "../../../testing/drawn-block.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, room: { readonly h?: number } = {}) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("swimlane-flow", props, { theme, size, room })] }],
  })
  const boxes = new Map<string, Box>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      boxes.set(doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId)!, "name") ?? "", box)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    box: (name: string) => boxes.get(name)!,
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const claim = {
  lanes: ["Patient", "Clinic"],
  steps: [
    { lane: "Patient", step: "Books a visit" },
    { lane: "Clinic", step: "Sees the patient" },
    { lane: "Patient", step: "Pays the bill" },
  ],
}

const inside = (inner: Box, outer: Box) =>
  inner.y >= outer.y && inner.y + inner.h <= outer.y + outer.h && inner.x >= outer.x

describe("swimlane-flow", () => {
  it("puts each step in its owner's lane, left to right in order, from Start to End", () => {
    const flow = drawn(claim)
    expect(inside(flow.box("Books a visit"), flow.box("Lane: Patient"))).toBe(true)
    expect(inside(flow.box("Sees the patient"), flow.box("Lane: Clinic"))).toBe(true)
    const order = ["Start", "Books a visit", "Sees the patient", "Pays the bill", "End"].map((name) => flow.box(name).x)
    expect(order).toEqual(order.toSorted((one, two) => one - two))
    expect(flow.box("Sees the patient to Pays the bill")).toBeDefined()
    expect(flow.problems()).toEqual([])
  })

  it.each([
    ["at its own height", {}],
    ["grown into a taller room", { h: 600 }],
  ])("fills each lane with its name and gives every lane one height %s", (_, room) => {
    const flow = drawn(
      {
        steps: [
          { lane: "Customer", step: "Returns the item with its receipt and the box it came in" },
          { lane: "Store team", step: "Checks it" },
          { lane: "Finance", step: "Refunds the card" },
        ],
      },
      room,
    )
    const heights = ["Customer", "Store team", "Finance"].map((owner) => {
      const lane = flow.box(`Lane: ${owner}`)
      const name = flow.box(`Lane: ${owner} owner`)
      expect(name.y).toBeCloseTo(lane.y, 0)
      expect(lane.y + lane.h - (name.y + name.h)).toBeLessThanOrEqual(2)
      return Math.round(lane.h)
    })
    expect(new Set(heights).size).toBe(1)
  })

  it("gives every step one size and keeps Start and End no taller than a step", () => {
    const flow = drawn({}, { h: 600 })
    const steps = ["Returns the item", "Checks the item", "Logs the return", "Refunds the card", "Sees the refund"].map(
      (name) => flow.box(name),
    )
    expect(new Set(steps.map(({ w, h }) => `${String(Math.round(w))}x${String(Math.round(h))}`)).size).toBe(1)
    for (const end of ["Start", "End"]) expect(flow.box(end).h).toBeLessThanOrEqual(steps[0]!.h)
  })

  it("draws its default without a problem", () => {
    expect(drawn({}).problems()).toEqual([])
  })

  const refused = (props: object) => () => block("swimlane-flow", props, { theme, size })

  it.each([
    ["a lane named twice", { lanes: ["Patient", "Patient"] }, /named "Patient"/],
    [
      "a step in no lane",
      { steps: [...claim.steps, { lane: "Billing", step: "Sends a bill" }] },
      /add the lane of the owner who does it/,
    ],
  ])("refuses %s, naming the fix", (_, props, note) => {
    expect(refused({ ...claim, ...props })).toThrow(note)
  })
})

it.each([
  [
    "one lane",
    {
      lanes: Array.from({ length: 1 }, (_, at) => `Team ${String(at)}`),
      steps: Array.from({ length: 3 }, (_, at) => ({ lane: `Team ${String(at % 1)}`, step: `Do ${String(at)}` })),
    },
    { field: "lanes", code: "block-form", note: /process flow/ },
  ],
  [
    "one owner for every step",
    {
      lanes: Array.from({ length: 2 }, (_, at) => `Team ${String(at)}`),
      steps: Array.from({ length: 3 }, (_, at) => ({ lane: `Team ${String(0)}`, step: `Do ${String(at)}` })),
    },
    { field: "steps", code: "block-form", note: /same owner/ },
  ],
  [
    "a ninth step",
    {
      lanes: Array.from({ length: 2 }, (_, at) => `Team ${String(at)}`),
      steps: Array.from({ length: 9 }, (_, at) => ({ lane: `Team ${String(at % 2)}`, step: `Do ${String(at)}` })),
    },
    { field: "steps", code: "block-count", note: /9 steps are more than the 8 .* two slides/ },
  ],
  [
    "seven steps along a lane",
    {
      lanes: Array.from({ length: 2 }, (_, at) => `Team ${String(at)}`),
      steps: Array.from({ length: 8 }, (_, at) => ({
        lane: `Team ${String(at === 7 ? 1 : 0)}`,
        step: `Do ${String(at)}`,
      })),
    },
    { field: "steps", code: "block-count", note: /7 steps in "Team 0" are more than the 6/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("swimlane-flow", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("swimlane-flow", {}).notes).toEqual([])
  expect(
    notedDraw("swimlane-flow", {
      lanes: Array.from({ length: 8 }, (_, at) => `Team ${String(at)}`),
      steps: Array.from({ length: 8 }, (_, at) => ({ lane: `Team ${String(at % 8)}`, step: `Do ${String(at)}` })),
    }).refused,
  ).toMatch(/^box: .*px/)
  expect(
    notedDraw("swimlane-flow", {
      lanes: Array.from({ length: 7 }, (_, at) => `Team ${String(at)}`),
      steps: Array.from({ length: 7 }, (_, at) => ({ lane: `Team ${String(at % 7)}`, step: `Do ${String(at)}` })),
    }).notes[0],
  ).toMatchObject({ field: "lanes", code: "block-count" })
})

it("keeps the height of its least width when it is offered a narrower room", () => {
  const heightIn = (w: number) => drawnBlock("swimlane-flow", {}, theme, size, { w }).named("Swimlane flow").h
  expect(heightIn(840)).toBe(heightIn(1248))
  expect(heightIn(840)).toBeLessThan(size.h / 2)
})
