import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { layoutChecked } from "./budget.js"
import type { DeckHost } from "./index.js"
import { checkedOf, omittedCount, scoped } from "./problems-answer.js"
import { memoryDecks } from "./testing/memory-decks.js"
import type { DeckId } from "@airdesign/catalog"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const note = (at: number) => ({
  type: "shape" as const,
  props: { box: box(100 + at, 100 + at, 300, 80), text: doom.textFromMarkdown(`Note ${String(at)}`, "body") },
})
const fold = doom.doomFromTree({
  theme: testTheme,
  slides: [{ children: Array.from({ length: 400 }, (_, at) => note(at)) }],
}).doom
const host: DeckHost = {
  ...memoryDecks(() => fold),
  measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
}
const slides = doom.slidesOf(fold).map(({ id }) => id)
const perCode = (found: readonly { readonly code: string }[]) => {
  const counts = new Map<string, number>()
  for (const { code } of found) counts.set(code, (counts.get(code) ?? 0) + 1)
  return [...counts.values()]
}

it("words at most a fixed number of findings of each kind on a slide and counts the rest", async () => {
  const checked = await checkedOf(host, "d" as DeckId, fold, () => slides)
  if ("laid" in checked) throw new Error("the slide went unchecked")
  const all = checked.each.flatMap(({ layout, pictured }) => [...layout, ...pictured])
  const laid = await scoped(fold, checked)
  expect(Math.max(...perCode(all))).toBeGreaterThan(layoutChecked.kept)
  expect(Math.max(...perCode(laid.problems))).toBe(layoutChecked.kept)
  expect(laid.problems.length + omittedCount(laid)).toBe(all.length)
})

it("keeps every finding of a layer whose findings come after the kept ones", async () => {
  const checked = await checkedOf(host, "d" as DeckId, fold, () => slides)
  if ("laid" in checked) throw new Error("the slide went unchecked")
  const last = doom.childrenOf(fold, slides[0]!).at(-1)!.id
  const holds = (found: { readonly node?: unknown; readonly with?: unknown }) =>
    found.node === last || found.with === last
  const mine = checked.each.flatMap(({ layout }) => layout).filter(holds)
  const laid = await scoped(fold, checked, holds)
  expect(mine.length).toBeGreaterThan(0)
  expect(laid.problems.map(({ code, node }) => [code, node])).toEqual(mine.map(({ code, node }) => [code, node]))
  expect(laid.omitted).toBeUndefined()
})
