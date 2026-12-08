import fc from "fast-check"
import { expect, it } from "vitest"
import { orderKeyBetween } from "../model/index.js"
import { countsOf, hasDeck, isRefusal, landEdit, leavingRoots, nodeId, returningRoots, rev } from "../index.js"
import type { Counts, LandingFromApplyEdit as Landing } from "../history/index.js"
import type { Landed, Node, NodeId, Refusal, Doom, Write } from "../index.js"
import { create, ids, once, person, place, sampleDeck } from "../testing/sample-deck.js"
import { elementsOnDeck } from "../testing/elements-on-deck.js"

const pool = {
  rows: [ids.row, nodeId("r:1"), nodeId("r:2")],
  slides: [ids.slide, nodeId("p:1"), nodeId("p:2"), nodeId("p:3")],
  frames: [ids.card, ids.side, nodeId("f:1"), nodeId("f:2")],
  shapes: [ids.title, ids.caption, nodeId("q:1"), nodeId("q:2"), nodeId("q:3")],
}
const holders = [...pool.slides, ...pool.frames]

const known = (doom: Doom) => ({ counts: () => countsOf(doom), deck: () => hasDeck(doom) })

const parentOf = (node: Node | undefined) => (node as { parent?: { id: NodeId } | null } | undefined)?.parent

function subtreeOf(doom: Doom, roots: readonly NodeId[]): readonly NodeId[] {
  const reached = [...roots]
  for (let at = 0; at < reached.length; at += 1)
    for (const node of doom.nodes.values()) if (parentOf(node)?.id === reached[at]) reached.push(node.id)
  return reached
}

function partOf(doom: Doom, writes: readonly Write[], removed: readonly NodeId[], back: readonly NodeId[]): Doom {
  const wanted = new Set<NodeId>(subtreeOf(doom, [...removed, ...back]))
  const queue: NodeId[] = []
  for (const write of writes) {
    queue.push(write.node)
    const value = write.value as { id?: NodeId } | null
    if (write.prop === "parent" && value !== null && value.id !== undefined) queue.push(value.id)
  }
  for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
    const node = doom.nodes.get(at)
    if (node === undefined) continue
    wanted.add(at)
    const parent = parentOf(node)
    if (parent != null && !wanted.has(parent.id)) queue.push(parent.id)
    if (node.type === "slideRow") for (const slide of doom.children.get(at) ?? []) queue.push(slide)
  }
  const nodes = new Map([...wanted].flatMap((id) => (doom.nodes.has(id) ? [[id, doom.nodes.get(id)!] as const] : [])))
  const children = new Map<NodeId, NodeId[]>()
  for (const node of nodes.values()) {
    const parent = parentOf(node)
    if (parent != null) children.set(parent.id, [...(children.get(parent.id) ?? []), node.id])
  }
  for (const [id, list] of children)
    children.set(
      id,
      (doom.children.get(id) ?? []).filter((each) => list.includes(each)),
    )
  for (const [id, node] of nodes) if (node.type === "slideRow" && !children.has(id)) children.set(id, [])
  return {
    nodes,
    revs: new Map([...nodes.keys()].map((id) => [id, doom.revs.get(id) ?? new Map()] as const)),
    children,
    rev: doom.rev,
    onces: new Map(),
    runs: doom.runs,
  }
}

function landOnPart(doom: Doom, landed: Landed, counts: Counts): Landing | Refusal {
  const removed = landed.writes.flatMap((each) => (each.prop === "parent" && each.value === null ? [each.node] : []))
  const back: NodeId[] = []
  for (;;) {
    const part = partOf(doom, landed.writes, removed, back)
    const landing = landEdit(part, landed, { counts: () => counts, deck: () => hasDeck(doom) })
    if (isRefusal(landing)) return landing
    const leaving = [...leavingRoots(part.nodes, landing.doom.nodes, landed.writes)].filter(
      (id) => !removed.includes(id),
    )
    const returning = [...returningRoots(part.nodes, landing.doom.nodes, landed.writes)].filter(
      (id) => !back.includes(id),
    )
    if (leaving.length === 0 && returning.length === 0) return landing
    removed.push(...leaving)
    back.push(...returning)
  }
}

type Move =
  | { readonly kind: "slide"; readonly slide: number; readonly row: number }
  | { readonly kind: "layer"; readonly of: "frames" | "shapes"; readonly at: number; readonly into: number }
  | { readonly kind: "hide"; readonly row: number; readonly hidden: boolean }
  | { readonly kind: "drop"; readonly of: keyof typeof pool; readonly at: number }
  | { readonly kind: "back"; readonly of: keyof typeof pool; readonly at: number; readonly into: number }
  | { readonly kind: "row"; readonly row: number }

const kinds = fc.constantFrom("rows" as const, "slides" as const, "frames" as const, "shapes" as const)

const moves: fc.Arbitrary<Move> = fc.oneof(
  fc.record({ kind: fc.constant("slide" as const), slide: fc.nat(3), row: fc.nat(2) }),
  fc.record({
    kind: fc.constant("layer" as const),
    of: fc.constantFrom("frames" as const, "shapes" as const),
    at: fc.nat(4),
    into: fc.nat(holders.length - 1),
  }),
  fc.record({ kind: fc.constant("hide" as const), row: fc.nat(2), hidden: fc.boolean() }),
  fc.record({ kind: fc.constant("drop" as const), of: kinds, at: fc.nat(4) }),
  fc.record({ kind: fc.constant("back" as const), of: kinds, at: fc.nat(4), into: fc.nat(holders.length - 1) }),
  fc.record({ kind: fc.constant("row" as const), row: fc.nat(2) }),
)

const here = (parent: NodeId) => place(parent, orderKeyBetween(null, null))

function writesOf(doom: Doom, move: Move): readonly Write[] {
  const nodes = doom.nodes
  const found = (id: NodeId) => parentOf(nodes.get(id)) != null
  switch (move.kind) {
    case "row": {
      const id = pool.rows[move.row]!
      return nodes.has(id) ? [{ node: id, prop: "parent", value: null }] : create(id, "slideRow", ids.deck)
    }
    case "slide": {
      const id = pool.slides[move.slide]!
      const row = pool.rows[move.row]!
      return nodes.has(id) ? [{ node: id, prop: "parent", value: here(row) }] : create(id, "slide", row)
    }
    case "layer": {
      const id = pool[move.of][move.at % pool[move.of].length]!
      const holder = holders[move.into]!
      if (!nodes.has(id)) return create(id, move.of === "frames" ? "frame" : "shape", holder)
      return [{ node: id, prop: "parent", value: here(holder) }]
    }
    case "hide": {
      const id = pool.rows[move.row]!
      return nodes.has(id) ? [{ node: id, prop: "hidden", value: move.hidden }] : []
    }
    case "drop": {
      const id = pool[move.of][move.at % pool[move.of].length]!
      return found(id) ? [{ node: id, prop: "parent", value: null }] : []
    }
    case "back": {
      const id = pool[move.of][move.at % pool[move.of].length]!
      const base = doom.revs.get(id)?.get("parent")
      if (!nodes.has(id) || found(id) || base === undefined) return []
      const into =
        move.of === "rows" ? ids.deck : move.of === "slides" ? pool.rows[move.into % 3]! : holders[move.into]!
      return [{ node: id, prop: "parent", value: here(into), base }]
    }
  }
}

it("counts what an edit adds to or takes from the deck, nested layers too, and lands the same on a part of the deck", () => {
  fc.assert(
    fc.property(fc.array(fc.array(moves, { minLength: 1, maxLength: 3 }), { minLength: 1, maxLength: 24 }), (edits) => {
      let doom = sampleDeck()
      for (const each of edits) {
        const writes = each.flatMap((move) => writesOf(doom, move))
        if (writes.length === 0) continue
        const landed: Landed = { once: once(), author: person, writes, rev: rev(doom.rev + 1) }
        const whole = landEdit(doom, landed, known(doom))
        const counts = countsOf(doom)
        const partial = landOnPart(doom, landed, counts)
        if (isRefusal(whole)) {
          expect(isRefusal(partial) ? (partial as Refusal).refused : "landed").toBe(whole.refused)
          continue
        }
        if (isRefusal(partial)) throw new Error(`a part refused what the whole landed: ${JSON.stringify(partial)}`)
        expect(whole.delta.elements).toBe(elementsOnDeck(whole.doom) - elementsOnDeck(doom))
        expect(countsOf(whole.doom).elements).toBe(elementsOnDeck(whole.doom))
        expect(countsOf({ ...whole.doom })).toEqual(countsOf(whole.doom))
        expect(partial.delta).toEqual(whole.delta)
        for (const write of writes) expect(partial.doom.nodes.get(write.node)).toEqual(whole.doom.nodes.get(write.node))
        doom = whole.doom
      }
    }),
    { numRuns: 300 },
  )
})
