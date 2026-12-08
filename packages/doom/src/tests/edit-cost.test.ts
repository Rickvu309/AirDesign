import { describe, expect, it } from "vitest"
import { applyEdit, countsOf } from "../history/apply-edit.js"
import type { Author, Doom, Landed } from "../model/doom.js"
import { type TreeNode, type TreeSlide, doomFromTree } from "../history/doom-tree.js"
import { parentOf, propOf } from "../model/doom-walk.js"
import { type NodeId, nodeId, rev } from "../model/ids.js"
import { compileIntents } from "../intents/intent-edit.js"
import type { Intent } from "../intents/intent-read.js"
import { land } from "../history/land.js"
import { limits } from "../model/limits.js"
import { undo } from "../history/undo.js"
import { measure, plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

type Tally = { scans: number; read: Set<unknown> }

class CountingMap<K, V> implements ReadonlyMap<K, V> {
  readonly #inner: ReadonlyMap<K, V>
  readonly #tally: Tally

  constructor(inner: ReadonlyMap<K, V>, tally: Tally) {
    this.#inner = inner
    this.#tally = tally
  }

  get size(): number {
    return this.#inner.size
  }

  get(key: K): V | undefined {
    this.#tally.read.add(key)
    return this.#inner.get(key)
  }

  has(key: K): boolean {
    this.#tally.read.add(key)
    return this.#inner.has(key)
  }

  entries(): MapIterator<[K, V]> {
    this.#tally.scans += 1
    return this.#inner.entries()
  }

  keys(): MapIterator<K> {
    this.#tally.scans += 1
    return this.#inner.keys()
  }

  values(): MapIterator<V> {
    this.#tally.scans += 1
    return this.#inner.values()
  }

  [Symbol.iterator](): MapIterator<[K, V]> {
    this.#tally.scans += 1
    return this.#inner.entries()
  }

  forEach(each: (value: V, key: K, map: ReadonlyMap<K, V>) => void, self?: unknown): void {
    this.#tally.scans += 1
    this.#inner.forEach((value, key) => each.call(self, value, key, this))
  }
}

const person: Author = { kind: "person", id: "p" }
const robot: Author = { kind: "agent", id: "a", run: "cost" }
const slides = limits.slides - 1
const perSlide = 100

const line = (start: string, end: string) => (ids: Readonly<Record<string, NodeId>>) => ({
  box: spot(0, 0, 10, 10),
  geometry: {
    kind: "line" as const,
    start: { node: ids[start]!, site: "r" as const },
    end: { node: ids[end]!, site: "l" as const },
    route: "straight" as const,
    arrows: ["none", "arrow"] as const,
  },
})

function slideOf(at: number): TreeSlide {
  const p = `s${at}`
  const children: TreeNode[] = [
    { type: "shape", name: `${p}-title`, props: { box: spot(80, 60, 1200, 80), text: words(`Slide ${at} headline`) } },
    { type: "shape", name: `${p}-foot`, props: { box: spot(80, 1000, 600, 40), text: words("Source: analysis") } },
  ]
  for (let k = 0; k < 4; k += 1)
    children.push({
      type: "shape",
      name: `${p}-box${k}`,
      props: { box: spot(120 + k * 420, 760, 300, 140), geometry: { kind: "rect" }, text: words(`Step ${k + 1}`) },
    })
  for (let k = 0; k < 3; k += 1)
    children.push({ type: "shape", name: `${p}-line${k}`, props: line(`${p}-box${k}`, `${p}-box${k + 1}`) })
  const cards: TreeNode[] = []
  for (let card = 0; children.length + 4 + cards.length * 3 + 3 <= perSlide; card += 1)
    cards.push({
      type: "frame",
      name: `${p}-card${card}`,
      props: {
        box: spot(0, 0, 260, 200),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 8, padding: { t: 16, r: 16, b: 16, l: 16 }, align: "top-left" },
      },
      children: [
        {
          type: "shape",
          name: `${p}-card${card}-head`,
          props: { sizing: { w: "fill", h: "hug" }, text: words("42%") },
        },
        {
          type: "shape",
          name: `${p}-card${card}-body`,
          props: { sizing: { w: "fill", h: "hug" }, text: words("chose it") },
        },
      ],
    })
  children.push({
    type: "frame",
    name: `${p}-row`,
    props: {
      box: spot(80, 260, 1600, 220),
      layout: { mode: "row", gap: 16, padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    children: cards,
  })
  children.push({ type: "shape", name: `${p}-into-card`, props: line(`${p}-box3`, `${p}-card0-head`) })
  if (at > 0) children.push({ type: "shape", name: `${p}-to-before`, props: line(`${p}-box0`, `s${at - 1}-box1`) })
  return { name: `Slide ${at}`, children }
}

function ok<T extends object>(result: T, what: string): Exclude<T, { readonly refused: unknown }> {
  if ("refused" in result) throw new Error(`${what}: ${JSON.stringify(result)}`)
  return result as Exclude<T, { readonly refused: unknown }>
}

const by = (once: string) => ({ author: person, once, measure, starts })

function warmDeck() {
  const grown = doomFromTree({
    theme: plainTheme,
    name: "Cost",
    slides: Array.from({ length: slides }, (_, at) => slideOf(at)),
  })
  const id = (key: string) => grown.ids[key]!
  const tally: Tally = { scans: 0, read: new Set() }
  const plain = grown.doom
  const counted: Doom = {
    ...plain,
    nodes: new CountingMap(plain.nodes, tally),
    revs: new CountingMap(plain.revs, tally),
    children: new CountingMap(plain.children, tally),
  }
  countsOf(counted)
  const warm = ok(land(counted, [{ node: id("s40-box2"), prop: "parent", value: null }], by("warm")), "warm").after
  return { plain, warm, tally, id }
}

const deck = warmDeck()

type Op = {
  readonly name: string
  readonly setup: (warm: Doom) => () => Doom
  readonly shows: (after: Doom) => boolean
}

const ops: readonly Op[] = [
  {
    name: "a person's move",
    setup: (warm) => () =>
      ok(land(warm, [{ node: deck.id("s7-box1"), prop: "box", value: spot(140, 700, 300, 140) }], by("move")), "move")
        .after,
    shows: (after) => propOf(after.nodes.get(deck.id("s7-box1")), "box")?.x === 140,
  },
  {
    name: "a text change",
    setup: (warm) => () =>
      ok(
        land(warm, [{ node: deck.id("s9-title"), prop: "text", value: words("Revenue grew 12%") }], by("text")),
        "text",
      ).after,
    shows: (after) => JSON.stringify(propOf(after.nodes.get(deck.id("s9-title")), "text")).includes("Revenue grew 12%"),
  },
  {
    name: "a delete of a layer with attached lines",
    setup: (warm) => () =>
      ok(land(warm, [{ node: deck.id("s12-box1"), prop: "parent", value: null }], by("delete")), "delete").after,
    shows: (after) => {
      const freed = propOf(after.nodes.get(deck.id("s12-line0")), "geometry")
      return parentOf(after.nodes.get(deck.id("s12-box1"))) === null && freed?.kind === "line" && !("node" in freed.end)
    },
  },
  {
    name: "an undo",
    setup: (warm) => {
      const target = deck.id("s20-box2")
      const landing = ok(
        land(warm, [{ node: target, prop: "box", value: spot(55, 66, 300, 140) }], by("undo-step")),
        "step",
      )
      const step: Landed = { ...landing.edit, rev: landing.after.rev }
      const owned = new Set([step.rev])
      return () =>
        ok(undo(landing.after, { step, before: warm }, { author: person, once: "undo", measure, owned }), "undo").after
    },
    shows: (after) => propOf(after.nodes.get(deck.id("s20-box2")), "box")?.x === 120 + 2 * 420,
  },
  {
    name: "an agent's compiled insert",
    setup: (fold) => {
      const warm = ok(land(fold, [], { ...by("insert-start"), author: robot, phase: "start" }), "start").after
      return () => {
        let minted = 0
        const mint = () => nodeId(`x:${(minted += 1)}`)
        const slide = nodeId("x:1")
        const intents: Intent[] = [
          { op: "insert", kind: "slide" },
          { op: "insert", kind: "text", parent: slide, text: "Agent headline", textStyle: "title" },
          ...Array.from({ length: 9 }, (_, k): Intent => ({
            op: "insert",
            kind: "shape",
            parent: slide,
            text: `Point ${k}`,
            box: { x: 100 + (k % 3) * 560, y: 260 + Math.floor(k / 3) * 240, w: 500, h: 200 },
          })),
        ]
        const compiled = ok(
          compileIntents(warm, intents, { author: robot, once: "insert", mint, placement, starts }),
          "compile",
        )
        return ok(applyEdit(warm, { ...compiled.edit, rev: rev(warm.rev + 1) }), "insert")
      }
    },
    shows: (after) => (after.children.get(nodeId("x:1")) ?? []).length === 10,
  },
]

const readBound = 500

function readsThrough(after: Doom): readonly boolean[] {
  const untouched = deck.id("s30-box2")
  return [after.nodes, after.revs, after.children].map((map) => {
    deck.tally.read.clear()
    map.get(untouched)
    return deck.tally.read.has(untouched)
  })
}

describe(`an edit on a ${deck.plain.nodes.size}-layer deck`, () => {
  it("holds thousands of layers with lines inside slides, into frames and across slides", () => {
    expect(deck.plain.nodes.size).toBeGreaterThan(4_500)
    expect(deck.plain.nodes.size).toBeGreaterThan(readBound * 9)
  })

  it.each(ops)("$name never walks the whole deck", ({ setup, shows }) => {
    const run = setup(deck.warm)
    deck.tally.scans = 0
    deck.tally.read.clear()
    const after = run()
    expect(shows(after)).toBe(true)
    expect(deck.tally.scans).toBe(0)
    expect(deck.tally.read.size).toBeLessThanOrEqual(readBound)
    expect(readsThrough(after)).toEqual([true, true, true])
  })
})
