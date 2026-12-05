import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { sameSlideView } from "./index.js"

const spot = (x: number) => ({ x, y: 20, w: 300, h: 100, rotation: 0, flipH: false, flipV: false })
const words = ["one", "まとめ", "Revenue grew", ""] as const

function board() {
  return doom.doomFromTree({
    theme: testTheme,
    slides: [0, 1].map((slide) => ({
      children: [0, 1, 2].map((shape) => ({
        type: "shape" as const,
        name: `${String(slide)}.${String(shape)}`,
        props: { box: spot(shape * 320), text: doom.textFromMarkdown("start", "body") },
      })),
    })),
  })
}

type Change =
  | { readonly kind: "text"; readonly shape: number; readonly text: string }
  | { readonly kind: "box"; readonly shape: number; readonly x: number }
  | { readonly kind: "name"; readonly shape: number; readonly name: string }
  | { readonly kind: "move"; readonly shape: number; readonly slide: number }
  | { readonly kind: "language"; readonly language: string }

const change: fc.Arbitrary<Change> = fc.oneof(
  fc.record({ kind: fc.constant("text" as const), shape: fc.nat(5), text: fc.constantFrom(...words) }),
  fc.record({ kind: fc.constant("box" as const), shape: fc.nat(5), x: fc.integer({ min: 0, max: 1200 }) }),
  fc.record({ kind: fc.constant("name" as const), shape: fc.nat(5), name: fc.constantFrom("a", "b") }),
  fc.record({ kind: fc.constant("move" as const), shape: fc.nat(5), slide: fc.nat(1) }),
  fc.record({ kind: fc.constant("language" as const), language: fc.constantFrom("en", "ja", "und") }),
)

function applied(fold: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(fold, {
    once: `edit-${String(fold.rev)}`,
    author: { kind: "person", id: "tab" },
    writes: writes.map((write) => {
      const base = fold.revs.get(write.node)?.get(write.prop)
      return base === undefined ? write : { ...write, base }
    }),
    rev: doom.rev(fold.rev + 1),
  })
  return doom.isRefusal(next) ? fold : next
}

const measure = doom.measureWith({})

describe("a held slide view", () => {
  it("is kept only when the slide would resolve the same, whatever edit lands", () => {
    fc.assert(
      fc.property(fc.array(change, { minLength: 1, maxLength: 8 }), (changes) => {
        const grown = board()
        const deck = [...grown.doom.nodes.values()].find((node) => node.type === "deck")!.id
        const slides = [...grown.doom.nodes.values()].filter((node) => node.type === "slide").map((node) => node.id)
        const shapes = [0, 1].flatMap((slide) =>
          [0, 1, 2].map((shape) => grown.ids[`${String(slide)}.${String(shape)}`]!),
        )
        let value = grown.doom
        for (const each of changes) {
          const node = each.kind === "language" ? deck : shapes[each.shape]!
          const write: doom.Write =
            each.kind === "text"
              ? { node, prop: "text", value: doom.textFromMarkdown(each.text, "body") }
              : each.kind === "box"
                ? { node, prop: "box", value: spot(each.x) }
                : each.kind === "name"
                  ? { node, prop: "name", value: each.name }
                  : each.kind === "move"
                    ? { node, prop: "parent", value: { id: slides[each.slide]!, at: doom.orderKeyBetween(null, null) } }
                    : { node, prop: "language", value: each.language }
          const next = applied(value, [write])
          for (const slide of slides)
            if (sameSlideView(value, next, slide))
              expect(doom.resolveSlide(next, slide, measure)).toEqual(doom.resolveSlide(value, slide, measure))
          value = next
        }
      }),
      { numRuns: 150 },
    )
  })
})
