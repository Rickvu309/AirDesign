import * as doom from "@airdesign/doom"
import { hanLanguage } from "@airdesign/fonts"
import { testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { deckLocale } from "./doom-layout.js"

const words = ["まとめ", "東京本社", "營收報告", "매출", "Revenue", "Summary"] as const
const spot = { x: 100, y: 100, w: 600, h: 100, rotation: 0, flipH: false, flipV: false }

function deckOf(texts: readonly string[], language: string | undefined) {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: texts.map((text, index) => ({
          type: "shape" as const,
          name: String(index),
          props: { box: spot, text: doom.textFromMarkdown(text, "body") },
        })),
      },
    ],
  })
  if (language === undefined) return grown
  const deck = [...grown.doom.nodes.values()].find((node) => node.type === "deck")!
  return { ...grown, doom: typed(grown.doom, [{ node: deck.id, prop: "language", value: language }]) }
}

function typed(fold: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(fold, {
    once: `edit-${String(fold.rev)}`,
    author: { kind: "person", id: "tab" },
    writes: writes.map((write) => {
      const base = fold.revs.get(write.node)?.get(write.prop)
      return base === undefined ? write : { ...write, base }
    }),
    rev: doom.rev(fold.rev + 1),
  })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

function without(fold: doom.Doom, node: doom.NodeId): doom.Doom {
  return { ...fold, nodes: new Map([...fold.nodes].filter(([id]) => id !== node)) }
}

const fresh = (value: doom.Doom) => {
  const { language } = doom.deckOf(value)
  return language === undefined || language === "und" ? hanLanguage(doom.deckTexts(value)) : language
}

const step = fc.oneof(
  fc.record({ kind: fc.constant("type" as const), shape: fc.nat(3), text: fc.constantFrom(...words) }),
  fc.record({ kind: fc.constant("leave" as const), shape: fc.nat(3) }),
  fc.record({ kind: fc.constant("back" as const) }),
  fc.record({ kind: fc.constant("move" as const), shape: fc.nat(3) }),
)

describe("the deck's language", () => {
  it("equals the language read from scratch after any chain of text edits, moves and nodes leaving the map", () => {
    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...words), { minLength: 1, maxLength: 4 }),
        fc.option(fc.constantFrom("en", "ja", "und"), { nil: undefined }),
        fc.array(step, { maxLength: 8 }),
        (texts, language, steps) => {
          const grown = deckOf(texts, language)
          const shapes = texts.map((_, index) => grown.ids[String(index)]!)
          const seen = [grown.doom]
          let value = grown.doom
          expect(deckLocale(value)).toBe(fresh(value))
          for (const each of steps) {
            const node = shapes[each.kind === "back" ? 0 : each.shape % shapes.length]!
            if ((each.kind === "type" || each.kind === "move") && value.nodes.has(node)) {
              const writes: readonly doom.Write[] = [
                each.kind === "type"
                  ? { node, prop: "text", value: doom.textFromMarkdown(each.text, "body") }
                  : { node, prop: "box", value: { ...spot, x: spot.x + seen.length } },
              ]
              const next = typed(value, writes)
              expect(deckLocale(next, { before: value, writes })).toBe(fresh(next))
              value = next
            } else if (each.kind === "leave") value = without(value, node)
            else if (each.kind === "back") value = seen.at(-2) ?? value
            seen.push(value)
            expect(deckLocale(value)).toBe(fresh(value))
          }
        },
      ),
      { numRuns: 200 },
    )
  })
})
