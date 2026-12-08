import { describe, expect, it } from "vitest"
import type { Intent } from "../intents/index.js"
import { agentDeck, build, compiled, lastChild, minter } from "../testing/agent-fixtures.js"
import { ids } from "../testing/sample-deck.js"
import { type Doom, type Node, holdsText, kindOf, kinds, propOf, readGeometry } from "../model/index.js"
import { invert } from "../history/index.js"
import { compileIntent } from "../intents/index.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"
import { step } from "../testing/invert-edit.js"

const slide = ids.slide

describe("the kind table", () => {
  it("inserts, updates and reads every kind in the table through its own record", () => {
    const tableKinds = Object.keys(kinds)
    expect(tableKinds.length).toBeGreaterThan(0)
    for (const kind of tableKinds) {
      const insert = { op: "insert", kind, parent: slide, icon: "aws/lambda", box: { x: 0, y: 0, w: 96, h: 96 } }
      const made = lastChild(build(agentDeck(), insert as Intent), slide)
      expect(propOf(made, "geometry")).toEqual({ kind, name: "aws/lambda" })
      expect(readGeometry({ kind, name: "aws/lambda" })).toEqual({ kind, name: "aws/lambda" })
      expect(kindOf(made)).toBe(kind)
      const placed = build(agentDeck(), insert as Intent)
      expect(holdsText(placed, made.id)).toBe(false)
      const update = { op: "update", target: made.id, icon: "star" } as Intent
      const changed = step(placed, compiled(placed, update))
      const node = changed.after.nodes.get(made.id)!
      expect(propOf(node, "geometry")).toEqual({ kind, name: "lucide/star" })
      expect(propOf(node, "strokes")).toEqual([{ kind: "solid", color: { var: "accent1" } }])
      const undone = step(changed.after, invert(changed.before, changed.after, changed.edit))
      expect(propOf(undone.after.nodes.get(made.id)!, "geometry")).toEqual({ kind, name: "aws/lambda" })
    }
  })

  it("writes nothing for an insert whose kind no path and no record owns, as before the table", () => {
    for (const kind of ["__proto__", "constructor", "toString", "hasOwnProperty", "", "model3d"]) {
      const intent = { op: "insert", kind, parent: slide } as unknown as Intent
      expect(compileIntent(agentDeck(), intent, minter(), placement, starts)).toEqual([])
    }
  })

  it("refuses an unnamed icon before it reads the deck's defaults", () => {
    const deck = agentDeck()
    const { theme: _theme, ...bare } = deck.nodes.get(ids.deck) as Node & { readonly theme?: unknown }
    const themeless: Doom = { ...deck, nodes: new Map(deck.nodes).set(ids.deck, bare as Node) }
    const unnamed = { op: "insert", kind: "icon", parent: slide } as Intent
    expect(compileIntent(themeless, unnamed, minter(), placement, starts)).toMatchObject({
      refused: "shape",
      field: "icon",
      fault: "missing",
    })
  })
})
