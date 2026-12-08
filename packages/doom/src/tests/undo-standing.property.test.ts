import fc from "fast-check"
import { expect, it } from "vitest"
import { applyEdit } from "../history/apply-edit.js"
import type { Author, Doom, Edit, Landed, Write } from "../model/doom.js"
import { doomFromTree } from "../history/doom-tree.js"
import { onDeck, parentOf, propOf, upFrom } from "../model/doom-walk.js"
import { type NodeId, nodeId, rev } from "../model/ids.js"
import { type RunEdit, replacedBy } from "../history/invert-run.js"
import { orderKeyBetween } from "../model/order-key.js"
import { isRefusal } from "../model/refusal.js"
import { heldFrames } from "../history/standing-layers.js"
import { measure, plainTheme, spot, words } from "../testing/doom-fixtures-art.js"
import { undo } from "../history/undo.js"
import { onTop } from "../history/view-of.js"

const tab: Author = { kind: "person", id: "tab" }
const other: Author = { kind: "person", id: "other" }

const grown = doomFromTree({
  theme: plainTheme,
  name: "Board pack",
  slides: [
    {
      children: [
        { type: "shape", name: "title", props: { role: "title", box: spot(80, 60, 900, 120), text: words("Plan") } },
        { type: "shape", name: "t", props: { box: spot(300, 300, 100, 50) } },
        { type: "shape", name: "u", props: { box: spot(600, 400, 100, 50) } },
        {
          type: "frame",
          name: "j",
          props: { box: spot(100, 100, 400, 200) },
          children: [{ type: "shape", name: "l", props: { box: spot(10, 10, 50, 50) } }],
        },
        {
          type: "frame",
          name: "k",
          props: { box: spot(900, 300, 300, 200) },
          children: [{ type: "frame", name: "m", props: { box: spot(20, 20, 100, 100) } }],
        },
      ],
    },
    { name: "two", children: [{ type: "shape", name: "v", props: { box: spot(80, 60, 200, 100) } }] },
  ],
})

const node = (name: string) => grown.ids[name]!
const [first, second] = grown.slides as [NodeId, NodeId]
const into = (parent: NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const write = (id: NodeId, prop: string, value: unknown): Write => ({ node: id, prop: prop as never, value })
const madeIds = [nodeId("r:0"), nodeId("r:1")] as const
const made = fc.constantFrom(...madeIds)
const layers = ["t", "u", "l", "v", "j", "k", "m"] as const
const frames = ["j", "k", "m"] as const
const turned = (x: number, rotation: number) => ({ ...spot(x, 120, 100, 50), rotation })
const anyFrame = fc.constantFrom(...frames.map(node), ...madeIds)

const oneWrite: fc.Arbitrary<readonly Write[]> = fc.oneof(
  fc
    .tuple(fc.constantFrom(...layers), fc.integer({ min: 0, max: 900 }), fc.constantFrom(0, 90, 270))
    .map(([name, x, rotation]) => [write(node(name), "box", turned(x, rotation))]),
  fc.constantFrom(...layers, "k", "j").map((name) => [write(node(name), "parent", null)]),
  {
    weight: 3,
    arbitrary: fc
      .tuple(fc.constantFrom(...layers), anyFrame)
      .map(([name, frame]) => [write(node(name), "parent", into(frame))]),
  },
  fc.constantFrom(...layers).map((name) => [write(node(name), "parent", into(first))]),
  fc.constantFrom("t", "u", "j").map((name) => [write(node(name), "parent", into(second))]),
  fc.tuple(made, anyFrame).map(([id, frame]) => [write(id, "parent", into(frame))]),
  fc.tuple(made, fc.integer({ min: 0, max: 900 })).map(([id, x]) => [write(id, "box", turned(x, 0))]),
  {
    weight: 3,
    arbitrary: fc
      .tuple(made, fc.constantFrom(first, node("j"), node("k")), fc.constantFrom("shape", "frame", "frame"))
      .map(([id, parent, type]) => [
        write(id, "type", type),
        write(id, "parent", into(parent)),
        write(id, "box", spot(50, 50, 100, 100)),
      ]),
  },
)

const batch = fc.array(oneWrite, { minLength: 1, maxLength: 3 }).map((list) => list.flat())

function land(doom: Doom, by: Author, writes: readonly Write[], at: number): { doom: Doom; edit: Landed } | undefined {
  const edit: Landed = { ...onTop(doom, { once: `o-${String(at)}`, author: by, writes }), rev: rev(doom.rev + 1) }
  const after = applyEdit(doom, edit)
  return isRefusal(after) ? undefined : { doom: after, edit }
}

const created = (edit: Landed) => new Set(edit.writes.flatMap((each) => (each.prop === "type" ? [each.node] : [])))
const cycles = (doom: Doom) => [...doom.nodes.keys()].some((id) => [...upFrom(doom.nodes, id)].length > doom.nodes.size)

it("never takes a layer off the deck that the step neither made nor brought, nor moves a layer it leaves in place", () => {
  const seen = { undone: 0, peers: 0 }
  fc.assert(
    fc.property(batch, fc.array(batch, { maxLength: 2 }), (step, peers) => {
      const stepped = land(grown.doom, tab, step, 0)
      if (stepped === undefined) return
      let now = stepped.doom
      peers.forEach((writes, at) => {
        const next = land(now, other, writes, at + 1)
        if (next !== undefined) now = next.doom
      })
      const turnedBack = undo(
        now,
        { step: stepped.edit, before: grown.doom },
        { author: tab, once: "undo", measure, owned: new Set() },
      )
      if (isRefusal(turnedBack)) {
        expect(["last-slide", "limit"]).toContain(turnedBack.refused)
        return
      }
      const after = applyEdit(now, { ...(turnedBack.edit as Edit), rev: rev(now.rev + 1) })
      if (isRefusal(after)) throw new Error(`the undo refuses its own writes: ${JSON.stringify(after)}`)
      seen.undone += 1
      if (now !== stepped.doom) seen.peers += 1
      expect(cycles(after)).toBe(false)
      const madeHere = created(stepped.edit)
      for (const id of now.nodes.keys()) {
        if (!onDeck(now.nodes, id) || madeHere.has(id)) continue
        if (grown.doom.nodes.has(id) && !onDeck(grown.doom.nodes, id)) continue
        expect(onDeck(after.nodes, id), `${id} left the deck`).toBe(true)
      }
      for (const id of now.nodes.keys()) {
        const here = parentOf(now.nodes.get(id))?.id
        const measuredThere = here === parentOf(grown.doom.nodes.get(id))?.id
        if (measuredThere || parentOf(after.nodes.get(id))?.id !== here) continue
        const box = propOf(now.nodes.get(id), "box")
        const left = propOf(after.nodes.get(id), "box")
        expect({ x: left?.x, y: left?.y }, `${id} moved in the frame it stays in`).toEqual({ x: box?.x, y: box?.y })
      }
    }),
    { numRuns: 400 },
  )
  expect(seen.undone).toBeGreaterThan(0)
  expect(seen.peers).toBeGreaterThan(0)
})

it("redoes every undo it lands, and the redo lands its own writes", () => {
  const seen = { redone: 0, deleted: 0 }
  fc.assert(
    fc.property(batch, fc.array(batch, { maxLength: 2 }), (step, peers) => {
      const stepped = land(grown.doom, tab, step, 0)
      if (stepped === undefined) return
      let now = stepped.doom
      peers.forEach((writes, at) => {
        const next = land(now, other, writes, at + 1)
        if (next !== undefined) now = next.doom
      })
      const by = { author: tab, measure, owned: new Set<ReturnType<typeof rev>>() }
      const turnedBack = undo(now, { step: stepped.edit, before: grown.doom }, { ...by, once: "undo" })
      if (isRefusal(turnedBack) || turnedBack.edit.writes.length === 0) return
      const undoEdit: Landed = { ...(turnedBack.edit as Edit), rev: rev(now.rev + 1) }
      const undone = applyEdit(now, undoEdit)
      if (isRefusal(undone)) return
      const redo = undo(undone, { step: undoEdit, before: now }, { ...by, once: "redo" })
      if (isRefusal(redo)) {
        expect(["last-slide", "limit"]).toContain(redo.refused)
        return
      }
      const after = applyEdit(undone, { ...(redo.edit as Edit), rev: rev(undone.rev + 1) })
      if (isRefusal(after)) throw new Error(`the redo refuses its own writes: ${JSON.stringify(after)}`)
      seen.redone += 1
      if (redo.edit.writes.some((each) => each.prop === "parent" && each.value === null)) seen.deleted += 1
    }),
    { numRuns: 400 },
  )
  expect(seen.redone).toBeGreaterThan(0)
  expect(seen.deleted).toBeGreaterThan(0)
})

const aira: Author = { kind: "agent", id: "aira", run: "a" }

it("tells the truth about a run's undo: what it says it kept stays, what it says it left stays put", () => {
  const seen = { kept: 0, left: 0 }
  fc.assert(
    fc.property(fc.array(batch, { minLength: 1, maxLength: 3 }), fc.array(batch, { maxLength: 2 }), (runs, peers) => {
      let now = grown.doom
      let started: Doom | undefined
      const log: RunEdit[] = []
      runs.forEach((writes, at) => {
        const edit: Landed = {
          once: `a-${String(at)}`,
          author: aira,
          writes,
          ...(started === undefined ? { phase: "start" as const } : {}),
          rev: rev(now.rev + 1),
        }
        const after = applyEdit(now, edit)
        if (isRefusal(after)) return
        started ??= now
        log.push({ ...edit, replaced: replacedBy(now, edit) })
        now = after
      })
      if (log.length === 0) return
      peers.forEach((writes, at) => {
        const next = land(now, other, writes, at + 10)
        if (next !== undefined) now = next.doom
      })
      const madeByRun = new Set(log.flatMap((edit) => [...created(edit)]))
      const runRevs = new Set(log.map((edit) => edit.rev))
      const turnedBack = undo(
        now,
        { run: log, started },
        { author: tab, once: "undo-run", measure, owned: new Set(), runUndo: { run: "a", undone: true } },
      )
      if (isRefusal(turnedBack)) {
        expect(["last-slide", "limit"]).toContain(turnedBack.refused)
        return
      }
      const after = applyEdit(now, { ...(turnedBack.edit as Edit), rev: rev(now.rev + 1) })
      if (isRefusal(after)) throw new Error(`the run undo refuses its own writes: ${JSON.stringify(after)}`)
      for (const id of turnedBack.kept) {
        if (onDeck(now.nodes, id)) expect(onDeck(after.nodes, id), `${id} said kept`).toBe(true)
        expect(
          turnedBack.edit.writes.some((each) => each.node === id && each.prop === "parent" && each.value === null),
        ).toBe(false)
        seen.kept += 1
      }
      for (const id of turnedBack.left) {
        expect(parentOf(after.nodes.get(id))?.id, `${id} said left`).toBe(parentOf(now.nodes.get(id))?.id)
        seen.left += 1
      }
      for (const id of madeByRun) {
        const peerWrote = [...(now.revs.get(id)?.values() ?? [])].some((at) => at > log[0]!.rev && !runRevs.has(at))
        if (peerWrote && onDeck(now.nodes, id)) expect(onDeck(after.nodes, id), `${id} a peer touched`).toBe(true)
      }
    }),
    { numRuns: 300 },
  )
  expect(seen.kept).toBeGreaterThan(0)
})

function heldByFullScan(
  now: Doom,
  writes: readonly Write[],
  moves: ReadonlyMap<NodeId, NodeId>,
  lands: ReadonlySet<NodeId>,
  since: number,
): ReadonlySet<NodeId> {
  const written = new Set(writes.flatMap((each) => (each.prop === "parent" ? [each.node] : [])))
  const staying = [
    ...[...moves.keys()].filter((id) => !lands.has(id)),
    ...[...now.nodes.keys()].filter((id) => !written.has(id) && (now.revs.get(id)?.get("parent") ?? 0) > since),
  ]
  const held = new Set<NodeId>()
  for (const id of staying) {
    let at: { readonly id: NodeId } | null | undefined = parentOf(now.nodes.get(id))
    for (let hops = 0; at != null && hops <= now.nodes.size; hops += 1) {
      held.add(at.id)
      at = lands.has(at.id) ? { id: moves.get(at.id)! } : parentOf(now.nodes.get(at.id))
    }
  }
  return held
}

it("holds back the same frames as a scan of every layer would", () => {
  const seen = { held: 0, free: 0 }
  const named = [...[...layers, "title"].map(node), ...madeIds, first, second]
  const undoWrite = fc.oneof(
    fc.constantFrom(...named).map((id) => write(id, "parent", null)),
    fc.tuple(fc.constantFrom(...named), anyFrame, fc.boolean()).map(([id, frame, landing]) => ({
      write: write(id, "parent", into(frame)),
      landing,
    })),
  )
  fc.assert(
    fc.property(
      fc.array(batch, { minLength: 1, maxLength: 4 }),
      fc.array(undoWrite, { maxLength: 6 }),
      fc.nat(),
      (history, picked, back) => {
        let now = grown.doom
        history.forEach((writes, at) => {
          const next = land(now, at % 2 === 0 ? tab : other, writes, at)
          if (next !== undefined) now = next.doom
        })
        const writes = picked.map((each) => ("write" in each ? each.write : each))
        const moves = new Map(
          picked.flatMap((each) =>
            "write" in each ? [[each.write.node, (each.write.value as { id: NodeId }).id]] : [],
          ),
        )
        const lands = new Set(
          picked.flatMap((each) =>
            "write" in each && each.landing && moves.has(each.write.node) ? [each.write.node] : [],
          ),
        )
        const since = rev(back % (now.rev + 1))
        const full = heldByFullScan(now, writes, moves, lands, since)
        const held = heldFrames(now, writes, moves, lands, since)
        for (const each of writes) {
          if (each.prop !== "parent" || each.value !== null) continue
          expect(held.has(each.node), `${each.node} held`).toBe(full.has(each.node))
          seen[full.has(each.node) ? "held" : "free"] += 1
        }
      },
    ),
    { numRuns: 400 },
  )
  expect(seen.held).toBeGreaterThan(0)
  expect(seen.free).toBeGreaterThan(0)
})
