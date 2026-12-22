import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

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

  it("prints no stand-in for a task with no accountable role yet", () => {
    const { texts, row } = drawn(matrix(["Choose the stores", "R", "C", ""], ["Hire the crews", "A", "", "R"]))
    expect(texts(row("Choose the stores"))).toEqual(["Choose the stores", "R", "C"])
  })

  it("refuses a letter outside the key and a matrix with no role", () => {
    expect(refusal(matrix(["Choose the stores", "X", "A", "R"], ["Hire the crews", "A", "", "R"]))).toMatchObject({
      field: "rows",
    })
    expect(refusal({ rows: [["Task"], ["Choose the stores"]] }).message).toMatch(/at least one role/)
  })

  it("notes two accountable roles, a task nobody does, one role, seven roles and one task, and draws them", () => {
    const hire = ["Hire the crews", "A", "", "R"]
    const noted = (props: object, code: string, said: string) =>
      expect(drawnNotes("owners-table", props)).toMatchObject({
        notes: [{ field: "rows", code, note: expect.stringContaining(said) }],
        problems: [],
      })
    expect(drawnNotes("owners-table", {})).toMatchObject({ notes: [], problems: [] })
    noted(matrix(["Choose the stores", "A", "A", "R"], hire), "block-form", "2 accountable roles")
    noted(matrix(["Choose the stores", "A", "C", ""], hire), "block-form", "no R")
    noted(matrix(["Choose the stores", "R/A", "", ""]), "block-form", "sentence")
    noted(
      {
        rows: [
          ["Task", "Stores"],
          ["Choose sites", "R/A"],
          ["Hire crews", "R/A"],
        ],
      },
      "block-form",
      "plan table",
    )
    const seven = ["Task", "A", "B", "C", "D", "E", "F", "G"]
    noted({ rows: [seven, ["One", "R/A"], ["Two", "R/A"]] }, "block-count", "7 roles")
  })

  it("refuses more tasks than a slide's body holds for their height, with the split", () => {
    const eleven = Array.from({ length: 11 }, (_, at) => [`Run step ${String(at + 1)}`, "R/A", "", ""])
    expect(refusal(matrix(...eleven))).toMatchObject({
      field: "box",
      message: expect.stringContaining("Split the matrix"),
    })
  })
})
