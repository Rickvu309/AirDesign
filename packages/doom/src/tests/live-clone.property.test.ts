import fc from "fast-check"
import { expect, it } from "vitest"

import {
  applyEdit,
  childrenOf,
  emptyDoom,
  imageAssets,
  isRefusal,
  liveClone,
  measureWith,
  parentOf,
  resolveSlide,
  rev,
  slideClone,
  slidesOf,
  type Doom,
  type NodeId,
} from "../index.js"
import { deckNode } from "../model/doom-walk.js"
import { richDeck } from "../testing/rich-deck.js"
import { tryLand } from "../testing/sample-deck.js"

const measure = measureWith({})

function reachable(doom: Doom): ReadonlySet<NodeId> {
  const seen = new Set<NodeId>()
  const walk = (id: NodeId): void => {
    seen.add(id)
    for (const child of childrenOf(doom, id)) walk(child.id)
  }
  const deck = deckNode(doom)
  if (deck !== undefined) walk(deck.id)
  return seen
}

function deleting(source: Doom, picks: readonly number[]): Doom {
  let doom = source
  for (const pick of picks) {
    const ids = [...reachable(doom)].filter((id) => doom.nodes.get(id)?.type !== "deck")
    const id = ids[pick % ids.length]
    if (id === undefined) continue
    const landed = tryLand(doom, [{ node: id, prop: "parent", value: null }])
    if (!isRefusal(landed)) doom = landed
  }
  return doom
}

function cloned(source: Doom): Doom {
  const edit = liveClone(source)
  const landed = applyEdit(emptyDoom, { ...edit, rev: rev(1) })
  if (isRefusal(landed)) throw new Error(`the clone was refused: ${JSON.stringify(landed)}`)
  return landed
}

it("clones only the live tree, at rev 1 with no runs, and paints every slide the same", () => {
  fc.assert(
    fc.property(fc.array(fc.nat(), { maxLength: 6 }), (picks) => {
      const source = deleting(richDeck(), picks)
      const clone = cloned(source)
      expect(clone.rev).toBe(1)
      expect(clone.runs.size).toBe(0)
      expect([...clone.nodes.values()].filter((node) => parentOf(node) === null)).toEqual([])
      expect(new Set(clone.nodes.keys())).toEqual(reachable(source))
      expect(reachable(clone)).toEqual(reachable(source))
      expect(slidesOf(clone).map((slide) => slide.id)).toEqual(slidesOf(source).map((slide) => slide.id))
      for (const slide of slidesOf(source))
        expect(resolveSlide(clone, slide.id, measure)).toEqual(resolveSlide(source, slide.id, measure))
    }),
    { numRuns: 60 },
  )
})

it("drops the source's runs and tombstones from a deck an agent was working on", () => {
  const source = deleting(richDeck(), [0, 3])
  expect(source.runs.size).toBeGreaterThan(0)
  expect([...source.nodes.values()].some((node) => parentOf(node) === null)).toBe(true)
  const edit = liveClone(source)
  expect(edit.author).toEqual({ kind: "person", id: "airdesign" })
  expect(edit.writes.some((write) => write.prop === "parent" && write.value === null)).toBe(false)
  expect(cloned(source).runs.size).toBe(0)
})

it("clones one slide with its deck and row for a preview that paints like the source", () => {
  const source = deleting(richDeck(), [5])
  const [first] = slidesOf(source)
  if (first === undefined) throw new Error("no slide")
  const landed = applyEdit(emptyDoom, { ...slideClone(source, first.id), rev: rev(1) })
  if (isRefusal(landed)) throw new Error(JSON.stringify(landed))
  expect(slidesOf(landed).map((slide) => slide.id)).toEqual([first.id])
  expect(resolveSlide(landed, first.id, measure)).toEqual(resolveSlide(source, first.id, measure))
})

it("names the images the live tree paints and none a deleted layer held", () => {
  const imageFill = (asset: string) => [{ kind: "image", asset, fit: "fill" }]
  const kept = "a".repeat(64)
  const stroked = "b".repeat(64)
  const deleted = "c".repeat(64)
  const source = deleting(richDeck(), [])
  const ids = [...reachable(source)].filter((id) => source.nodes.get(id)?.type === "shape")
  const [first, second, third] = ids
  if (first === undefined || second === undefined || third === undefined) throw new Error("shapes")
  const painted = tryLand(source, [
    { node: first, prop: "fills", value: imageFill(kept) },
    { node: second, prop: "strokes", value: imageFill(stroked) },
    { node: third, prop: "fills", value: imageFill(deleted) },
  ])
  if (isRefusal(painted)) throw new Error(JSON.stringify(painted))
  const gone = tryLand(painted, [{ node: third, prop: "parent", value: null }])
  if (isRefusal(gone)) throw new Error(JSON.stringify(gone))
  expect(imageAssets(cloned(gone))).toEqual(new Set([kept, stroked]))
})
