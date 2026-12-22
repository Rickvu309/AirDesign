import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const { theme } = styles.find(({ id }) => id === "consulting")!
const { size } = formats[0]!

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

function drawn(props: object) {
  const grown = doom.doomFromTree({ theme, size, slides: [{ children: [block("flowchart", props, { theme, size })] }] })
  const boxes = new Map<string, Box>()
  const nodes = new Map<string, doom.Node>()
  const walk = (resolved: readonly doom.Resolved[], at: { readonly x: number; readonly y: number }) => {
    for (const node of resolved) {
      const box = { x: at.x + node.box.x, y: at.y + node.box.y, w: node.box.w, h: node.box.h }
      const stored = grown.doom.nodes.get(node.id as doom.NodeId)!
      boxes.set(doom.propOf(stored, "name") ?? "", box)
      nodes.set(doom.propOf(stored, "name") ?? "", stored)
      walk(node.children, box)
    }
  }
  walk(doom.resolveSlide(grown.doom, grown.slides[0]!, estimate), { x: 0, y: 0 })
  const middle = (name: string) => boxes.get(name)!.y + boxes.get(name)!.h / 2
  return {
    middle,
    box: (name: string) => boxes.get(name)!,
    shape: (name: string) => doom.propOf(nodes.get(name), "geometry"),
    sites: (name: string) => {
      const geometry = doom.propOf(nodes.get(name), "geometry")
      return geometry?.kind === "line" && "site" in geometry.start && "site" in geometry.end
        ? `${geometry.start.site}${geometry.end.site}`
        : ""
    },
    label: (name: string) => doom.propOf(nodes.get(name), "text")?.chars ?? "",
    problems: () => doom.layoutProblems(grown.doom, [grown.slides[0]!], estimate, problemRules),
  }
}

const line = (...kinds: readonly (readonly [string, string, string?])[]) =>
  kinds.map(([name, kind, says = ""]) => ({ name, kind, says }))

const claims = {
  steps: line(
    ["Claim filed", "start"],
    ["Check the receipts", "step"],
    ["Receipts in order?", "decision", "Yes"],
    ["Within the limit?", "decision", "Yes"],
    ["Pay the claim", "step"],
    ["Claim paid", "end"],
  ),
  branches: [
    { from: "Receipts in order?", says: "No", name: "Ask for fixes", to: "Check the receipts" },
    { from: "Within the limit?", says: "No", name: "Manager signs off", to: "Pay the claim" },
  ],
}

describe("flowchart", () => {
  it("keeps the main line on one baseline with a loop below and a detour above", () => {
    const flow = drawn(claims)
    const baseline = flow.middle("Claim filed")
    for (const { name } of claims.steps) expect(flow.middle(name), name).toBeCloseTo(baseline)
    expect(flow.box("Ask for fixes").y).toBeGreaterThan(flow.box("Receipts in order?").y)
    expect(flow.box("Manager signs off").y).toBeLessThan(flow.box("Within the limit?").y)
    expect(flow.box("Ask for fixes").x).toBeCloseTo(flow.box("Receipts in order?").x)
    expect(flow.problems()).toEqual([])
  })

  it("draws BPMN shapes: an ellipse at each end, a diamond for a decision, a box for a step", () => {
    const flow = drawn(claims)
    expect(flow.shape("Claim filed")?.kind).toBe("ellipse")
    expect(flow.shape("Claim paid")?.kind).toBe("ellipse")
    expect(flow.shape("Receipts in order?")).toEqual({ kind: "preset", name: "flowChartDecision" })
    expect(flow.shape("Check the receipts")?.kind).toBe("rect")
  })

  it("labels both exits of every decision with its answer", () => {
    const flow = drawn(claims)
    expect(flow.label("Receipts in order? to Within the limit?")).toBe("Yes")
    expect(flow.label("Receipts in order? to Ask for fixes")).toBe("No")
    expect(flow.label("Within the limit? to Manager signs off")).toBe("No")
    expect(flow.label("Check the receipts to Receipts in order?")).toBe("")
  })

  it("returns a loop from the branch's left into the earlier step's foot, and rejoins a detour from above", () => {
    const flow = drawn(claims)
    expect(flow.sites("Receipts in order? to Ask for fixes")).toBe("bt")
    expect(flow.sites("Ask for fixes to Check the receipts")).toBe("lb")
    expect(flow.sites("Within the limit? to Manager signs off")).toBe("tb")
    expect(flow.sites("Manager signs off to Pay the claim")).toBe("rt")
  })

  it("ends a branch that goes nowhere in its own end", () => {
    const flow = drawn({
      steps: line(["Order placed", "start"], ["In stock?", "decision", "Yes"], ["Ship it", "step"], ["Shipped", "end"]),
      branches: [{ from: "In stock?", says: "No", name: "Order cancelled", to: "" }],
    })
    expect(flow.shape("Order cancelled")?.kind).toBe("ellipse")
    expect(flow.box("Order cancelled").y).toBeLessThan(flow.box("In stock?").y)
  })

  it("grows a long question's diamond until its words fit inside it, and refuses one that grows past the body", () => {
    const asking = (question: string) => ({
      steps: claims.steps.map((step) => (step.name === "Within the limit?" ? { ...step, name: question } : step)),
      branches: claims.branches.map((branch) =>
        branch.from === "Within the limit?" ? { ...branch, from: question } : branch,
      ),
    })
    const long = "Is the claim within the limit agreed for this trip?"
    const flow = drawn(asking(long))
    expect(flow.box(long).h).toBeGreaterThan(drawn(claims).box("Within the limit?").h)
    expect(flow.problems()).toEqual([])
    expect(() => drawn(asking("Is the total of this claim within the limit agreed for this trip?"))).toThrow(
      /a slide's body holds 680 px/,
    )
  })

  const refused = (props: object) => () => block("flowchart", props, { theme, size })

  it.each([
    ["a line that does not begin with its start", { ...claims, steps: claims.steps.slice(1) }, /begin the main line/],
    ["a line that does not finish with an end", { ...claims, steps: claims.steps.slice(0, -1) }, /end the main line/],
    ["a decision without its branch", { ...claims, branches: claims.branches.slice(1) }, /exactly one branch/],
    [
      "a decision that does not say its main answer",
      { ...claims, steps: claims.steps.map((step) => (step.kind === "decision" ? { ...step, says: "" } : step)) },
      /say the answer/,
    ],
    [
      "an exit with the same answer twice",
      { ...claims, branches: claims.branches.map((branch) => ({ ...branch, says: "Yes" })) },
      /different answer/,
    ],
    [
      "a branch that returns to the start",
      { ...claims, branches: [{ ...claims.branches[0]!, to: "Claim filed" }, claims.branches[1]!] },
      /cannot return/,
    ],
    [
      "a branch from a step",
      { ...claims, branches: [...claims.branches, { from: "Pay the claim", says: "No", name: "X", to: "" }] },
      /no decision/,
    ],
  ])("refuses %s", (_, props, message) => {
    expect(refused(props)).toThrow(message)
  })
})

const chart = (length: number, decisions: number) => {
  const kindOf = (at: number) =>
    at === 0 ? "start" : at === length - 1 ? "end" : at <= decisions ? "decision" : "step"
  return {
    steps: Array.from({ length }, (_, at) => ({
      name: `Do ${String(at)}`,
      kind: kindOf(at),
      says: kindOf(at) === "decision" ? "Yes" : "",
    })),
    branches: Array.from({ length: decisions }, (_, at) => ({
      from: `Do ${String(at + 1)}`,
      says: "No",
      name: `Stop ${String(at + 1)}`,
      to: "",
    })),
  }
}

it.each([
  ["a flow without a decision", chart(4, 0), { field: "steps", code: "block-form", note: /process flow block/ }],
  [
    "a seventh step",
    chart(7, 1),
    { field: "steps", code: "block-count", note: /7 steps on the main line are more than the 6/ },
  ],
  ["a fifth decision", chart(7, 5), { field: "steps", code: "block-count", note: /5 decisions are more than the 4/ }],
])("notes %s and still draws it", (_, props, note) => {
  const drawn = notedDraw("flowchart", props)
  expect(drawn).toMatchObject({ refused: undefined, problems: [] })
  expect(drawn.notes).toContainEqual({ ...note, note: expect.stringMatching(note.note) })
})

it("keeps its sample free of notes and refuses by measure what does not fit", () => {
  expect(notedDraw("flowchart", {}).notes).toEqual([])
  expect(notedDraw("flowchart", chart(13, 1)).refused).toMatch(/12 is the most/)
  expect(notedDraw("flowchart", chart(12, 9)).refused).toMatch(/^box: /)
})
