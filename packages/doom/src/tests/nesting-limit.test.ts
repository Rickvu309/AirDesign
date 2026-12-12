import { describe, expect, it } from "vitest"

import { applyEdit, doomFromTree } from "../history/index.js"
import { type Author, type Doom, type NodeId, foldToJson, isRefusal, limits, readFold, rev } from "../model/index.js"
import { compileIntent } from "../intents/index.js"
import { minter } from "../testing/agent-fixtures.js"
import { plainTheme } from "../testing/doom-fixtures-art.js"
import { placement } from "../testing/placement-rules.js"
import { starts } from "../testing/start-rules.js"

const person: Author = { kind: "person", id: "tab" }
const box = { x: 0, y: 0, w: 400, h: 60, rotation: 0, flipH: false, flipV: false }

const grown = doomFromTree({
  theme: plainTheme,
  slides: [{ children: [{ type: "shape", name: "leaf", props: { box } }] }],
})
const slide = grown.slides[0]!
const leaf = grown.ids.leaf!

const edited = (fold: Doom, writes: readonly object[]) =>
  applyEdit(fold, {
    once: `w${String(fold.rev)}`,
    author: person,
    writes: writes.map((write) => ({ ...write, base: fold.rev })) as never,
    rev: rev(fold.rev + 1),
  })

const frame = (node: string, parent: NodeId) => [
  { node, prop: "type", value: "frame" },
  { node, prop: "parent", value: { id: parent, at: "a0" } },
  { node, prop: "box", value: box },
]

function chained(fold: Doom, from: number, count: number, top: NodeId): Doom | ReturnType<typeof edited> {
  let at: Doom | ReturnType<typeof edited> = fold
  let holder = top
  for (let made = from; made < from + count && !isRefusal(at); made += 1) {
    at = edited(at as Doom, frame(`f:${String(made)}`, holder))
    holder = `f:${String(made)}` as NodeId
  }
  return at
}

function plantedDeep(depth: number): Doom {
  const json = foldToJson(grown.doom) as { nodes: Record<string, Record<string, unknown>> }
  let holder: string = slide
  for (let at = 0; at < depth; at += 1) {
    const id = `d:${String(at)}`
    json.nodes[id] = { id, rev: 1, type: "frame", parent: { id: holder, at: "a0" }, box }
    holder = id
  }
  json.nodes[leaf]!.parent = { id: holder, at: "a0" }
  return readFold(json)!
}

describe("how deep a layer sits", () => {
  it(`refuses a write that puts a layer past ${String(limits.depth)} frames deep, naming the depth and the limit`, () => {
    const full = chained(grown.doom, 0, limits.depth, slide)
    expect(isRefusal(full)).toBe(false)
    const deeper = edited(full as Doom, frame("f:999", `f:${String(limits.depth - 1)}` as NodeId))
    expect(deeper).toMatchObject({
      refused: "limit",
      node: "f:999",
      prop: "parent",
      expect: { code: "layer-depth", max: limits.depth, has: limits.depth + 1 },
    })
  })

  it("refuses moving a frame whose layers would then sit too deep", () => {
    const two = chained(chained(grown.doom, 0, 20, slide) as Doom, 100, 20, slide) as Doom
    expect(isRefusal(two)).toBe(false)
    const moved = edited(two, [{ node: "f:100", prop: "parent", value: { id: "f:19", at: "a1" } }])
    expect(moved).toMatchObject({ refused: "limit", expect: { code: "layer-depth", has: 40 } })
  })

  const chainOf = (count: number) =>
    Array.from({ length: count }, (_, at) => [
      { node: `c:${String(at)}`, prop: "type", value: "frame" },
      { node: `c:${String(at)}`, prop: "parent", value: { id: at === 0 ? slide : `c:${String(at - 1)}`, at: "a0" } },
    ])

  it("refuses an edit nesting thousands of new frames for its depth before it lands a single write", () => {
    const made = chainOf(8_000)
    const types = made.map(([type]) => type!)
    const downward = made.map(([, parent]) => parent!)
    const refused = { refused: "limit", prop: "parent", expect: { code: "layer-depth", max: limits.depth, has: 8_000 } }
    expect(edited(grown.doom, made.flat())).toMatchObject({ ...refused, node: "c:0" })
    expect(edited(grown.doom, [...types, ...downward.toReversed()])).toMatchObject({ ...refused, node: "c:7999" })
    const stale = { node: leaf, prop: "box", value: { ...box, x: 9 }, base: rev(grown.doom.rev - 1) }
    const dated = applyEdit(grown.doom, {
      once: "dated",
      author: person,
      writes: [
        ...chainOf(40)
          .flat()
          .map((write) => ({ ...write, base: grown.doom.rev })),
        stale,
      ] as never,
      rev: rev(grown.doom.rev + 1),
    })
    expect(dated).toMatchObject({ ...refused, node: "c:0", expect: { ...refused.expect, has: 40 } })
  })

  it("judges depth on the tree an edit lands, so a frame nested deep and lifted out in the same edit lands", () => {
    const lifted = [...chainOf(60).flat(), { node: "c:30", prop: "parent", value: { id: slide, at: "a1" } }]
    expect(isRefusal(edited(grown.doom, lifted))).toBe(false)
    const looped = edited(grown.doom, [
      ...chainOf(60).flat(),
      { node: "c:0", prop: "parent", value: { id: "c:59", at: "a0" } },
    ])
    expect(looped).toMatchObject({ refused: "cycle", node: "c:0" })
  })

  it("keeps a deck already nested deeper open, and lets it be edited and flattened, never deepened", () => {
    const old = plantedDeep(4_800)
    expect(isRefusal(edited(old, [{ node: leaf, prop: "box", value: { ...box, x: 9 } }]))).toBe(false)
    expect(isRefusal(edited(old, [{ node: leaf, prop: "parent", value: { id: "d:2000", at: "a1" } }]))).toBe(false)
    expect(isRefusal(edited(old, [{ node: leaf, prop: "parent", value: { id: slide, at: "a1" } }]))).toBe(false)
    expect(isRefusal(edited(old, [{ node: "d:4000", prop: "parent", value: { id: slide, at: "a1" } }]))).toBe(false)
    expect(edited(old, frame("d:9999", "d:4799" as NodeId))).toMatchObject({
      refused: "limit",
      expect: { code: "layer-depth", max: limits.depth, has: 4_801 },
    })
  })

  it("refuses an agent's copy of a frame an older build nested too deep before it lands a single layer", () => {
    const old = plantedDeep(4_800)
    const copied = compileIntent(old, { op: "copy", targets: ["d:2400" as NodeId] }, minter(), placement, starts, {
      read: old,
    })
    expect(copied).toMatchObject({
      refused: "limit",
      node: "d:2400",
      expect: { code: "layer-depth", max: limits.depth, has: 4_801 },
    })
    expect(
      isRefusal(compileIntent(old, { op: "copy", targets: [leaf] }, minter(), placement, starts, { read: old })),
    ).toBe(true)
  })
})
