import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "../../../index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("goals-and-measures", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  return {
    rows: root!.children.slice(1).map((child) => ({ name: nameOf(child), texts: texts(child) })),
    headline: texts(root!.children[0]!),
    all,
    nameOf,
    root: root!,
  }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`goals-and-measures drew ${JSON.stringify(props)}`)
}

const measure = (goal: string, name: string, more: object = {}) => ({
  goal,
  measure: name,
  baseline: "40%",
  target: "80%",
  progress: "50",
  status: "On track",
  ...more,
})

describe("goals and measures", () => {
  it("puts a supplied headline above the column headings", () => {
    const { headline, rows } = drawn({ title: "Cost reduction trails delivery and crew measures" })
    expect(headline).toEqual(["Cost reduction trails delivery and crew measures"])
    expect(rows[0]!.name).toBe("Header")
  })

  it("summarizes the statuses when the table has no supplied headline", () => {
    expect(drawn({}).headline).toEqual(["3 of 5 measures need attention"])
  })

  it("names each goal once beside its measures, with the target's date in its heading", () => {
    const { rows } = drawn({
      by: "Q4 2026",
      measures: [
        measure("Faster delivery", "Orders in two days, %"),
        measure("Faster delivery", "Days to deliver"),
        measure("Lower cost", "Cost per order, $"),
      ],
    })
    expect(rows.map(({ name }) => name)).toEqual(["Header", "Goal: Faster delivery", "Goal: Lower cost"])
    expect(rows[0]!.texts).toEqual(["Goal", "Measure", "Baseline", "Target Q4 2026", "Progress to target", "Status"])
    expect(rows[1]!.texts).toEqual([
      "Faster delivery",
      "Orders in two days, %",
      "40%",
      "80%",
      "50%",
      "On track",
      "Days to deliver",
      "40%",
      "80%",
      "50%",
      "On track",
    ])
  })

  it("drops progress and status while goals are being set, and leaves what is still missing empty", () => {
    const setting = drawn({
      measures: [
        measure("Faster delivery", "Days to deliver", { baseline: "", progress: "", status: "" }),
        measure("Lower cost", "Cost per order, $", { progress: "", status: "" }),
      ],
    })
    expect(setting.rows[0]!.texts).toEqual(["Goal", "Measure", "Baseline", "Target 2027"])
    expect(setting.rows[1]!.texts).toEqual(["Faster delivery", "Days to deliver", "80%"])
    const unbased = drawn({
      measures: [
        measure("Faster delivery", "Days to deliver", { baseline: "", progress: "", status: "" }),
        measure("Lower cost", "Cost per order, $", { baseline: "", progress: "", status: "" }),
      ],
    })
    expect(unbased.rows[0]!.texts).toEqual(["Goal", "Measure", "Target 2027"])
    const reporting = drawn({
      measures: [
        measure("Faster delivery", "Days to deliver", { progress: "", status: "" }),
        measure("Lower cost", "Cost per order, $"),
      ],
    })
    expect(reporting.rows[1]!.texts).toEqual(["Faster delivery", "Days to deliver", "40%", "80%"])
  })

  it("marks each status with its own shape and its word, so colour is never the only sign", () => {
    const { all, nameOf, root } = drawn({
      measures: [
        measure("Faster delivery", "Days", { status: "Behind" }),
        measure("Lower cost", "Cost", { status: "at risk" }),
      ],
    })
    const marks = all(root).filter((node) => nameOf(node) === "Mark")
    expect(marks.map((mark) => mark.children.map(nameOf))).toEqual([["Across"], ["Stem", "Dot"]])
  })

  it("refuses a measure without a target, a status or progress it cannot read, and goals out of range", () => {
    const two = [measure("Faster delivery", "Days"), measure("Lower cost", "Cost")]
    expect(refusal({ measures: [measure("Faster delivery", "Days", { target: "" }), two[1]] }).message).toMatch(
      /a target/,
    )
    expect(refusal({ measures: [measure("Faster delivery", "Days", { status: "Green" }), two[1]] }).message).toMatch(
      /On track, At risk or Behind/,
    )
    expect(refusal({ measures: [measure("Faster delivery", "Days", { progress: "140" }), two[1]] }).message).toMatch(
      /0 to 100/,
    )
    expect(refusal({ measures: [two[0]] }).message).toMatch(/two to five goals/)
    const six = Array.from({ length: 6 }, (_, at) => measure(`Goal ${String(at + 1)}`, "Days"))
    expect(refusal({ measures: six }).message).toMatch(/two to five goals/)
    const four = Array.from({ length: 4 }, (_, at) => measure("Faster delivery", `Measure ${String(at + 1)}`))
    expect(refusal({ measures: [...four, two[1]] }).message).toMatch(/at most three measures/)
    expect(refusal({ measures: [two[0], two[1], measure("Faster delivery", "Late")] }).message).toMatch(/together/)
  })
})
