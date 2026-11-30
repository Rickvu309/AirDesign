import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "./index.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("30-60-90", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars.replaceAll("\u00a0", " ")
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  return root!.children.map(texts)
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`30-60-90 drew ${JSON.stringify(props)}`)
}

const window = (focus: string, result = "Plan approved") => ({
  focus,
  actions: "Meet the team\nReview the costs",
  result,
})

describe("the 30-60-90 plan", () => {
  it("prints the three windows' days with each focus, its actions and the result that closes it", () => {
    expect(drawn({ windows: [window("Learn"), window("Decide", ""), window("Deliver")] })).toEqual([
      ["Days 1–30: Learn", "Meet the team", "Review the costs", "Result", "Plan approved"],
      ["Days 31–60: Decide", "Meet the team", "Review the costs", "Result", "Result to be agreed"],
      ["Days 61–90: Deliver", "Meet the team", "Review the costs", "Result", "Plan approved"],
    ])
  })

  it("refuses other than three windows, a repeated focus, one action and six actions", () => {
    expect(refusal({ windows: [window("Learn"), window("Decide")] }).message).toMatch(/exactly three windows/)
    expect(refusal({ windows: [window("Learn"), window("learn"), window("Deliver")] }).message).toMatch(/its own focus/)
    const one = { ...window("Learn"), actions: "Meet the team" }
    expect(refusal({ windows: [one, window("Decide"), window("Deliver")] }).message).toMatch(/two to five actions/)
    const six = { ...window("Learn"), actions: "a\nb\nc\nd\ne\nf" }
    expect(refusal({ windows: [six, window("Decide"), window("Deliver")] }).message).toMatch(/plan table/)
  })
})
