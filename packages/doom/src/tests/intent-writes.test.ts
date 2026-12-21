import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/index.js"
import { intentWrites } from "../intents/index.js"
import { agentDeck, minter } from "../testing/agent-fixtures.js"
import { applyEdit, isRefusal, rev, type Doom, type Write } from "../index.js"
import { ids, person } from "../testing/sample-deck.js"
import { childrenOf, propOf } from "../model/index.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const change = (value: Record<string, unknown>) => value as Intent
const by = () => ({ mint: minter(), placement, starts })

function landed(doom: Doom, writes: readonly Write[]): Doom {
  const after = applyEdit(doom, { once: "writes", author: person, writes, rev: rev(doom.rev + 1) })
  if (isRefusal(after)) throw new Error(JSON.stringify(after))
  return after
}

describe("intentWrites", () => {
  it("reads each picture's size and see-through parts, so an opaque logo on the dark sample slide comes in a card", () => {
    const logo = "c".repeat(64)
    const made = intentWrites(
      agentDeck(),
      [change({ op: "insert", kind: "picture", parent: ids.slide, fill: { image: logo } })],
      { ...by(), pictures: new Map([[logo, { width: 300, height: 100, alpha: false }]]) },
    )
    if (isRefusal(made)) throw new Error(made.refused)
    const added = made.writes.filter((write) => write.prop === "type").map((write) => write.value)
    expect(added).toEqual(["frame", "shape"])
  })

  it("puts a carded picture's cell and sizing on its card, which the grid places", () => {
    const logo = "c".repeat(64)
    const made = intentWrites(
      agentDeck(),
      [
        change({
          op: "insert",
          kind: "picture",
          parent: ids.slide,
          fill: { image: logo },
          cell: { row: 1, col: 0 },
          sizing: { w: "fill" },
        }),
      ],
      { ...by(), pictures: new Map([[logo, { width: 300, height: 100, alpha: false }]]) },
    )
    if (isRefusal(made)) throw new Error(made.refused)
    const card = made.writes.find((write) => write.prop === "type" && write.value === "frame")!.node
    const placed = made.writes.filter((write) => write.prop === "cell" || write.prop === "sizing")
    const picture = made.writes.find((write) => write.prop === "type" && write.value === "shape")!.node
    expect(placed.map((write) => [write.node, write.prop, write.value])).toEqual([
      [card, "sizing", { w: "fill", h: "fixed" }],
      [card, "cell", { row: 1, col: 0 }],
      [picture, "sizing", { w: "fill", h: "fill" }],
    ])
    expect(made.writes.find((write) => write.node === card && write.prop === "layout")?.value).toMatchObject({
      mode: "column",
      gap: 0,
    })
  })

  it("compiles each change on the one before and hands back plain writes", () => {
    const doom = agentDeck()
    const made = intentWrites(
      doom,
      [
        change({ op: "insert", kind: "shape", parent: ids.slide, box: { x: 10, y: 20, w: 30, h: 40 } }),
        change({ op: "update", target: "a:1", name: "Card", hidden: true }),
      ],
      by(),
    )
    if ("refused" in made) throw new Error(JSON.stringify(made))
    const after = landed(doom, made.writes)
    expect(childrenOf(after, ids.slide).at(-1)?.id).toBe("a:1")
    expect(propOf(after.nodes.get("a:1" as never), "name")).toBe("Card")
    expect(propOf(made.after.nodes.get("a:1" as never), "hidden")).toBe(true)
  })

  it("names the change Doom refused and where it sits", () => {
    const made = intentWrites(
      agentDeck(),
      [change({ op: "update", target: ids.title, name: "Title" }), change({ op: "ungroup", target: ids.title })],
      by(),
    )
    expect(made).toMatchObject({ refused: "shape", at: 1, change: `ungroup ${ids.title}` })
  })
})
