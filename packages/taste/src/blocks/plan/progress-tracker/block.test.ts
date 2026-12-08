import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"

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

  it("refuses two steps, eight steps and a current step that is not one of them", () => {
    expect(refusal({ steps: ["Plan", "Build"], current: "Plan" }).message).toMatch(/before and after/)
    const eight = ["A", "B", "C", "D", "E", "F", "G", "H"]
    expect(refusal({ steps: eight, current: "A" }).message).toMatch(/phases/)
    expect(refusal({ steps: ["Plan", "Build", "Test"], current: "Ship" })).toMatchObject({ field: "current" })
  })
})
