import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("30-60-90", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => doom.propOf(stored(each), "text") ?? [])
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

const markersOf = (lines: ReturnType<typeof drawn>[number]) =>
  lines.flatMap(({ paras }) =>
    paras.flatMap<number | "bullet">(({ list, startAt }) =>
      list === "number" ? [startAt ?? 1] : list === "bullet" ? [list] : [],
    ),
  )

describe("the 30-60-90 plan", () => {
  it("prints the three windows' days with each focus, its actions and the result that closes it", () => {
    const windows = drawn({ windows: [window("Learn"), window("Decide", ""), window("Deliver")] })
    expect(windows.map((lines) => lines.map(({ chars }) => chars.replaceAll("\u00a0", " ")))).toEqual([
      ["Days 1–30: Learn", "Meet the team", "Review the costs", "Result", "Plan approved"],
      ["Days 31–60: Decide", "Meet the team", "Review the costs", "Result", "Result to be agreed"],
      ["Days 61–90: Deliver", "Meet the team", "Review the costs", "Result", "Plan approved"],
    ])
  })

  it("numbers each ordered window from one and keeps independent actions bulleted", () => {
    const windows = drawn({
      marker: "number",
      windows: [
        window("Prepare"),
        { ...window("Decide"), marker: "bullet" },
        { ...window("Deliver"), marker: "number", actions: "Train the crews\nLaunch the pilot\nReport results" },
      ],
    })
    expect(windows.map(markersOf)).toEqual([
      [1, 2],
      ["bullet", "bullet"],
      [1, 2, 3],
    ])
  })

  it("titles the sample with the new lead's day-90 outcome and numbers its delivery steps", () => {
    const [heading, ...windows] = drawn(sampleOf("30-60-90"))
    expect(heading?.map(({ chars }) => chars.replaceAll("\u00a0", " "))).toEqual([
      "The new operations lead brings two-day delivery to three stores by day 90",
    ])
    const bullets = ["bullet", "bullet", "bullet", "bullet"]
    expect(windows.map(markersOf)).toEqual([bullets, bullets, [1, 2, 3, 4]])
  })

  it("refuses other than three windows, a repeated focus, one action and six actions", () => {
    expect(refusal({ windows: [window("Learn"), window("Decide")] }).message).toMatch(/exactly three windows/)
    expect(refusal({ windows: [window("Learn"), window("learn"), window("Deliver")] }).message).toMatch(/its own focus/)
    const one = { ...window("Learn"), actions: "Meet the team" }
    expect(refusal({ windows: [one, window("Decide"), window("Deliver")] }).message).toMatch(/two to five actions/)
    const six = { ...window("Learn"), actions: "a\nb\nc\nd\ne\nf" }
    expect(refusal({ windows: [six, window("Decide"), window("Deliver")] }).message).toMatch(/plan table/)
    const unmarked = { ...window("Learn"), marker: "none" }
    expect(refusal({ windows: [unmarked, window("Decide"), window("Deliver")] }).message).toMatch(
      /marker for Days 1–30/,
    )
  })
})
