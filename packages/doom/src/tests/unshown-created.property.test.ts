import fc from "fast-check"
import { expect, it } from "vitest"
import { onDeck, upFrom } from "../model/doom-walk.js"
import { isRefusal, nodeId, type Doom, type NodeId, type Write } from "../index.js"
import { create, ids, place, sampleDeck, tryLand } from "../testing/sample-deck.js"

type Made = { readonly type: "shape" | "frame"; readonly under: number; readonly removed: boolean }

const made = fc.record({
  type: fc.constantFrom("shape" as const, "frame" as const),
  under: fc.integer({ min: -3, max: 5 }),
  removed: fc.boolean(),
})
const links = fc.array(fc.record({ from: fc.constantFrom(ids.title, ids.caption), to: fc.nat(5) }), { maxLength: 3 })
const moves = fc.array(fc.record({ layer: fc.constantFrom(ids.title, ids.caption), into: fc.nat(5) }), {
  maxLength: 1,
})

function editOf(
  layers: readonly Made[],
  linked: readonly { from: NodeId; to: number }[],
  moved: readonly { layer: NodeId; into: number }[],
) {
  const id = (at: number) => nodeId(`m:${at + 1}`)
  const writes: Write[] = []
  layers.forEach((layer, at) => {
    const earlier = layer.under >= 0 && layer.under < at && layers[layer.under]!.type === "frame"
    const parent = earlier ? id(layer.under) : layer.under === -1 ? ids.card : layer.under === -2 ? null : ids.slide
    writes.push(...create(id(at), layer.type, parent))
  })
  for (const { layer, into } of moved)
    if (into < layers.length && layers[into]!.type === "frame")
      writes.push({ node: layer, prop: "parent", value: place(id(into)) })
  for (const { from, to } of linked) if (to < layers.length) writes.push({ node: from, prop: "link", value: id(to) })
  layers.forEach((layer, at) => {
    if (layer.removed) writes.push({ node: id(at), prop: "parent", value: null })
  })
  return writes
}

const holdsOld = (doom: Doom, id: NodeId, before: Doom): boolean => {
  const root = [...upFrom(doom.nodes, id)].at(-1)!.id
  const tree = [root]
  for (let at = 0; at < tree.length; at += 1) tree.push(...(doom.children.get(tree[at]!) ?? []))
  return tree.some((id) => before.nodes.has(id))
}

it("keeps no layer an edit made unless it is on the deck or in a removed tree that holds a layer that was there before", () => {
  fc.assert(
    fc.property(fc.array(made, { minLength: 1, maxLength: 6 }), links, moves, (layers, linked, moved) => {
      const before = sampleDeck()
      const after = tryLand(before, editOf(layers, linked, moved))
      if (isRefusal(after)) return
      for (const id of after.nodes.keys()) {
        if (before.nodes.has(id)) continue
        expect(onDeck(after.nodes, id) || holdsOld(after, id, before), id).toBe(true)
      }
    }),
  )
})

it("stores no more layers than the deck shows when each edit links a live layer to one it made and left off", () => {
  let doom = sampleDeck()
  for (let round = 0; round < 50; round += 1) {
    const made = nodeId(`z:${round + 1}`)
    const next = tryLand(doom, [
      ...create(made, "shape", null),
      { node: made, prop: "parent", value: null },
      { node: ids.caption, prop: "link", value: made },
    ])
    if (isRefusal(next)) throw new Error(JSON.stringify(next))
    doom = next
  }
  expect(doom.nodes.size).toBe(sampleDeck().nodes.size)
})
