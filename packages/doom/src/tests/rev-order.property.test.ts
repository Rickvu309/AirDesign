import fc from "fast-check"
import { expect, it } from "vitest"
import { applyEdit, isRefusal, rev, type Doom, type NodeId, type Write } from "../index.js"
import { agent, box, ids, once, person, sampleDeck } from "../testing/sample-deck.js"

const writes: fc.Arbitrary<readonly Write[]> = fc.array(
  fc.oneof(
    fc.record({
      node: fc.constantFrom<NodeId>(ids.card, ids.side),
      prop: fc.constant("name" as const),
      value: fc.constantFrom("A", "B"),
    }),
    fc.record({
      node: fc.constantFrom<NodeId>(ids.title, ids.caption),
      prop: fc.constant("box" as const),
      value: fc.integer({ min: 0, max: 900 }).map((x) => box(x)),
    }),
  ),
  { minLength: 1, maxLength: 3 },
)
const edits = fc.array(fc.record({ writes, step: fc.integer({ min: -8, max: 3 }), phase: fc.boolean() }), {
  minLength: 1,
  maxLength: 12,
})

const stampedRevs = (doom: Doom) => [...doom.revs.values()].flatMap((revs) => [...revs.values()])

it("raises the head with every landed edit, refuses an edit at or below it, and stamps no rev above it", () => {
  fc.assert(
    fc.property(edits, (sequence) => {
      let doom = sampleDeck()
      const seen = new Set(stampedRevs(doom))
      for (const { writes, step, phase } of sequence) {
        const asked = doom.rev + step
        if (asked < 0) continue
        const next = applyEdit(doom, {
          once: once(),
          author: phase ? agent("r1") : person,
          writes: phase ? [] : writes,
          ...(phase ? { phase: "start" as const } : {}),
          rev: rev(asked),
        })
        if (asked <= doom.rev) {
          expect(next).toMatchObject({ refused: "stale" })
          continue
        }
        if (isRefusal(next)) continue
        expect(next.rev).toBe(asked)
        for (const stamped of stampedRevs(next)) {
          expect(stamped).toBeLessThanOrEqual(next.rev)
          if (!seen.has(stamped)) expect(stamped).toBe(next.rev)
          seen.add(stamped)
        }
        doom = next
      }
    }),
  )
})

it("refuses an edit whose rev is below the head instead of stamping it", () => {
  const doom = sampleDeck()
  const low = applyEdit(doom, {
    once: once(),
    author: person,
    writes: [{ node: ids.caption, prop: "name", value: "Low" }],
    rev: rev(1),
  })
  expect(low).toMatchObject({ refused: "stale" })
})
