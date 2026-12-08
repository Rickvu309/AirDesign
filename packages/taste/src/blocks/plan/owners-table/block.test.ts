import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "../../../index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("owners-table", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  const row = (name: string) => root!.children.find((child) => nameOf(child) === name)!
  return { root: root!, nameOf, texts, row }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`owners-table drew ${JSON.stringify(props)}`)
}

const matrix = (...tasks: readonly (readonly string[])[]) => ({
  rows: [["Task", "Operations", "Finance", "People"], ...tasks],
})

describe("the owners table", () => {
  it("spells out in a key above the table only the letters the cells use, in R, A, C, I order", () => {
    const { texts, row } = drawn(matrix(["Choose the stores", "R/A", "I", ""], ["Hire the crews", "A", "", "R"]))
    expect(texts(row("Key"))).toEqual(["R Responsible", "A Accountable", "I Informed"])
  })

  it("writes each cell's letters in R, A, C, I order and leaves a role that takes no part blank", () => {
    const { texts, row } = drawn(matrix(["Choose the stores", "a/r", "i", ""], ["Hire the crews", "A", "", "R"]))
    expect(texts(row("Choose the stores"))).toEqual(["Choose the stores", "R/A", "I"])
  })

  it("says a task's accountable role is still to be agreed instead of leaving the row without an A", () => {
    const { texts, row } = drawn(matrix(["Choose the stores", "R", "C", ""], ["Hire the crews", "A", "", "R"]))
    expect(texts(row("Choose the stores"))).toEqual(["Choose the stores", "Accountable to be agreed", "R", "C"])
  })

  it("refuses two accountable roles on one task, a task nobody does, and a letter outside the key", () => {
    expect(refusal(matrix(["Choose the stores", "A", "A", "R"], ["Hire the crews", "A", "", "R"])).message).toMatch(
      /"Choose the stores" has 2 accountable roles/,
    )
    expect(refusal(matrix(["Choose the stores", "A", "C", ""], ["Hire the crews", "A", "", "R"])).message).toMatch(
      /mark the role that does "Choose the stores" with R/,
    )
    expect(refusal(matrix(["Choose the stores", "X", "A", "R"], ["Hire the crews", "A", "", "R"]))).toMatchObject({
      field: "rows",
    })
  })

  it("refuses one role, seven roles, one task and eleven tasks, pointing to the plan table or a split", () => {
    expect(
      refusal({
        rows: [
          ["Task", "Operations"],
          ["Choose the stores", "R/A"],
          ["Hire the crews", "R/A"],
        ],
      }).message,
    ).toMatch(/plan table/)
    const seven = ["Task", "A", "B", "C", "D", "E", "F", "G"]
    expect(refusal({ rows: [seven, ["One", "R/A"], ["Two", "R/A"]] }).message).toMatch(/at most six roles/)
    expect(refusal(matrix(["Choose the stores", "R/A", "", ""])).message).toMatch(/at least two tasks/)
    const eleven = Array.from({ length: 11 }, (_, at) => [`Run step ${String(at + 1)}`, "R/A", "", ""])
    expect(refusal(matrix(...eleven)).message).toMatch(/at most ten tasks/)
  })
})
