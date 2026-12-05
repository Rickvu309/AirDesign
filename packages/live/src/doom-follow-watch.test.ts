import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { foldCaught } from "./doom-follow.js"

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("s:1"), id("s:2"), id("s:3"), id("s:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

const first = doom.applyEdit(doom.emptyDoom, {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: card, prop: "type", value: "frame" },
    { node: card, prop: "parent", value: at(slide) },
  ],
  rev: doom.rev(1),
})
if (doom.isRefusal(first)) throw new Error("start")

const landedEdits = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    once: `run-${String(index)}`,
    author: { kind: "agent", id: "aira", run: "run" },
    ...(index === 0 ? { phase: "start" } : {}),
    writes: [{ node: card, prop: "name", value: `Name ${String(index)}` }],
    rev: index + 2,
  }))

describe("folding caught edits", () => {
  it("watches each run edit once and in order, however batches fail partway and are sent again", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 8 }),
        fc.array(
          fc.record({ size: fc.integer({ min: 1, max: 4 }), broken: fc.option(fc.nat(4), { nil: undefined }) }),
          {
            minLength: 1,
            maxLength: 12,
          },
        ),
        (count, batches) => {
          const edits = landedEdits(count)
          const watched: number[] = []
          let fold = first
          for (const { size, broken } of batches) {
            const from = fold.rev - 1
            const batch: unknown[] = edits.slice(from, from + size)
            if (batch.length === 0) break
            if (broken !== undefined) batch.splice(broken % (batch.length + 1), 0, { rev: "bad", writes: "bad" })
            const next = foldCaught(fold, batch, (_run, read) => watched.push(read.rev))
            if (broken === undefined) expect(next).toBeDefined()
            fold = next ?? fold
          }
          expect(watched).toEqual(Array.from({ length: fold.rev - 1 }, (_, index) => index + 2))
        },
      ),
      { numRuns: 300 },
    )
  })
})
