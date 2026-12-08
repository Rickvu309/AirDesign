import fc from "fast-check"
import { expect, it } from "vitest"
import { foldToJson, readFold } from "../model/fold-json.js"
import type { NodeId } from "../index.js"
import { ids, sampleDeck } from "../testing/sample-deck.js"

type Stored = { nodes: Record<string, { parent?: { id: string; at: string } | null }> }

const layers: readonly NodeId[] = [ids.row, ids.slide, ids.card, ids.side, ids.title, ids.caption]
const all: readonly NodeId[] = [ids.deck, ...layers]

function loops(stored: Stored): boolean {
  const size = Object.keys(stored.nodes).length
  return Object.keys(stored.nodes).some((start) => {
    let at: string | undefined = start
    for (let hops = 0; at !== undefined; hops += 1) {
      if (hops > size) return true
      at = stored.nodes[at]?.parent?.id
    }
    return false
  })
}

it("opens a stored deck only when its layers' parents never loop back", () => {
  fc.assert(
    fc.property(
      fc.array(fc.record({ layer: fc.constantFrom(...layers), parent: fc.constantFrom(...all) }), { maxLength: 4 }),
      (moves) => {
        const stored = JSON.parse(JSON.stringify(foldToJson(sampleDeck()))) as Stored
        for (const { layer, parent } of moves) stored.nodes[layer]!.parent = { id: parent, at: "a0" }
        expect(readFold(stored) === undefined).toBe(loops(stored))
      },
    ),
  )
})

it("refuses a stored deck whose card and title hold each other", () => {
  const stored = JSON.parse(JSON.stringify(foldToJson(sampleDeck()))) as Stored
  stored.nodes[ids.card]!.parent = { id: ids.title, at: "a0" }
  expect(readFold(stored)).toBeUndefined()
})
