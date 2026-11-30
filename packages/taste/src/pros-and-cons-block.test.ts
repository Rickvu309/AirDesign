import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, style, variablesOf } from "./index.js"

const estimate = doom.measureWith({})
const forms = blocks().find(({ name }) => name === "pros-and-cons")!.forms

function drawn(props: object, w?: number) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const variables = variablesOf(theme, size)
  const tree = block("pros-and-cons", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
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

  it("stacks the for side above the against side in a box narrower than two sides need", () => {
    expect(forms.map(({ form }) => form)).toEqual(["side by side", "stacked"])
    const { layer } = drawn({}, forms[1]!.minimum.w)
    const pros = layer("For")!.box
    const cons = layer("Against")!.box
    expect(pros.x).toBe(cons.x)
    expect(pros.y + pros.h).toBeLessThan(cons.y)
  })

  it("names the subject once above both sides, or leaves it to the slide title", () => {
    expect(drawn({}).textOf("Subject").chars).toBe("Moving every service to one cloud provider")
    expect(drawn({ subject: "" }).layer("Subject")).toBeUndefined()
  })

  it("says None identified on a side with no points rather than leaving it empty", () => {
    const { textOf } = drawn({ cons: "" })
    expect(textOf("Against points").chars).toBe("None identified")
  })

  it("refuses a block with no points and a side with more than six, naming the property", () => {
    expect(refusal({ pros: "", cons: " \n" }).field).toBe("pros")
    const seven = Array.from({ length: 7 }, (_, at) => `Point ${String(at + 1)}`).join("\n")
    const crowded = refusal({ cons: seven })
    expect(crowded.field).toBe("cons")
    expect(crowded.message).toContain("backup slide")
  })
})
