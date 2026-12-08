import { fileURLToPath } from "node:url"
import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { assertJar, jarPath, topics } from "../tooling/specs/check-specs.mjs"
import { dumpTopics } from "./spec-dump.js"
import { edgesBySource, parseDot } from "./spec-graph.js"

const author: doom.Author = { kind: "person", id: "tab-a" }
const writer: doom.Author = { kind: "person", id: "tab-b" }
const agent: doom.Author = { kind: "agent", id: "aira", run: "r1" }
const [deck, row, slide, block, group, cell, sibling] = [
  doom.nodeId("deck:1"),
  doom.nodeId("row:1"),
  doom.nodeId("slide:1"),
  doom.nodeId("calendar:1"),
  doom.nodeId("week:1"),
  doom.nodeId("cell:1"),
  doom.nodeId("other:1"),
] as const
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const measure = doom.measureWith({})
const text = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})

function land(fold: doom.Doom, edit: doom.Edit) {
  const next = doom.applyEdit(fold, { ...edit, rev: doom.rev(fold.rev + 1) })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

it("replays both landing orders of a calendar undo and the second tab's text edit and detach", async () => {
  assertJar(jarPath())
  const spec = topics(fileURLToPath(new URL("..", import.meta.url))).find(
    (topic: { name: string }) => topic.name === "block-undo",
  )
  if (spec === undefined) throw new Error("no block-undo model")
  const [dumped] = await dumpTopics([spec])
  if (dumped === undefined) throw new Error("no block-undo graph")
  const graph = parseDot(dumped.graph)
  const edges = edgesBySource(graph)
  const start = [...graph.states].find(([, state]) => state.undo === "pending" && state.edit === "pending")
  if (start === undefined) throw new Error("no pending undo and cell edit")

  const opened = land(doom.emptyDoom, {
    author,
    once: "start",
    writes: [
      { node: deck, prop: "type", value: "deck" },
      { node: row, prop: "type", value: "slideRow" },
      { node: row, prop: "parent", value: at(deck) },
      { node: slide, prop: "type", value: "slide" },
      { node: slide, prop: "parent", value: at(row) },
    ],
  })
  const before = land(opened, { author: agent, once: "run-start", phase: "start", writes: [] })
  const step: doom.Landed = {
    author,
    once: "insert",
    rev: doom.rev(before.rev + 1),
    writes: [
      { node: block, prop: "type", value: "frame" },
      { node: block, prop: "parent", value: at(slide) },
      { node: block, prop: "origin", value: { block: "calendar-heat-map", props: {} } },
      { node: group, prop: "type", value: "frame" },
      { node: group, prop: "parent", value: at(block) },
      { node: cell, prop: "type", value: "shape" },
      { node: cell, prop: "parent", value: at(group) },
      { node: cell, prop: "text", value: text("Before") },
      { node: sibling, prop: "type", value: "shape" },
      { node: sibling, prop: "parent", value: at(group) },
    ],
  }
  const inserted = land(before, step)
  expect([...(inserted.runs.get("r1")?.guarded ?? [])].sort()).toEqual([block, cell, group, sibling].sort())
  const by = { author, once: "undo", measure, owned: new Set<doom.Rev>() }
  const run = [{ ...step, replaced: doom.replacedBy(before, step) }]
  const undo = doom.undo(inserted, { step, before }, by)
  if (doom.isRefusal(undo)) throw new Error(JSON.stringify(undo))
  const compact = undo.edit
  expect(compact.writes).toMatchObject([{ node: block, blockUndo: "discard" }])

  const seen = new Set<string>()
  function replay(name: string, fold: doom.Doom) {
    for (const edge of edges.get(name) ?? []) {
      seen.add(`${edge.from}:${edge.action}:${edge.to}`)
      const next = graph.states.get(edge.to)
      if (next === undefined) throw new Error("missing target state")
      const rev = doom.rev(fold.rev + 1)
      let saved = fold
      if (edge.action === "SyncUndo") {
        const landed = doom.applyEdit(fold, { ...compact, rev })
        if (next.undo === "stale") expect(landed).toMatchObject({ refused: "stale", node: block })
        else {
          if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
          saved = landed
        }
      } else if (edge.action === "SyncCell") {
        const landed = doom.applyEdit(fold, {
          once: "cell-edit",
          author: writer,
          rev,
          writes: [{ node: cell, prop: "text", value: text("Peer edit"), base: step.rev }],
        })
        if (next.edit === "refused") expect(landed).toMatchObject({ refused: "missing", node: cell })
        else {
          if (doom.isRefusal(landed)) throw new Error(JSON.stringify(landed))
          saved = landed
        }
      } else if (edge.action === "RenameCell") {
        const renamed = doom.land(fold, [{ node: cell, prop: "name", value: "Tab B" }], {
          author: writer,
          once: "rename-cell",
          measure,
          starts,
        })
        if (doom.isRefusal(renamed)) throw new Error(JSON.stringify(renamed))
        saved = renamed.after
      } else if (edge.action === "UndoLayers") {
        const rebuilt = doom.undo(fold, { step, before }, by)
        if (doom.isRefusal(rebuilt)) throw new Error(JSON.stringify(rebuilt))
        expect(rebuilt.edit.writes).toMatchObject([{ node: sibling, prop: "parent", value: null }])
        const runUndo = doom.undo(fold, { run }, by)
        if (doom.isRefusal(runUndo)) throw new Error(JSON.stringify(runUndo))
        expect(runUndo.edit.writes).toEqual(rebuilt.edit.writes)
        saved = land(fold, rebuilt.edit)
      } else throw new Error(edge.action)

      expect(doom.onDeck(saved.nodes, block), edge.action).toBe(next.root)
      expect(doom.onDeck(saved.nodes, cell), edge.action).toBe(next.cell)
      expect(doom.propOf(saved.nodes.get(cell), "text")?.chars === "Peer edit", edge.action).toBe(next.changed)
      expect(doom.propOf(saved.nodes.get(cell), "name") === "Tab B", edge.action).toBe(next.detached)
      if (next.root)
        expect(doom.propOf(saved.nodes.get(block), "origin") === undefined, edge.action).toBe(next.detached)
      const untouched = saved.nodes.get(sibling)
      expect(untouched === undefined ? "absent" : doom.parentOf(untouched) === null ? "removed" : "live").toBe(
        next.sibling,
      )
      const guarded = saved.runs.get("r1")?.guarded ?? new Set()
      expect(guarded.has(block), edge.action).toBe(next.guarded)
      for (const id of guarded) expect(saved.nodes.has(id), `${edge.action} guards ${id}`).toBe(true)
      for (const node of saved.nodes.values()) {
        const parent = doom.parentOf(node)
        if (parent != null) expect(saved.nodes.has(parent.id), node.id).toBe(true)
      }
      replay(edge.to, saved)
    }
  }
  replay(start[0], inserted)
  expect(seen.size).toBe(graph.edges.length)
  expect(seen.size).toBeGreaterThanOrEqual(10)
}, 30_000)
