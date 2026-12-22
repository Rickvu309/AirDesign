import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style, variablesOf } from "../../../index.js"
import { pastLimit } from "../../../testing/past-limit.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const variables = variablesOf(theme, size)
  const tree = block("pros-and-cons", props, { theme, size })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at } } }
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const [root] = doom.resolveSlide(fold, slides[0]!, estimate)
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const layer = (name: string) =>
    all(root!).find((node) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name") === name)
  const textOf = (name: string) => doom.propOf(fold.nodes.get(layer(name)!.id as doom.NodeId), "text")!
  return { layer, textOf }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`pros-and-cons drew ${JSON.stringify(props)}`)
}

describe("pros and cons", () => {
  it("sets the points for on the left and the points against on the right, the two sides one width", () => {
    const { layer, textOf } = drawn({})
    const pros = layer("For")!.box
    const cons = layer("Against")!.box
    expect(pros.x).toBeLessThan(cons.x)
    expect(pros.y).toBe(cons.y)
    expect(pros.w).toBe(cons.w)
    expect(pros.h).toBe(cons.h)
    expect(textOf("For title").chars).toBe("Advantages")
    expect(textOf("Against title").chars).toBe("Disadvantages")
    expect(textOf("For points").chars.split("\n")).toHaveLength(4)
  })

  it("names the subject once above both sides, or leaves it to the slide title", () => {
    expect(drawn({}).textOf("Subject").chars).toBe("Moving every service to one cloud provider")
    expect(drawn({ subject: "" }).layer("Subject")).toBeUndefined()
  })

  it("says None identified on a side with no points rather than leaving it empty", () => {
    const { textOf } = drawn({ cons: "" })
    expect(textOf("Against points").chars).toBe("None identified")
  })

  it("refuses a block with no points, and notes a side with more than six and draws it", () => {
    expect(refusal({ pros: "", cons: " \n" }).field).toBe("pros")
    const points = (count: number) => Array.from({ length: count }, (_, at) => `Point ${String(at + 1)}`).join("\n")
    expect(pastLimit("pros-and-cons", { cons: points(6) })).toEqual({ notes: [], problems: [] })
    for (const count of [7, 10])
      expect(pastLimit("pros-and-cons", { cons: points(count) })).toEqual({
        notes: [expect.stringMatching(/^cons block-count: \d+ points are more than the 6/)],
        problems: [],
      })
    expect(refusal({ cons: points(16) }).field).toBe("box")
  })
})
