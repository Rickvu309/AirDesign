import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/intent-read.js"
import { agentDeck, build, lastChild, minter } from "../testing/agent-fixtures.js"
import { childrenOf, propOf } from "../model/doom-walk.js"
import { ids } from "../testing/sample-deck.js"
import { measureWith, solveLayout } from "../index.js"

const slide = ids.slide
const add = (more: Record<string, unknown>): Intent => ({ op: "insert", parent: slide, ...more }) as Intent
const box = { x: 80, y: 200, w: 1760, h: 420 }

it("rounds a labelled shape's corners", () => {
  const doom = build(agentDeck(), add({ kind: "shape", text: "Decision", box }))
  expect(propOf(lastChild(doom, slide), "radius")).toBeGreaterThan(0)
})

describe("layout none keeps the frame as it looked", () => {
  it("fixes each layer where the row put it, so the row does not collapse", () => {
    const mint = minter("a")
    const initial = build(agentDeck(), add({ kind: "frame", layout: "row", box }), mint)
    const row = lastChild(initial, slide)
    const first = build(initial, add({ kind: "text", parent: row.id, text: "Plan" }), mint)
    const doom = build(first, add({ kind: "text", parent: row.id, text: "Build" }), mint)
    const laid = solveLayout(doom, slide, measureWith({}))
    const off = build(doom, { op: "update", target: row.id, layout: "none" } as Intent)
    expect(propOf(off.nodes.get(row.id)!, "layout")).toEqual({ mode: "none" })
    const kept = solveLayout(off, slide, measureWith({}))
    for (const layer of childrenOf(doom, row.id)) {
      expect(kept.get(layer.id)).toEqual(laid.get(layer.id))
      expect(propOf(off.nodes.get(layer.id)!, "sizing")).toEqual({ w: "fixed", h: "hug" })
    }
  })
})
