import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { starts, testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { expect, it } from "vitest"
import type { Sql } from "../platform/pool.js"
import { readRunRecord } from "./doom-run-record.js"

const run = "run-1"
const agent: doom.Author = { kind: "agent", id: "aira", run }
const person: doom.Author = { kind: "person", id: "peer" }
const box = (x: number) => ({ x, y: 100, w: 200, h: 100, rotation: 0, flipH: false, flipV: false })
const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] })
const slide = grown.slides[0]!
const measure = doom.measureWith({})

const inserted = (at: number, children: number): readonly doom.Write[] => {
  const root = doom.nodeId(`r:${String(at)}`)
  return [
    { node: root, prop: "type", value: "frame" },
    { node: root, prop: "parent", value: { id: slide, at: doom.orderKeyBetween(null, null) } },
    { node: root, prop: "box", value: box(at * 300) },
    { node: root, prop: "origin", value: { block: "kpi", props: {} } },
    ...Array.from({ length: children }, (_, index): doom.Write[] => {
      const child = doom.nodeId(`c:${String(at)}${String(index)}`)
      return [
        { node: child, prop: "type", value: "shape" },
        { node: child, prop: "parent", value: { id: root, at: doom.orderKeyBetween(null, null) } },
        { node: child, prop: "box", value: box(index * 10) },
        { node: child, prop: "name", value: `Part ${String(index)}` },
      ]
    }).flat(),
  ]
}

it("keeps in a compact run record every write run undo reads, so the run undoes the same as from the whole record", async () => {
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.integer({ min: 1, max: 3 }), { minLength: 1, maxLength: 3 }),
      fc.array(fc.record({ block: fc.nat(2), child: fc.nat(2), name: fc.constantFrom("Peer", "Kept") }), {
        maxLength: 3,
      }),
      async (blocks, peers) => {
        let fold = grown.doom
        const rows: { rev: number; edit: doom.Edit; replaced: readonly doom.Replaced[]; expired: boolean }[] = []
        blocks.forEach((children, at) => {
          const edit: doom.Edit = {
            once: `a-${String(at)}`,
            author: agent,
            writes: inserted(at, children),
            ...(at === 0 ? { phase: "start" as const } : {}),
          }
          const landed = { ...edit, rev: doom.rev(fold.rev + 1) }
          const after = doom.applyEdit(fold, landed)
          if (doom.isRefusal(after)) throw new Error(JSON.stringify(after))
          rows.push({ rev: landed.rev, edit, replaced: doom.replacedBy(fold, landed), expired: false })
          fold = after
        })
        peers.forEach((peer, at) => {
          const node = doom.nodeId(`c:${String(peer.block)}${String(peer.child)}`)
          if (!fold.nodes.has(node)) return
          const landing = doom.land(fold, [{ node, prop: "name", value: peer.name }], {
            author: person,
            once: `p-${String(at)}`,
            measure,
            starts,
          })
          if (!doom.isRefusal(landing)) fold = landing.after
        })
        const db = { query: async () => ({ rows }) } as unknown as Sql
        const record = await readRunRecord(db, "deck" as DeckId, run)
        if (!record.ok) throw new Error(JSON.stringify(record))
        const compact = record.edits.map((edit, at) => ({ ...edit, replaced: record.replaced[at]! }))
        const whole = rows.map((row, at) => ({ ...row.edit, rev: doom.rev(row.rev), replaced: record.replaced[at]! }))
        const by: doom.UndoBy = {
          author: person,
          once: "undo-run",
          measure,
          owned: new Set(),
          runUndo: { run, undone: true },
        }
        expect(doom.undo(fold, { run: compact, started: grown.doom }, by)).toEqual(
          doom.undo(fold, { run: whole, started: grown.doom }, by),
        )
      },
    ),
    { numRuns: 150 },
  )
})
