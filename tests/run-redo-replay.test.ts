import { fileURLToPath } from "node:url"
import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { assertJar, jarPath, topics } from "../tooling/specs/check-specs.mjs"
import { dumpTopics } from "./spec-dump.js"
import { edgesBySource, parseDot } from "./spec-graph.js"

const person: doom.Author = { kind: "person", id: "tab-a" }
const offline: doom.Author = { kind: "person", id: "tab-b" }
const claude: doom.Author = { kind: "agent", id: "claude", run: "outside", name: "Claude Code" }
const [deck, row, slide, layerA, layerB] = [
  doom.nodeId("deck:1"),
  doom.nodeId("row:1"),
  doom.nodeId("slide:1"),
  doom.nodeId("a:1"),
  doom.nodeId("b:1"),
] as const
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const measure = doom.measureWith({})
const values: Readonly<Record<string, number>> = { old: 0, run: 10, mine: 70 }

type World = {
  readonly fold: doom.Doom
  readonly log: readonly doom.RunEdit[]
  readonly queued?: doom.Edit
  readonly unsent?: string
}

function land(world: World, edit: doom.Edit): World {
  const landed = { ...edit, rev: doom.rev(world.fold.rev + 1) }
  const next = doom.applyEdit(world.fold, landed)
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return { ...world, fold: next, log: [...world.log, { ...landed, replaced: doom.replacedBy(world.fold, landed) }] }
}

function record(log: readonly doom.RunEdit[]): readonly doom.RunEdit[] {
  const from = log.findLast((edit) => edit.runUndo?.run === "outside" && edit.runUndo.undone === false)?.rev ?? 0
  return log.filter(
    (edit) =>
      (edit.author.run === "outside" || edit.runUndo?.run === "outside") &&
      edit.runUndo?.undone !== true &&
      edit.rev >= from,
  )
}

const by = (author: doom.Author, once: string, undone: boolean, fold: doom.Doom) => ({
  author,
  once,
  measure,
  owned: new Set<doom.Rev>(),
  runUndo: { run: "outside", undone },
  readBase: fold.rev,
})

function redoing(world: World, author: doom.Author, once: string) {
  const held = world.log.filter((edit) => edit.once !== world.unsent)
  const undo = held.findLast((edit) => edit.runUndo?.run === "outside")
  if (undo?.runUndo?.undone !== true) throw new Error("no undo to redo")
  return doom.redoRun(world.fold, { undo, inserts: [] }, by(author, once, false, world.fold))
}

const xOf = (fold: doom.Doom, node: doom.NodeId) => doom.propOf(fold.nodes.get(node), "box")?.x

it("replays every step of undoing and redoing an outside agent's run through the code", async () => {
  assertJar(jarPath())
  const spec = topics(fileURLToPath(new URL("..", import.meta.url))).find(
    (topic: { name: string }) => topic.name === "run-redo",
  )
  if (spec === undefined) throw new Error("no run-redo model")
  const [dumped] = await dumpTopics([spec])
  if (dumped === undefined) throw new Error("no run-redo graph")
  const graph = parseDot(dumped.graph)
  const edges = edgesBySource(graph)
  const start = [...graph.states].find(([, state]) => state.r === 0 && state.undone === false)
  if (start === undefined) throw new Error("no start state")

  let world: World = { fold: doom.emptyDoom, log: [] }
  world = land(world, {
    author: person,
    once: "start",
    writes: [
      { node: deck, prop: "type", value: "deck" },
      { node: row, prop: "type", value: "slideRow" },
      { node: row, prop: "parent", value: at(deck) },
      { node: slide, prop: "type", value: "slide" },
      { node: slide, prop: "parent", value: at(row) },
      { node: layerA, prop: "type", value: "shape" },
      { node: layerA, prop: "parent", value: at(slide) },
      { node: layerA, prop: "box", value: box(0) },
      { node: layerB, prop: "type", value: "shape" },
      { node: layerB, prop: "parent", value: at(slide) },
      { node: layerB, prop: "box", value: box(0) },
    ],
  })
  world = land(world, {
    author: claude,
    once: "run",
    phase: "start",
    writes: [
      { node: layerA, prop: "box", value: box(10) },
      { node: layerB, prop: "box", value: box(10) },
    ],
  })
  world = land(world, { author: claude, once: "run-stop", phase: "stop", writes: [] })

  const seen = new Set<string>()
  const reached = new Set<string>()
  let onces = 0
  function replay(name: string, from: World) {
    if (reached.has(name)) return
    reached.add(name)
    for (const edge of edges.get(name) ?? []) {
      seen.add(`${edge.from}:${edge.action}:${edge.to}`)
      const next = graph.states.get(edge.to)
      if (next === undefined) throw new Error("missing target state")
      const once = `turn-${String((onces += 1))}`
      let after = from
      if (edge.action === "PersonEdits") {
        after = land(from, { author: person, once, writes: [{ node: layerA, prop: "box", value: box(70) }] })
      } else if (edge.action === "Undo") {
        const undone = doom.undo(from.fold, { run: record(from.log) }, by(person, once, true, from.fold))
        if (doom.isRefusal(undone)) throw new Error(JSON.stringify(undone))
        expect(
          undone.edit.writes.some((write) => write.node === layerA),
          edge.action,
        ).toBe(next.ua)
        after = { ...land(from, undone.edit), unsent: undone.edit.once }
      } else if (edge.action === "AckUndo") {
        expect(from.unsent, edge.action).toBeDefined()
        after = { fold: from.fold, log: from.log, ...(from.queued === undefined ? {} : { queued: from.queued }) }
      } else if (edge.action === "Redo") {
        const redone = redoing(from, person, once)
        if (doom.isRefusal(redone) || "changed" in redone) throw new Error(JSON.stringify(redone))
        after = land(from, redone.edit)
      } else if (edge.action === "RedoRefused") {
        const redone = redoing(from, person, once)
        expect(redone, edge.action).toEqual({ changed: [layerA] })
      } else if (edge.action === "QueueRedo") {
        const redone = redoing(from, offline, once)
        if (doom.isRefusal(redone) || "changed" in redone) throw new Error(JSON.stringify(redone))
        after = { ...from, queued: redone.edit }
      } else if (edge.action === "LandRedo") {
        const queued = from.queued
        if (queued === undefined) throw new Error("nothing queued")
        const landed = doom.applyEdit(from.fold, { ...queued, rev: doom.rev(from.fold.rev + 1) })
        if (next.rq === "stale") expect(landed, edge.action).toMatchObject({ refused: "stale" })
        else after = land(from, queued)
      } else throw new Error(edge.action)

      expect(xOf(after.fold, layerA), `${edge.action} A`).toBe(values[String(next.a)])
      expect(xOf(after.fold, layerB), `${edge.action} B`).toBe(values[String(next.b)])
      expect(after.fold.runs.get("outside")?.undone, edge.action).toBe(next.undone)
      replay(edge.to, after)
    }
  }
  replay(start[0], world)
  expect(seen.size).toBe(graph.edges.length)
  expect(seen.size).toBeGreaterThanOrEqual(20)
}, 60_000)
