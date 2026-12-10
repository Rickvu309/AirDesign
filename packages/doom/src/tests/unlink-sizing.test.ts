import { expect, it } from "vitest"
import { land, type TreeNode, undo } from "../history/index.js"
import { bakeLayout } from "../layout/index.js"
import { childrenOf, isRefusal, propOf } from "../model/index.js"
import type { Doom, NodeId, Write } from "../model/index.js"
import { ids, person } from "../testing/sample-deck.js"
import { agentDeck, build, lastChild } from "../testing/agent-fixtures.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { kpi } from "../testing/kpi-block.js"
import { starts } from "../testing/start-rules.js"

function placed(h: "fixed" | "hug" = "fixed") {
  const piece = kpi({ value: "42", label: "Revenue" })
  const sized: TreeNode = {
    ...piece,
    props: {
      ...(piece.props as object),
      ...(h === "hug"
        ? {
            layout: {
              mode: "column" as const,
              gap: 0,
              padding: { t: 0, r: 0, b: 0, l: 0 },
              align: "top-left" as const,
            },
          }
        : {}),
      sizing: { w: "fixed" as const, h, minW: 300, minH: 200 },
      bound: { "sizing.minW": "sizing.kpi.minimum.w" },
    },
  }
  const doom = build(agentDeck(), { op: "paste", piece: sized, parent: ids.slide, box: { x: 300, y: 200 } })
  return { doom, root: lastChild(doom, ids.slide).id }
}

const landed = (doom: Doom, writes: readonly Write[], once: string) => {
  const done = land(doom, writes, { author: person, once, measure, starts })
  if (isRefusal(done)) throw new Error(JSON.stringify(done))
  return done
}

it("frees a block's minimum size when an edit unlinks it, and undo brings the minimum and the link back", () => {
  const { doom, root } = placed()
  expect(propOf(doom.nodes.get(root), "sizing")).toMatchObject({ minW: 300, minH: 200 })
  const inner: NodeId = childrenOf(doom, root)[0]!.id
  const box = propOf(doom.nodes.get(inner), "box")!
  const cut = landed(doom, [{ node: inner, prop: "box", value: { ...box, x: box.x + 20 } }], "cut")
  const frame = cut.after.nodes.get(root)
  expect(propOf(frame, "origin")).toBeUndefined()
  expect(propOf(frame, "sizing")).toEqual({ w: "fixed", h: "fixed" })
  expect(propOf(frame, "bound")?.["sizing.minW"]).toBeUndefined()
  const back = undo(
    cut.after,
    { before: doom, step: { ...cut.edit, rev: cut.after.rev } },
    { author: person, once: "back", measure, owned: new Set([cut.after.rev]) },
  )
  if (isRefusal(back)) throw new Error(JSON.stringify(back))
  const again = back.after.nodes.get(root)
  expect(propOf(again, "origin")).toBeDefined()
  expect(propOf(again, "sizing")).toMatchObject({ minW: 300, minH: 200 })
  expect(propOf(again, "bound")?.["sizing.minW"]).toBe("sizing.kpi.minimum.w")
})

it("frees the minimum when the unlinking edit writes the block's sizing itself, as removing auto layout does", () => {
  const { doom, root } = placed("hug")
  const cut = landed(doom, bakeLayout(doom, root, measure), "unframe")
  const frame = cut.after.nodes.get(root)
  expect(propOf(frame, "origin")).toBeUndefined()
  expect(propOf(frame, "sizing")).toEqual({ w: "fixed", h: "fixed" })
  expect(propOf(frame, "bound")?.["sizing.minW"]).toBeUndefined()
})
