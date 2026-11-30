import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, style, variablesOf } from "./index.js"

const estimate = doom.measureWith({})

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
  return { rows: root!.children, nameOf, textOf }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`do-and-dont drew ${JSON.stringify(props)}`)
}

const pair = (right: string, wrong: string) => ({ do: right, dont: wrong })

describe("do and don't", () => {
  it("heads the do side left of the don't side and gives each pair one row, its two halves level", () => {
    const { rows, nameOf, textOf } = drawn({})
    const [header, ...pairs] = rows
    expect(header!.children.map(nameOf)).toEqual(["Do", "Don’t"])
    expect(header!.children.map(textOf)).toEqual(["Do", "Don’t"])
    expect(pairs.map(nameOf)).toEqual(["Pair 1", "Pair 2", "Pair 3", "Pair 4"])
    for (const { children } of pairs) {
      const [right, wrong] = children
      expect(right!.box.x).toBeLessThan(wrong!.box.x)
      expect(right!.box.y).toBe(wrong!.box.y)
      expect(right!.box.w).toBe(wrong!.box.w)
    }
  })

  it("keeps a long half and its partner in one row, so the next pair starts level", () => {
    const long = "Write the source under the chart with the publisher, the table and the date it was read"
    const { rows } = drawn({ pairs: [pair(long, "Leave it out"), pair("Round", "Print every digit")] }, 624)
    const [, first, second] = rows
    const [right, wrong] = first!.children
    expect(right!.box.h).toBe(wrong!.box.h)
    expect(second!.box.y).toBeGreaterThanOrEqual(first!.box.y + first!.box.h)
  })

  it("refuses a pair with one half missing and more than five pairs, naming pairs", () => {
    const half = refusal({ pairs: [pair("Round to what the decision needs", " ")] })
    expect(half.field).toBe("pairs")
    expect(half.message).toContain("pair 1 has only one half")
    const six = Array.from({ length: 6 }, (_, at) => pair(`Do ${String(at)}`, `Don’t ${String(at)}`))
    expect(refusal({ pairs: six }).field).toBe("pairs")
  })
})
