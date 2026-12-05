import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { sameFold } from "./doom-queue.js"

const spot = (x: number) => ({ x, y: 20, w: 300, h: 100, rotation: 0, flipH: false, flipV: false })
const wire = (raw: unknown): unknown => JSON.parse(JSON.stringify(raw))
const filled = (fold: doom.Doom): doom.Doom => ({
  ...fold,
  children: new Map([...fold.children].filter(([, children]) => children.length > 0)),
})

const change = fc.oneof(
  fc.record({
    kind: fc.constant("text" as const),
    shape: fc.nat(3),
    text: fc.constantFrom("one", "まとめ", "", "a\nb"),
  }),
  fc.record({ kind: fc.constant("box" as const), shape: fc.nat(3), x: fc.integer({ min: -50, max: 1200 }) }),
  fc.record({ kind: fc.constant("name" as const), shape: fc.nat(3), name: fc.string({ maxLength: 8 }) }),
  fc.record({ kind: fc.constant("delete" as const), shape: fc.nat(3) }),
  fc.record({ kind: fc.constant("fill" as const), shape: fc.nat(3), color: fc.constantFrom("accent1", "text") }),
)

describe("a deck copy on the wire", () => {
  it("reads back as the same fold, and each landed edit as itself, after any chain of edits", () => {
    fc.assert(
      fc.property(fc.array(change, { maxLength: 10 }), (changes) => {
        const grown = doom.doomFromTree({
          theme: testTheme,
          slides: [
            {
              children: [0, 1, 2, 3].map((shape) => ({
                type: "shape" as const,
                name: String(shape),
                props: { box: spot(shape * 300), text: doom.textFromMarkdown("start", "body") },
              })),
            },
          ],
        })
        let fold = grown.doom
        for (const [index, each] of changes.entries()) {
          const node = grown.ids[String(each.shape)]!
          const write: doom.Write =
            each.kind === "text"
              ? { node, prop: "text", value: doom.textFromMarkdown(each.text, "body") }
              : each.kind === "box"
                ? { node, prop: "box", value: spot(each.x) }
                : each.kind === "name"
                  ? { node, prop: "name", value: each.name }
                  : each.kind === "delete"
                    ? { node, prop: "parent", value: null }
                    : { node, prop: "fills", value: [{ kind: "solid", color: { var: each.color } }] }
          const base = fold.revs.get(write.node)?.get(write.prop)
          const landed: doom.Landed = {
            once: `edit-${String(index)}`,
            author: { kind: "person", id: "tab" },
            writes: [base === undefined ? write : { ...write, base }],
            rev: doom.rev(fold.rev + 1),
          }
          const next = doom.applyEdit(fold, landed)
          if (doom.isRefusal(next)) continue
          expect(doom.readLanded(wire(landed), fold)).toEqual(landed)
          fold = next
        }
        const read = doom.readFold(wire(doom.foldToJson(fold)))
        expect(read).toBeDefined()
        expect(sameFold(filled(read!), filled(fold))).toBe(true)
      }),
      { numRuns: 150 },
    )
  })
})
