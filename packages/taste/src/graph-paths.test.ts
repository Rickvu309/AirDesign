import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, formats, styles } from "./index.js"

const theme = styles[0]!.theme
const deck = { theme, size: formats[0]!.size }

const litNames = (name: string, props: object) => {
  const drawn = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  return [...drawn.doom.nodes.values()]
    .filter((node) => {
      const geometry = doom.propOf(node, "geometry")
      const strokes = doom.propOf(node, "strokes") ?? []
      return (
        geometry?.kind === "line" &&
        strokes.some(
          (paint) =>
            paint.kind === "solid" &&
            typeof paint.color === "object" &&
            "var" in paint.color &&
            paint.color.var === "accent1",
        )
      )
    })
    .map((node) => doom.propOf(node, "name"))
}

const blocks = {
  "entity-relationship": ["Relationship: Customer → Order", "Relationship: Order → Order line"],
  "class-diagram": ["Relation: Attempt → PaymentSession"],
  "use-case": ["Association: Shopper → Start a return", "Include: Start a return → Check eligibility"],
  "sequence-diagram": ["Message: Payment cleared", "Message: Email receipt"],
  "git-graph": ["Parent ^2: e2b7a19 → c41e9b0", "Parent ^2: 9b3d6f2 → e2b7a19"],
  "system-context": [
    "Interaction: Library member",
    "Interaction: Librarian",
    "Interaction: Library catalogue",
    "Interaction: Email service",
  ],
  "bpmn-process": ["Sequence: Order placed → Request payment", "Sequence: Ship order → Shipped"],
} as const

describe("a graph block lights the relationship its path names", () => {
  it.each(Object.entries(blocks))("%s lights its sample path and nothing when path is empty", (name, lit) => {
    expect(litNames(name, {})).toEqual(expect.arrayContaining([...lit]))
    expect(litNames(name, { path: [] })).toEqual([])
  })

  it("refuses a path that names one listed and one unknown item, naming the fix", () => {
    expect(() => block("entity-relationship", { path: ["Customer", "Shopper"] }, deck)).toThrow(
      /path: name a listed entity for .Shopper., or leave path empty/,
    )
  })

  it("falls back to its stated rule when the path names nothing in an agent's own data", () => {
    const entities = [
      { name: "Author", fields: "author_id  PK" },
      { name: "Book", fields: "book_id  PK\nauthor_id  FK" },
    ]
    const links = [
      { from: "Author", to: "Book", verb: "writes", fromCount: "1..1", toCount: "0..*", identity: "non-identifying" },
    ]
    expect(litNames("entity-relationship", { entities, links })).toEqual(["Relationship: Author → Book"])
  })
})
