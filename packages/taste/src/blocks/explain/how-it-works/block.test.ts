import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { problemsWithoutIcons } from "../../../testing/icons.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "neutral")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object, room?: { readonly w: number }, look: doom.Theme = theme) {
  const tree = block("how-it-works", props, { theme: look, size, ...(room === undefined ? {} : { room }) })
  const placed =
    room === undefined
      ? tree
      : { ...tree, props: { ...(tree.props as object), box: { ...(tree.props as { box: Box }).box, w: room.w } } }
  const grown = doom.doomFromTree({ theme: look, size, slides: [{ children: [placed as doom.TreeNode] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const texts = new Map<string, NonNullable<doom.Resolved["text"]>>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      if (node.text !== null) texts.set(doom.propOf(stored, "name") ?? "", node.text)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  return {
    has: (name: string) => boxes.has(name),
    named: (role: string) => [...boxes.keys()].filter((name) => name.startsWith(`${role}: `)),
    box: (name: string) => boxes.get(name)!,
    text: (name: string) => doom.propOf(nodes.get(name), "text")?.chars ?? "",
    firstLine: (name: string) => {
      const line = texts.get(name)!.lines[0]!
      const [run] = line.runs
      return { middle: boxes.get(name)!.y + line.y + line.h / 2, size: run!.size, font: run!.font }
    },
    joins: (name: string) => {
      const geometry = doom.propOf(nodes.get(name), "geometry")
      if (geometry?.kind !== "line" || !("node" in geometry.start) || !("node" in geometry.end)) return []
      const named = (id: doom.NodeId) => doom.propOf(grown.doom.nodes.get(id), "name")
      return [named(geometry.start.node), named(geometry.end.node)]
    },
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const labelOf = (n: number) => `Step ${String(n)} here`
const card = ["Pay by card", "Earn cashback", "Watch it add up", "Get paid monthly"]

const steps = (count: number) =>
  Array.from({ length: count }, (_, at) => ({ label: labelOf(at + 1), caption: "One short line" }))

describe("how it works", () => {
  it("draws four numbered steps across in equal columns on one top edge, joined left to right", () => {
    const flow = drawn({})
    const columns = card.map((label) => flow.box(`Step: ${label}`))
    for (const column of columns) {
      expect(column.w).toBeCloseTo(columns[0]!.w)
      expect(column.y).toBeCloseTo(columns[0]!.y)
    }
    card.forEach((label, at) => {
      expect(flow.text(`Marker: ${label}`)).toBe(String(at + 1))
      expect(flow.box(`Label: ${label}`).y).toBeCloseTo(flow.box("Label: Pay by card").y)
      expect(flow.box(`Caption: ${label}`).y).toBeCloseTo(flow.box("Caption: Pay by card").y)
    })
    expect(flow.joins("Join: Pay by card to Earn cashback")).toEqual(["Marker: Pay by card", "Marker: Earn cashback"])
    expect(flow.joins("Join: Watch it add up to Get paid monthly")).toEqual([
      "Marker: Watch it add up",
      "Marker: Get paid monthly",
    ])
    expect(flow.named("Join")).toHaveLength(3)
    expect(flow.problems()).toEqual([])
  })

  it("starts every caption level when one label wraps to two lines", () => {
    const given = steps(4).map((step, at) =>
      at === 1 ? { ...step, label: "A much longer step label that has to wrap" } : step,
    )
    const flow = drawn({ steps: given })
    const long = "A much longer step label that has to wrap"
    expect(flow.box(`Label: ${long}`).h).toBeGreaterThan(flow.box(`Label: ${labelOf(1)}`).h)
    for (const label of [long, labelOf(3), labelOf(4)])
      expect(flow.box(`Caption: ${label}`).y).toBeCloseTo(flow.box(`Caption: ${labelOf(1)}`).y)
    expect(flow.box(`Step: ${long}`).w).toBeCloseTo(flow.box(`Step: ${labelOf(1)}`).w)
  })

  it("keeps a step with no caption, its number, label and column width", () => {
    const given = steps(4).map((step, at) => (at === 2 ? { ...step, caption: "" } : step))
    const flow = drawn({ steps: given })
    expect(flow.text(`Label: ${labelOf(3)}`)).toBe("Step 3 here")
    expect(flow.has(`Caption: ${labelOf(3)}`)).toBe(false)
    expect(flow.box(`Step: ${labelOf(3)}`).w).toBeCloseTo(flow.box(`Step: ${labelOf(1)}`).w)
    expect(flow.problems()).toEqual([])
  })

  it("draws no icon by default, and puts a given icon inside its own step beside the label", () => {
    expect(drawn({}).named("Icon")).toEqual([])
    const given = steps(3).map((step, at) => ({ ...step, icon: ["credit-card", "percent", "wallet"][at]! }))
    const flow = drawn({ steps: given })
    for (const n of [1, 2, 3]) {
      const icon = flow.box(`Icon: ${labelOf(n)}`)
      const label = flow.box(`Label: ${labelOf(n)}`)
      const step = flow.box(`Step: ${labelOf(n)}`)
      expect(icon.x + icon.w).toBeLessThanOrEqual(label.x)
      expect(icon.y).toBeLessThan(label.y + label.h)
      expect(label.y).toBeLessThan(icon.y + icon.h)
      expect(icon.x).toBeGreaterThanOrEqual(step.x)
      expect(icon.x + icon.w).toBeLessThanOrEqual(step.x + step.w)
    }
    expect(problemsWithoutIcons("how-it-works", { steps: given })).toEqual([])
  })

  it("runs the steps top to bottom in a box too narrow for them across, dropping the icons", () => {
    const given = steps(4).map((step) => ({ ...step, icon: "check" }))
    const flow = drawn({ steps: given }, { w: 624 })
    for (const n of [2, 3, 4]) {
      expect(flow.box(`Marker: ${labelOf(n)}`).x).toBeCloseTo(flow.box(`Marker: ${labelOf(1)}`).x)
      expect(flow.box(`Marker: ${labelOf(n)}`).y).toBeGreaterThan(flow.box(`Caption: ${labelOf(n - 1)}`).y)
    }
    expect(flow.named("Icon")).toEqual([])
    expect(flow.joins(`Join: ${labelOf(1)} to ${labelOf(2)}`)).toEqual([
      `Marker: ${labelOf(1)}`,
      `Marker: ${labelOf(2)}`,
    ])
    expect(flow.problems()).toEqual([])
  })

  it("starts each caption under its label when the steps run top to bottom, in every style", () => {
    for (const look of styles) {
      const flow = drawn({}, { w: 624 }, look.theme)
      for (const label of card)
        expect(flow.box(`Caption: ${label}`).x, look.id).toBeCloseTo(flow.box(`Label: ${label}`).x)
    }
  })

  it("sets each marker's number on its label's baseline when the steps run top to bottom, in every style", () => {
    for (const look of styles) {
      const flow = drawn({}, { w: 624 }, look.theme)
      for (const said of card) {
        const number = flow.firstLine(`Marker: ${said}`)
        const label = flow.firstLine(`Label: ${said}`)
        expect({ size: number.size, font: number.font }, look.id).toEqual({ size: label.size, font: label.font })
        expect(number.middle, look.id).toBeCloseTo(label.middle, 1)
      }
    }
  })

  const refused = (props: object) => () => block("how-it-works", props, { theme, size })

  it.each([
    [
      "a step with no label",
      { steps: steps(3).map((step, at) => (at === 0 ? { ...step, label: " " } : step)) },
      /label/,
    ],
    ["an icon that is not an icon name", { steps: steps(3).map((step) => ({ ...step, icon: "Credit Card" })) }, /icon/],
  ])("refuses %s, naming steps and what to do instead", (_, props, said) => {
    expect(refused(props)).toThrow(said)
    expect(refused(props)).toThrow(expect.objectContaining({ field: "steps" }))
  })
})

it.each([
  [
    "two steps",
    { steps: Array.from({ length: 2 }, (_, at) => ({ label: `Step ${String(at + 1)}`, caption: "What happens" })) },
    { field: "steps", code: "block-count", note: /before-and-after/ },
  ],
  [
    "six steps",
    { steps: Array.from({ length: 6 }, (_, at) => ({ label: `Step ${String(at + 1)}`, caption: "What happens" })) },
    { field: "steps", code: "block-count", note: /6 steps are more than the 5 .* process-flow/ },
  ],
  [
    "icons on some steps",
    {
      steps: Array.from({ length: 3 }, (_, at) => ({
        label: `Step ${String(at + 1)}`,
        caption: "What happens",
        icon: at === 0 ? "check" : "",
      })),
    },
    { field: "steps", code: "block-form", note: /every step an icon, or none/ },
  ],
  [
    "icons from two families",
    {
      steps: Array.from({ length: 3 }, (_, at) => ({
        label: `Step ${String(at + 1)}`,
        caption: "What happens",
        icon: at === 0 ? "phosphor/check" : "check",
      })),
    },
    { field: "steps", code: "block-form", note: /more than one icon family/ },
  ],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("how-it-works", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("how-it-works", {}).notes).toEqual([])
  expect(
    notedDraw("how-it-works", {
      steps: Array.from({ length: 20 }, (_, at) => ({ label: `Step ${String(at + 1)}`, caption: "What happens" })),
    }).refused,
  ).toMatch(/^box: .*px/)
})
