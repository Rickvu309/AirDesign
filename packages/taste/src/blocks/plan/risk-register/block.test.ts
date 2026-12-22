import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, style, formats } from "../../../index.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

const estimate = doom.measureWith({})

function drawn(props: object) {
  const { theme } = style("consulting")!
  const tree = block("risk-register", props, { theme, size: formats[0]!.size })
  const grown = doom.doomFromTree({ theme, size: formats[0]!.size, slides: [{ children: [tree] }] })
  const [root] = doom.resolveSlide(grown.doom, grown.slides[0]!, estimate)
  const stored = (node: doom.Resolved) => grown.doom.nodes.get(node.id as doom.NodeId)!
  const nameOf = (node: doom.Resolved) => doom.propOf(stored(node), "name")
  const textOf = (node: doom.Resolved) => doom.propOf(stored(node), "text")?.chars
  const all = (node: doom.Resolved): doom.Resolved[] => [node, ...node.children.flatMap(all)]
  const texts = (node: doom.Resolved) => all(node).flatMap((each) => (textOf(each) === undefined ? [] : [textOf(each)]))
  const header = () => root!.children.find((child) => nameOf(child) === "Header")!
  return { rows: root!.children.filter((child) => nameOf(child) !== "Header"), nameOf, texts, header }
}

const refusal = (props: object) => {
  try {
    drawn(props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`risk-register drew ${JSON.stringify(props)}`)
}

const risk = (name: string, rating: string, owner = "Operations", response = "Order from a second supplier") => ({
  risk: name,
  rating,
  owner,
  response,
})

describe("the risk register", () => {
  it("orders the risks highest rating first and puts the ones not yet rated last", () => {
    const { rows, nameOf } = drawn({
      risks: [
        risk("Late vans", "Low"),
        risk("Late shelving", ""),
        risk("Lost orders", "high"),
        risk("Short crews", "Medium"),
      ],
    })
    expect(rows.map(nameOf)).toEqual([
      "Risk: Lost orders",
      "Risk: Short crews",
      "Risk: Late vans",
      "Risk: Late shelving",
    ])
  })

  it("leaves an empty owner or response empty, and drops the column no risk fills", () => {
    const { rows, texts, nameOf, header } = drawn({
      risks: [risk("Late shelving", "High"), risk("Lost orders", "", "", "")],
    })
    expect(texts(rows[0]!)).toEqual(["Late shelving", "High", "Operations", "Order from a second supplier"])
    expect(texts(rows[1]!)).toEqual(["Lost orders", "Not yet rated"])
    expect(texts(header())).toEqual(["Risk", "Rating", "Owner", "Response"])
    const bare = drawn({ risks: [risk("Late shelving", "High", ""), risk("Lost orders", "Low", "")] })
    expect(bare.texts(bare.header())).toEqual(["Risk", "Rating", "Response"])
    expect(bare.rows.map((row) => row.children.map(bare.nameOf))).toEqual([
      ["Risk", "Rating", "Response"],
      ["Risk", "Rating", "Response"],
    ])
    expect(nameOf(rows[0]!)).toBe("Risk: Late shelving")
  })

  it("refuses a rating other than High, Medium or Low, and notes one risk and nine risks", () => {
    expect(refusal({ risks: [risk("Late shelving", "Severe"), risk("Lost orders", "Low")] }).message).toMatch(
      /High, Medium or Low/,
    )
    const risks = (count: number) => Array.from({ length: count }, (_, at) => risk(`Risk ${String(at + 1)}`, "Low"))
    expect(drawnNotes("risk-register", { risks: risks(8) })).toMatchObject({ notes: [], problems: [] })
    for (const [count, code, said] of [
      [1, "block-form", "statement"],
      [9, "block-count", "9 risks"],
    ] as const)
      expect(drawnNotes("risk-register", { risks: risks(count) }), said).toMatchObject({
        notes: [{ field: "risks", code, note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})
