import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { block, keepStoredMesh, modelOf, style } from "@airdesign/taste"
import { createHash } from "node:crypto"
import { expect, it } from "vitest"

import { budgeted } from "./call-budget.js"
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
const fromStorage = (fold: doom.Doom) => doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(fold))))!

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

const { theme } = style("consulting")!
const size = { w: 1920, h: 1080, product: "deck" } as const
type Tree = ReturnType<typeof block>
const claiming = (exhibit: Tree, ...others: readonly Tree[]) =>
  doom.doomFromTree({
    theme,
    slides: [{ children: [text("Revenue grew 13% in the year", "title", box(120, 80, 1680, 90)), exhibit, ...others] }],
  }).doom
const placed = (tree: Tree, at: ReturnType<typeof box>) => ({ ...tree, props: { ...tree.props, box: at } }) as Tree
const advised = ({ laid }: { readonly laid: { readonly advisories?: readonly { readonly code: string }[] } }) =>
  laid.advisories?.filter(({ code }) => code === "title-number").length ?? 0
const charted = (name: string) =>
  claiming(placed(block(name, {}, { theme, size, room: { w: 1680, h: 680 } }), box(120, 280, 1680, 680)))

it("advises on a title's number for the spacing the deck has now, also after an undo and a reload", async () => {
  const read = reader()
  const fold = charted("radar")
  const node = doom.deckNode(fold)!.id
  const spaced = (from: doom.Doom, value: number | null) => edited(from, [{ node, prop: "values.gap.group", value }])
  const wide = spaced(fold, 119)
  const undone = spaced(wide, null)
  const found = [await read("spaced", fold), await read("spaced", wide), await read("spaced", undone)]
  const right = [fold, wide, undone].map((each) => read(neverSeen(), fromStorage(each)))
  expect(found.map(advised)).toEqual((await Promise.all(right)).map(advised))
  expect(new Set(found.map(advised)).size).toBe(2)
  const again = await read("spaced", fromStorage(undone))
  expect(again.laid).toEqual((await read(neverSeen(), fromStorage(undone))).laid)
})

it("checks a slide again wherever in its check the call before ran out of drawing time", async () => {
  const read = reader()
  const fold = charted("column")
  const right = (await read(neverSeen(), fromStorage(fold))).laid
  expect(advised({ laid: right })).toBe(1)
  let ticks = 0
  const upTo = (callMs: number, deck: string, from: doom.Doom) =>
    budgeted(
      () => read(deck, from),
      { stretchMs: Infinity, callMs },
      () => (ticks += 1),
    )
  await upTo(Infinity, neverSeen(), fromStorage(fold))
  const layouts: string[] = []
  for (let most = Math.floor(ticks / 2) - 1; most >= 0; most -= 1) {
    const [deck, from] = [neverSeen(), fromStorage(fold)]
    const { laid } = await upTo(most, deck, from)
    expect(advised({ laid })).toBe(0)
    layouts.push(laid.layout)
    expect((await read(deck, from)).laid).toEqual(right)
    expect((await read(deck, fromStorage(from))).laid).toEqual(right)
  }
  expect(layouts).toContain("measured")
})

it("checks a figure again once its stored model has loaded and its picture is drawn", { timeout: 60_000 }, async () => {
  const corners = [0, 1].flatMap((z) => [0, 1].flatMap((y) => [0, 1].map((x) => `v ${[x, y, z].join(" ")}`)))
  const faces = ["f 1 3 4 2", "f 5 6 8 7", "f 1 2 6 5", "f 3 7 8 4", "f 1 5 7 3", "f 2 4 8 6"]
  const model = modelOf(new TextEncoder().encode(["o Block", ...corners, ...faces].join("\n")))
  if (!model.ok) throw new Error(model.reason)
  const [part] = model.parts
  const bytes = Uint8Array.from(Buffer.from((part!.shape as { data: string }).data, "base64"))
  const stored = createHash("sha256").update(bytes).digest("hex")
  const props = { studio: model.studio, parts: model.parts }
  const drawn = placed(
    block("figure", props, { theme, size, room: { w: 1680, h: 560 } }),
    box(120, 280, 1680, 560),
  ) as Tree & { readonly props: { readonly origin: object } }
  const origin = {
    ...drawn.props.origin,
    props: { ...props, parts: [{ ...part, shape: { kind: "mesh", stored } }] },
  }
  const figure = { ...drawn, props: { ...drawn.props, origin } } as Tree
  const numbers = Array.from({ length: 6 }, (_, at) =>
    text(`${String(at + 1)}0%`, "body", box(140 + at * 200, 900, 150, 50)),
  )
  const fills = [{ kind: "solid" as const, color: theme.colors.accent1, opacity: 1 }]
  const bars = [9, 10, 11].map((at) => ({ ...bar(at), props: { ...bar(at).props, fills } }))
  const fold = claiming(figure, ...bars, ...numbers)
  const read = reader()
  expect(advised(await read("figure", fold))).toBe(0)
  keepStoredMesh(stored, bytes)
  expect(advised(await read("figure", fold))).toBe(1)
  expect(advised(await read("figure", fromStorage(fold)))).toBe(1)
})
