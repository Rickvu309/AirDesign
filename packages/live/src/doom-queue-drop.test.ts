import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { dropped, landed, type Queued } from "./doom-queue.js"

const queueOf = fc.integer({ min: 1, max: 9 }).chain((length) =>
  fc
    .tuple(
      ...Array.from({ length }, (_, index) =>
        fc.record({
          after: fc.array(fc.option(fc.nat(Math.max(index - 1, 0)), { nil: null }), { minLength: 1, maxLength: 3 }),
          afterRead: fc.option(fc.array(fc.nat(Math.max(index - 1, 0)), { maxLength: 2 }), { nil: undefined }),
          follows: fc.option(fc.nat(Math.max(index - 1, 0)), { nil: undefined }),
        }),
      ),
    )
    .map((shapes) =>
      shapes.map(({ after, afterRead, follows }, index): Queued => {
        const name = (earlier: number) => (index === 0 ? "landed" : `e${String(earlier)}`)
        return {
          edit: {
            once: `e${String(index)}`,
            author: { kind: "person", id: "me" },
            writes: after.map(() => ({ node: doom.nodeId("s:1"), prop: "name", value: "x" })),
          },
          after: after.map((earlier) => (earlier === null ? null : name(earlier))),
          ...(afterRead === undefined ? {} : { afterRead: afterRead.map(name) }),
          ...(follows === undefined ? {} : { follows: name(follows) }),
        }
      }),
    ),
)

function closure(queue: readonly Queued[], once: string): Set<string> {
  const gone = new Set([once])
  for (let grew = true; grew;) {
    grew = false
    for (const each of queue) {
      const names = [...each.after, ...(each.afterRead ?? []), each.follows ?? null]
      if (!gone.has(each.edit.once) && names.some((name) => name !== null && gone.has(name))) {
        gone.add(each.edit.once)
        grew = true
      }
    }
  }
  return gone
}

describe("dropping a queued edit", () => {
  it("takes exactly the edits built on it, transitively, and keeps the rest in order", () => {
    fc.assert(
      fc.property(queueOf, fc.nat(8), (queue, pick) => {
        const once = queue[pick % queue.length]!.edit.once
        const result = dropped(queue, once)
        const gone = closure(queue, once)
        expect(new Set(result.gone)).toEqual(gone)
        expect(result.queue).toEqual(queue.filter((each) => !gone.has(each.edit.once)))
        expect(dropped(result.queue, once)).toEqual({ queue: result.queue, gone: [] })
      }),
      { numRuns: 300 },
    )
  })

  it("takes the same edits after the edit at the head of the queue lands", () => {
    fc.assert(
      fc.property(queueOf, fc.nat(8), (queue, pick) => {
        const rest = landed(queue, queue[0]!.edit.once, doom.rev(7))
        if (rest.length === 0) return
        const once = rest[pick % rest.length]!.edit.once
        expect(new Set(dropped(rest, once).gone)).toEqual(closure(queue, once))
      }),
      { numRuns: 300 },
    )
  })
})
