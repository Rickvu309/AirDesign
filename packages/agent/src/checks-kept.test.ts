import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import type { DeckHost } from "./index.js"
import { layoutOf } from "./problems-answer.js"
import { memoryDecks } from "./testing/memory-decks.js"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const text = (words: string, style: "title" | "body", at: ReturnType<typeof box>) => ({
  type: "shape" as const,
  props: { box: at, text: doom.textFromMarkdown(words, style) },
})
const bar = (at: number) => ({ type: "shape" as const, props: { box: box(300 + at * 100, 400, 60, 400) } })
const slide = (at: number) => ({
  children: [
    text(`Revenue grew ${String(at + 11)}% in the year`, "title", box(120, 80, 1680, 90)),
    ...Array.from({ length: 6 }, (_, each) => bar(each)),
    ...["2024: 40", "2025: 55", "2026: 61"].map((words, each) =>
      text(words, "body", box(300 + each * 220, 820 + at * 90, 200, 50)),
    ),
  ],
})
const start = doom.doomFromTree({ theme: testTheme, slides: [slide(0), slide(1), slide(2)] }).doom
const fromStorage = (fold: doom.Doom) =>
  doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(fold))) as doom.FoldJson)!

const { colors } = testTheme
let edits = 0
function edited(fold: doom.Doom, writes: readonly Record<string, unknown>[]): doom.Doom {
  edits += 1
  const landed = doom.readLanded(
    { once: `kept-${String(edits)}`, author: { kind: "person", id: "tab-1" }, writes, rev: fold.rev + 1 },
    fold,
  )
  if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
  const next = doom.applyEdit(fold, landed)
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

function reader() {
  let measured: doom.NodeId[] = []
  const host: DeckHost = {
    ...memoryDecks(() => start),
    measure: async (_folds, _layers, _texts, scope) => {
      measured.push(...(scope ?? []))
      return { measure: doom.measureWith({}), missing: new Map() }
    },
  }
  return async (deck: string, fold: doom.Doom) => {
    measured = []
    const slides = doom.slidesOf(fold).map(({ id }) => id)
    const laid = await layoutOf(host, deck as DeckId, fold, () => slides)
    return { laid, slides: slides.filter((id) => measured.includes(id)).length }
  }
}

let unseen = 0
const neverSeen = () => `unseen-${String((unseen += 1))}`
const deckId = doom.deckNode(start)!.id
const [first] = doom.slidesOf(start)
const layer = doom.childrenOf(start, first!.id).at(-1)!.id

it("answers a deck that storage gives back unchanged without checking a slide again", async () => {
  const read = reader()
  const before = await read("same", start)
  expect(before.slides).toBe(3)
  const again = await read("same", fromStorage(start))
  expect(again.slides).toBe(0)
  expect(again.laid).toEqual(before.laid)
  expect(before.laid.problems.length + (before.laid.advisories?.length ?? 0)).toBeGreaterThan(0)
})

it("checks only the slide that changed while the deck was away", async () => {
  const read = reader()
  await read("one", start)
  const after = fromStorage(edited(start, [{ node: layer, prop: "box", value: box(1800, 1000, 400, 300) }]))
  const found = await read("one", after)
  expect(found.slides).toBe(1)
  expect(found.laid).toEqual((await read(neverSeen(), after)).laid)
})

it.each([
  ["a colour", { prop: "theme.colors.background", value: colors.text }],
  ["a body font", { prop: "theme.fonts.body", value: "Lora" }],
  ["the size", { prop: "size", value: { w: 1600, h: 1200 } }],
  ["the language", { prop: "language", value: "vi" }],
  ["the side margin", { prop: "values.layout.margin.side", value: 60 }],
])("checks every slide again after %s changes, and none on the read after that", async (name, write) => {
  const read = reader()
  await read(name, start)
  const after = edited(start, [{ node: deckId, ...write }])
  const found = await read(name, after)
  expect(found.slides).toBe(3)
  expect(found.laid).toEqual((await read(neverSeen(), after)).laid)
  const again = await read(name, fromStorage(after))
  expect(again.slides).toBe(0)
  expect(again.laid).toEqual(found.laid)
})

it("finds in every random history what a server that never saw the deck finds", async () => {
  const read = reader()
  let seed = 7
  const pick = <T>(from: readonly T[]): T => {
    seed = (seed * 48_271) % 2_147_483_647
    return from[seed % from.length]!
  }
  for (let deck = 0; deck < 12; deck += 1) {
    let fold = start
    const gone: { readonly id: doom.NodeId; readonly parent: unknown }[] = []
    for (let step = 0; step < 14; step += 1) {
      const layers = doom.slidesOf(fold).flatMap(({ id }) => doom.childrenOf(fold, id))
      const { id, ...node } = pick(layers)
      const back = pick([true, false]) ? gone.pop() : undefined
      const parent = { node: id, prop: "parent", value: null }
      const write =
        back === undefined
          ? pick([
              { node: id, prop: "box", value: box(pick([-40, 120, 900]), pick([80, 420, 980]), pick([90, 700]), 120) },
              { node: id, prop: "opacity", value: pick([0.2, 1]) },
              { node: id, prop: "hidden", value: pick([true, false]) },
              { node: deckId, prop: "theme.colors.accent1", value: pick([colors.accent1, colors.text]) },
              { node: deckId, prop: "theme.colors.background", value: pick([colors.background, colors.text]) },
              { node: deckId, prop: "values.layout.margin.side", value: pick([60, 120]) },
              { node: deckId, prop: "size", value: pick([doom.deckNode(start)!.size!, { w: 1600, h: 1200 }]) },
              parent,
            ])
          : { node: back.id, prop: "parent", value: back.parent }
      if (write === parent) gone.push({ id, parent: doom.parentOf({ id, ...node } as doom.Node) })
      fold = edited(fold, [write])
      if (pick([true, false])) fold = fromStorage(fold)
      expect((await read(`random-${String(deck)}`, fold)).laid).toEqual((await read(neverSeen(), fold)).laid)
    }
  }
})
