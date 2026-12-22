import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("progress-tracker", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  return all(root!).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`progress-tracker drew ${JSON.stringify(props)}`)
}

describe("the progress tracker", () => {
  it("states the position in words and marks each step done, in progress or not started from the current one", () => {
    const texts = drawn({ steps: ["Plan", "Build", "Test"], current: "Build" })
    expect(texts[0]).toBe("Step 2 of 3")
    expect(texts.filter((each) => ["Done", "In progress", "Not started"].includes(each!))).toEqual([
      "Done",
      "In progress",
      "Not started",
    ])
  })

  it("notes two steps and eight or nine, draws them, and refuses a tenth or a current step that is not one of them", () => {
    const steps = (count: number) => ({
      steps: Array.from({ length: count }, (_, at) => `Stage ${String(at + 1)}`),
      current: "Stage 1",
    })
    expect(drawnNotes("progress-tracker", steps(3))).toMatchObject({ notes: [], problems: [] })
    for (const [count, code, said] of [
      [2, "block-form", "before and after"],
      [8, "block-count", "phases"],
      [9, "block-count", "9 steps"],
    ] as const)
      expect(drawnNotes("progress-tracker", steps(count)), said).toMatchObject({
        notes: [{ field: "steps", code, note: expect.stringContaining(said) }],
        problems: [],
      })
    expect(refusal(steps(10))).toMatchObject({ field: "steps" })
    expect(refusal({ steps: ["Plan", "Build", "Test"], current: "Ship" })).toMatchObject({ field: "current" })
  })
})
