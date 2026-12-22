import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, blocks, formats, style, variablesOf } from "../../../index.js"
import { sampleOf } from "../../../testing/samples.js"
import { pastLimit } from "../../../testing/past-limit.js"

const estimate = doom.measureWith({})
const least = blocks().find(({ name }) => name === "do-and-dont")!.minimum.w

function drawn(props: object, w?: number) {
  const { theme } = style("consulting")!
  const { size } = formats[0]!
  const variables = variablesOf(theme, size)
  const tree = block("do-and-dont", props, { theme, size, room: w === undefined ? {} : { w } })
  const box = (tree.props as { box: doom.Box }).box
  const at = { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) }
  const placed = { ...tree, props: { ...(tree.props as object), box: { ...box, ...at, w: w ?? box.w } } }
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [placed] }] })
  const [root] = doom.resolveSlide(fold, slides[0]!, estimate)
  const nameOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "name")
  const textOf = (node: doom.Resolved) => doom.propOf(fold.nodes.get(node.id as doom.NodeId), "text")?.chars
  const [first, contents] = root!.children
  const titled = nameOf(first!) === "Title"
  return { rows: titled ? contents!.children : root!.children, title: titled ? textOf(first!) : "", nameOf, textOf }
}

const refusal = (props: object, w?: number) => {
  try {
    drawn(props, w)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`do-and-dont drew ${JSON.stringify(props)}`)
}

const pair = (right: string, wrong: string) => ({ do: right, dont: wrong })

describe("do and don't", () => {
  it("heads the do side left of the don't side and gives each pair one row, its two halves level", () => {
    const { rows, title, nameOf, textOf } = drawn(sampleOf("do-and-dont"))
    expect(title).toBe("Make the finding clear and the numbers easy to check")
    const [header, ...pairs] = rows
    expect(header!.children.map(nameOf)).toEqual(["Do", "Don’t"])
    expect(header!.children.map(textOf)).toEqual(["Do", "Don’t"])
    expect(pairs.map(nameOf)).toEqual([
      "Pair: Lead with the finding: “New onboarding cut churn by 4 points",
      "Pair: Round to what the decision needs: $4.2M",
      "Pair: Start bars at zero so their lengths compare",
      "Pair: Name the source and its date under each chart",
    ])
    for (const { children } of pairs) {
      const [right, wrong] = children
      expect(right!.box.x).toBeLessThan(wrong!.box.x)
      expect(right!.box.y).toBe(wrong!.box.y)
      expect(right!.box.w).toBe(wrong!.box.w)
    }
  })

  it("can sit beneath a slide title without drawing a second title", () => {
    const { rows, title } = drawn({ title: "" })
    expect(title).toBe("")
    expect(rows).toHaveLength(5)
  })

  it("keeps a long half and its partner in one row, so the next pair starts level", () => {
    const long = "Write the source under the chart with the publisher, the table and the date it was read"
    const { rows } = drawn({ pairs: [pair(long, "Leave it out"), pair("Round", "Print every digit")] }, least)
    const [, first, second] = rows
    const [right, wrong] = first!.children
    expect(right!.box.h).toBe(wrong!.box.h)
    expect(second!.box.y).toBeGreaterThanOrEqual(first!.box.y + first!.box.h)
  })

  it("refuses a pair with one half missing, and notes a sixth pair and draws it", () => {
    const half = refusal({ pairs: [pair("Round to what the decision needs", " ")] })
    expect(half.field).toBe("pairs")
    expect(half.message).toContain("pair 1 has only one half")
    const six = Array.from({ length: 6 }, (_, at) => pair(`Do ${String(at)}`, `Don’t ${String(at)}`))
    expect(pastLimit("do-and-dont", { pairs: six.slice(1) })).toEqual({ notes: [], problems: [] })
    expect(pastLimit("do-and-dont", { pairs: six })).toEqual({
      notes: [expect.stringMatching(/^pairs block-count: 6 pairs are more than the 5/)],
      problems: [],
    })
  })

  it("refuses pairs that run past the slide's body in the box it is placed in, though they fit the full width", () => {
    const long = "Name the source, the table and the date it was read under every chart, so the board can check it"
    const five = Array.from({ length: 5 }, (_, at) => pair(`${long} ${String(at)}`, `${long} ${String(at)}`))
    expect(drawn({ pairs: five }).rows).toHaveLength(6)
    const crowded = refusal({ pairs: five }, least)
    expect(crowded.field).toBe("box")
    expect(crowded.message).toContain("a slide's body holds")
  })
})
