import * as doom from "@airdesign/doom"
import { filmMaterial } from "@airdesign/doom/testing"
import { sketchAt } from "@airdesign/taste"
import { expect, it, vi } from "vitest"

import { startEdit, startIds } from "./doom-start.js"
import { presentFold } from "./present-fold.js"

const reads = vi.hoisted(() => ({ count: 0 }))
vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return {
    ...real,
    readFold: (raw: unknown) => {
      reads.count += 1
      return real.readFold(raw)
    },
  }
})

const secret = "$47.3M ACQUISITION PRICE"
const first = doom.orderKeyBetween(null, null)
const later = (at: doom.OrderKey) => doom.orderKeyBetween(at, null)
const notes = {
  chars: "Only the presenter reads this",
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
}

function landed(source: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(source, {
    once: `w${String(source.rev)}`,
    author: { kind: "person", id: "test" },
    writes,
    rev: doom.rev(Number(source.rev) + 1),
  })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

function deck(): doom.Doom {
  const started = landed(doom.emptyDoom, startEdit().writes)
  const node = (id: string) => doom.nodeId(id)
  let at = first
  const slide = (id: string, extra: readonly doom.Write[] = []): doom.Write[] => {
    at = later(at)
    return [
      { node: node(id), prop: "type", value: "slide" },
      { node: node(id), prop: "parent", value: { id: startIds.row, at } },
      ...extra,
    ]
  }
  return landed(started, [
    { node: startIds.slide, prop: "notes", value: notes },
    { node: node("b:1"), prop: "type", value: "frame" },
    { node: node("b:1"), prop: "parent", value: { id: startIds.slide, at: later(first) } },
    { node: node("b:1"), prop: "origin", value: { block: "kpi", props: { value: secret } } },
    {
      node: startIds.deck,
      prop: "definitions.deck/card@1" as never,
      value: {
        definition: "deck/card",
        kind: "block",
        v: 1,
        props: { t: { type: "text", default: secret } },
        root: {},
      },
    },
    { node: node("h:1"), prop: "type", value: "shape" },
    { node: node("h:1"), prop: "parent", value: { id: startIds.slide, at: first } },
    { node: node("h:1"), prop: "hidden", value: true },
    ...slide("k:1", [{ node: node("k:1"), prop: "skipped", value: true }]),
    ...slide("k:2", [{ node: node("k:2"), prop: "hidden", value: true }]),
    ...slide("k:3"),
    { node: node("r:2"), prop: "type", value: "slideRow" },
    { node: node("r:2"), prop: "parent", value: { id: startIds.deck, at: later(first) } },
    { node: node("r:2"), prop: "hidden", value: true },
    { node: node("k:4"), prop: "type", value: "slide" },
    { node: node("k:4"), prop: "parent", value: { id: node("r:2"), at: first } },
    { node: startIds.subtitle, prop: "parent", value: null },
  ])
}

it("keeps the shown slides and what paints them, nothing a presenter alone sees, a block was made from or a deck saved", () => {
  const source = deck()
  const shown = presentFold(source)!
  expect(doom.slidesOf(shown).map((slide) => slide.id)).toEqual([startIds.slide, "k:3"])
  expect([...shown.nodes.keys()]).toEqual(expect.arrayContaining([startIds.deck, startIds.row, startIds.title]))
  for (const gone of ["h:1", "k:1", "k:2", "r:2", "k:4", startIds.subtitle])
    expect(shown.nodes.has(gone as never)).toBe(false)
  expect(doom.propOf(shown.nodes.get(startIds.slide), "notes")).toBeUndefined()
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain(notes.chars)
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain(secret)
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain('"origin"')
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain('"definitions"')
  expect(shown.revs.size).toBe(0)
  expect(shown.onces.size).toBe(0)
  expect(shown.runs.size).toBe(0)
  const { name: _name, ...title } = source.nodes.get(startIds.title) as doom.Node & { name?: unknown }
  expect(shown.nodes.get(startIds.title)).toMatchObject(title)
  expect(shown.nodes.has(doom.nodeId("b:1"))).toBe(true)
})

it("keeps a figure's scene, which its drawing already shows, so a viewer can turn it", () => {
  const scene = { block: "figure", props: { camera: { azimuth: 30, elevation: 30 }, parts: [] } }
  const source = landed(deck(), [{ node: doom.nodeId("b:1"), prop: "origin", value: scene }])
  expect(doom.propOf(presentFold(source)!.nodes.get(doom.nodeId("b:1")), "origin")).toEqual(scene)
})

it("keeps no words a figure was made with, so an overtyped title or a hidden pin label stays with the owner", () => {
  const replaced = ["Old title the owner overtyped", "Subtitle the owner cleared", "Pin label the owner hid"]
  const figure = {
    block: "figure",
    props: {
      title: replaced[0],
      subtitle: replaced[1],
      camera: { azimuth: 30, elevation: 30 },
      highlight: "Bench plate",
      pins: [
        { on: "Bench plate", label: replaced[2] },
        { on: "Swivel base", label: "Swivel" },
      ],
    },
  }
  const source = landed(deck(), [{ node: doom.nodeId("b:1"), prop: "origin", value: figure }])
  const shown = presentFold(source)!
  const sent = JSON.stringify(doom.foldToJson(shown))
  for (const words of [...replaced, 'Swivel"']) expect(sent).not.toContain(words)
  const origin = doom.propOf(shown.nodes.get(doom.nodeId("b:1")), "origin")!
  const room = { w: 640, h: 400 }
  expect(sketchAt(origin, doom.deckOf(shown), room)).toEqual(
    sketchAt(doom.propOf(source.nodes.get(doom.nodeId("b:1")), "origin")!, doom.deckOf(source), room),
  )
})

const plot = doom.nodeId("c:1")
const path = doom.nodeId("c:2")
const linear = { kind: "linear", min: 0, max: 1 }
const cubesPlaced = (props: Readonly<Record<string, unknown>>): doom.Write[] =>
  [
    { node: doom.nodeId("b:1"), prop: "origin", value: { block: "cubes", props } },
    { node: plot, prop: "type", value: "frame" },
    { node: plot, prop: "parent", value: { id: doom.nodeId("b:1"), at: later(later(first)) } },
    { node: plot, prop: "box", value: { x: 0, y: 0, w: 1200, h: 600, rotation: 0, flipH: false, flipV: false } },
    {
      node: plot,
      prop: "layout",
      value: { mode: "plot", x: linear, y: linear, padding: { t: 0, r: 0, b: 0, l: 0 } },
    },
    { node: path, prop: "type", value: "shape" },
    { node: path, prop: "parent", value: { id: plot, at: first } },
    { node: path, prop: "geometry", value: { kind: "path", d: "M0 0L1 0L1 1Z" } },
  ] as doom.Write[]

it.each([
  {
    shape: "bars",
    items: [
      ["Northern region", 3],
      ["Secret name", 8],
    ],
    focus: "Secret name",
    word: "Secret word",
  },
  {
    shape: "ring",
    items: [
      ["Northern region", 3],
      ["Secret name", 8],
    ],
    picture: ["Secret"],
  },
  { shape: "part", count: 3, total: 10, word: "Secret word", items: [["Secret name", 1]] },
  {
    shape: "bars",
    items: [
      ["Asia", 10],
      ["Europe", 12],
      ["Other", 40],
    ],
  },
  {
    shape: "ring",
    items: [
      ["Asia", 1240000],
      ["Europe", 2310500],
      ["Other", 4000000],
    ],
  },
])("keeps what cubes draw and none of the words they were made with: $shape", (drawn) => {
  const source = landed(deck(), cubesPlaced({ title: "Secret title", subtitle: "Secret subtitle", turn: 10, ...drawn }))
  const shown = presentFold(source)!
  expect(JSON.stringify(doom.foldToJson(shown))).not.toMatch(/Secret|1240000|2310500/)
  const origin = doom.propOf(shown.nodes.get(doom.nodeId("b:1")), "origin")!
  const room = { w: 1200, h: 600 }
  const saved = doom.propOf(source.nodes.get(doom.nodeId("b:1")), "origin")!
  expect(sketchAt(origin, doom.deckOf(shown), room)).toEqual(sketchAt(saved, doom.deckOf(source), room))
})

it.each([
  { what: "a piece hidden", write: { node: path, prop: "hidden", value: true } },
  { what: "a piece recoloured", write: { node: path, prop: "hand.fills", value: true } },
  { what: "the whole drawing hidden", write: { node: plot, prop: "hidden", value: true } },
  { what: "the pieces gone", write: { node: path, prop: "geometry", value: { kind: "rect" } } },
  { what: "the deck's own cube size", write: { node: startIds.deck, prop: "values.space.100", value: 30 } },
])("sends no cubes to move when they would not match the drawing: $what", ({ write }) => {
  const placed = landed(deck(), cubesPlaced({ shape: "bars", word: "Layoffs", items: [["Layoffs", 3]] }))
  const kept = (source: doom.Doom) => doom.propOf(presentFold(source)!.nodes.get(doom.nodeId("b:1")), "origin")
  expect(kept(placed)).toBeDefined()
  const source = landed(placed, [write as doom.Write])
  expect(kept(source)).toBeUndefined()
  expect(JSON.stringify(doom.foldToJson(presentFold(source)!))).not.toContain("Layoffs")
})

it("keeps no marks of editing, and no paint that is switched off", () => {
  const hidden = "a".repeat(64)
  const shownAsset = "b".repeat(64)
  const source = landed(deck(), [
    { node: startIds.title, prop: "locked", value: true },
    { node: doom.nodeId("b:1"), prop: "hand.block" as never, value: true },
    {
      node: doom.nodeId("b:1"),
      prop: "fills",
      value: [
        { kind: "image", asset: hidden, fit: "fill", visible: false },
        { kind: "image", asset: shownAsset, fit: "fill" },
      ],
    },
  ])
  const shown = presentFold(source)!
  expect(doom.propOf(source.nodes.get(startIds.deck), "nameFollows")).toBe(true)
  expect(doom.propOf(shown.nodes.get(startIds.title), "locked")).toBeUndefined()
  expect(doom.propOf(shown.nodes.get(doom.nodeId("b:1")), "hand")).toBeUndefined()
  expect(doom.propOf(shown.nodes.get(startIds.deck), "nameFollows")).toBeUndefined()
  expect([...doom.imageAssets(shown)]).toEqual([shownAsset])
})

it("builds the shown deck a reader would read from its JSON, without reading it again", () => {
  const source = deck()
  reads.count = 0
  const shown = presentFold(source)!
  expect(reads.count).toBe(0)
  expect(shown).toEqual(doom.readFold(doom.foldToJson(shown)))
})

it("answers nothing for a fold with no deck", () => {
  expect(presentFold(doom.emptyDoom)).toBeUndefined()
})

it("leaves the deck's own values out, since every layer already holds the value it paints", () => {
  const source = landed(deck(), [
    { node: startIds.deck, prop: "values.radius.card" as never, value: 14 },
    { node: startIds.title, prop: "radius", value: 14 },
    { node: startIds.title, prop: "bound", value: { radius: "radius.card" } },
  ])
  const shown = presentFold(source)!
  expect(doom.propOf(shown.nodes.get(startIds.deck), "values")).toBeUndefined()
  expect(doom.propOf(shown.nodes.get(startIds.deck), "theme")).toEqual(
    doom.propOf(source.nodes.get(startIds.deck), "theme"),
  )
  expect(doom.propOf(shown.nodes.get(startIds.title), "radius")).toBe(14)
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain('"values"')
})

it("keeps what a film plays, and leaves out a material no shot plays and every name it was given", () => {
  const start = { ...startEdit({ product: "motion" }), rev: doom.rev(1) }
  const film = doom.applyEdit(doom.emptyDoom, start)
  if (doom.isRefusal(film)) throw new Error(JSON.stringify(film))
  const write = (entry: string, value: unknown) => ({ node: startIds.deck, prop: `film.${entry}` as never, value })
  const source = landed(film, [
    write("music", "deep-house"),
    write("material.secret-client", { ...filmMaterial("a"), name: "secret-client.png" }),
    write("track.secret-client", { media: "b".repeat(64), at: 0, gain: 1, name: "secret-client.wav" }),
  ])
  const shown = presentFold(source)!
  expect(doom.propOf(shown.nodes.get(startIds.deck), "film")).toEqual({
    music: "deep-house",
    "track.1": { media: "b".repeat(64), at: 0, gain: 1 },
  })
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain("secret-client")
})

it("sends how a film's layers move, without words that are gone but at the same beats, and how long its slides last, and neither from a deck", () => {
  const moves = [{ id: 1, at: 1, from: { opacity: 0 } }]
  const gone = { id: 2, part: { words: "Globex" }, to: { text: "Initech" } }
  const meets = (words: string) => ({ id: 3, at: 1, to: { on: startIds.title, stay: true, word: { words } } })
  const block = doom.nodeId("b:9")
  const writes = [
    { node: block, prop: "type", value: "frame" },
    { node: block, prop: "parent", value: { id: startIds.slide, at: later(first) } },
    { node: block, prop: "motion", value: { moves: [...moves, gone, meets("Globex")] } },
    { node: startIds.slide, prop: "timing", value: { beats: 4 } },
  ] as const
  const shownOf = (source: doom.Doom) => {
    const { nodes } = presentFold(landed(source, writes))!
    return [doom.propOf(nodes.get(block), "motion"), doom.propOf(nodes.get(startIds.slide), "timing")]
  }
  const film = landed(doom.emptyDoom, startEdit({ product: "motion" }).writes)
  const { word: _, ...near } = meets("").to
  expect(shownOf(film)).toEqual([{ moves: [...moves, { id: 2 }, { id: 3, at: 1, to: near }] }, { beats: 4 }])
  expect(shownOf(landed(doom.emptyDoom, startEdit().writes))).toEqual([undefined, undefined])
  const title = doom.nodeId("b:8")
  const holds = { id: 3, at: 1, to: { on: title, stay: true, word: { words: "Zebra" } } }
  const holding = [
    { node: title, prop: "type", value: "shape" },
    { node: title, prop: "parent", value: { id: startIds.slide, at: later(later(first)) } },
    { node: title, prop: "text", value: { ...notes, chars: "Buy Zebra now" } },
    { node: block, prop: "motion", value: { moves: [holds] } },
  ] as const
  const wordOf = (source: doom.Doom) => doom.propOf(presentFold(source)!.nodes.get(block), "motion")!.moves[0]!.to!.word
  const told = landed(film, [...writes.slice(0, 2), ...holding])
  expect(wordOf(told)).toEqual({ words: "Zebra" })
  expect(wordOf(landed(told, [{ node: title, prop: "hidden", value: true }]))).toBeUndefined()
})

it("leaves out the marks of fields set by hand, which paint nothing and only an editor reads", () => {
  const block = doom.nodeId("b:1")
  const source = landed(deck(), [
    { node: block, prop: "hand.block" as never, value: true },
    { node: block, prop: "hand.opacity" as never, value: true },
  ])
  const shown = presentFold(source)!
  expect(doom.propOf(source.nodes.get(block), "hand")).toEqual({ block: true, opacity: true })
  expect(doom.propOf(shown.nodes.get(block), "hand")).toBeUndefined()
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain('"hand"')
})

it("keeps no layer name a person chose, only which layers share one, and the names inside a figure", () => {
  const privateName = "DRAFT do not show client X"
  const node = doom.nodeId
  const scene = { block: "figure", props: { camera: { azimuth: 30, elevation: 30 }, parts: [] } }
  const source = landed(deck(), [
    { node: startIds.title, prop: "name", value: privateName },
    { node: startIds.title, prop: "bound", value: { radius: "radius.card" } },
    { node: node("t:3"), prop: "type", value: "shape" },
    { node: node("t:3"), prop: "parent", value: { id: node("k:3"), at: first } },
    { node: node("t:3"), prop: "name", value: privateName },
    { node: node("b:1"), prop: "origin", value: scene },
    { node: node("b:1"), prop: "name", value: "Figure client X" },
    { node: node("f:1"), prop: "type", value: "shape" },
    { node: node("f:1"), prop: "parent", value: { id: node("b:1"), at: first } },
    { node: node("f:1"), prop: "name", value: "Figure" },
  ])
  const shown = presentFold(source)!
  const sent = JSON.stringify(doom.foldToJson(shown))
  for (const words of [privateName, "client X", '"bound"']) expect(sent).not.toContain(words)
  const nameOf = (id: doom.NodeId) => doom.propOf(shown.nodes.get(id), "name")
  expect(nameOf(node("t:3"))).toBe(nameOf(startIds.title))
  expect(nameOf(node("b:1"))).not.toBe(nameOf(startIds.title))
  expect(nameOf(node("f:1"))).toBe("Figure")
})

it("sends a hidden layer of a film as its beats alone, so what waits for it plays on time", () => {
  const [card, hand, inner, plain] = ["b:1", "b:2", "b:3", "b:4"].map((id) => doom.nodeId(id))
  const place = (node: doom.NodeId, parent: doom.NodeId, at: doom.OrderKey) => [
    { node, prop: "type" as const, value: "frame" },
    { node, prop: "parent" as const, value: { id: parent, at } },
    { node, prop: "name" as const, value: "Secret client" },
  ]
  const presses = [{ id: 1, at: 2, for: 0.5, press: true, to: { on: card, text: "Secret" } }]
  const [second, third] = [later(first), later(later(first))]
  const writes = [
    ...place(card!, startIds.slide, second),
    ...place(hand!, startIds.slide, third),
    ...place(inner!, hand!, first),
    ...place(plain!, hand!, second),
    { node: hand!, prop: "hidden" as const, value: true },
    { node: inner!, prop: "motion" as const, value: { moves: presses } },
    { node: card!, prop: "motion" as const, value: { moves: [{ id: 1, after: { layer: inner, move: 1 } }] } },
  ]
  const film = landed(landed(doom.emptyDoom, startEdit({ product: "motion" }).writes), writes)
  const shown = presentFold(film)!
  expect(shown).toEqual(doom.readFold(doom.foldToJson(shown)))
  expect(doom.propOf(shown.nodes.get(hand!), "hidden")).toBe(true)
  expect(doom.propOf(shown.nodes.get(inner!), "motion")).toEqual({ moves: [{ id: 1, at: 2, for: 0.5 }] })
  expect(shown.nodes.has(plain!)).toBe(false)
  expect(JSON.stringify(doom.foldToJson(shown))).not.toContain("Secret")
  const deckOf = landed(landed(doom.emptyDoom, startEdit().writes), writes)
  expect(presentFold(deckOf)!.nodes.has(hand!)).toBe(false)
})
