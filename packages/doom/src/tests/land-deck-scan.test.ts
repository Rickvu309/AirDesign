import { afterEach, describe, expect, it, vi } from "vitest"
import type { Doom, Node, Write } from "../model/index.js"
import { type NodeId, nodeId } from "../model/index.js"
import { land } from "../history/index.js"
import { box, ids, land as landWrites, place, sampleDeck } from "../testing/sample-deck.js"
import { measure } from "../testing/doom-fixtures-art.js"
import { starts } from "../testing/start-rules.js"

function deckLastFold(): Doom {
  const shapes = Array.from({ length: 500 }, (_, at) => nodeId(`z:${String(at)}`))
  let doom = landWrites(
    sampleDeck(),
    shapes.flatMap((node): Write[] => [
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: place(ids.slide) },
      { node, prop: "box", value: box(0) },
    ]),
  )
  doom = landWrites(
    doom,
    shapes.slice(0, 400).map((node): Write => ({ node, prop: "parent", value: null })),
  )
  const order = [...doom.nodes].sort(([left], [right]) => Number(left === ids.deck) - Number(right === ids.deck))
  return { ...doom, nodes: new Map<NodeId, Node>(order) }
}

function nodesVisited(fold: Doom, run: () => void): number {
  const values = Map.prototype.values
  let visited = 0
  vi.spyOn(Map.prototype, "values").mockImplementation(function (this: Map<unknown, unknown>) {
    const inner = values.call(this)
    if (this.size !== fold.nodes.size) return inner
    return (function* () {
      for (const each of inner) {
        visited += 1
        yield each
      }
    })() as MapIterator<unknown>
  })
  run()
  return visited
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe("landing on a fold whose deck node is stored last", () => {
  it("finds the deck by scanning the nodes once, not on every land after it", () => {
    const fold = deckLastFold()
    const by = { author: { kind: "person", id: "p" }, measure, starts } as const
    const visited = nodesVisited(fold, () => {
      let at = fold
      for (const step of [1, 2, 3, 4, 5]) {
        const landed = land(at, [{ node: nodeId("z:450"), prop: "box", value: box(step) }], { ...by, once: `n${step}` })
        if ("refused" in landed) throw new Error(JSON.stringify(landed))
        at = landed.after
      }
    })
    expect(fold.nodes.size).toBe(507)
    expect(visited).toBe(507)
  })
})
