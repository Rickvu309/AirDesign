import * as doom from "@airdesign/doom"
import type { DoomStorage } from "@airdesign/live"
import { deleteDatabase, deviceStorage, installIndexedDb } from "@airdesign/live/testing"
import { afterAll, expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/stored-copy/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type State = NonNullable<ReturnType<ListGraph["states"]["get"]>>
type Edge = ListGraph["edges"][number]
type Tab = { storage: DoomStorage; fold: doom.Doom; saving: boolean }

const id = doom.nodeId
const [deckNode, row, slide, layerX, layerY] = [id("s:1"), id("s:2"), id("s:3"), id("s:4"), id("s:5")] as const
const under = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const person: doom.Author = { kind: "person", id: "tab-b" }

const start = landedOn(doom.emptyDoom, "start", [
  { node: deckNode, prop: "type", value: "deck" },
  { node: row, prop: "type", value: "slideRow" },
  { node: row, prop: "parent", value: under(deckNode) },
  { node: slide, prop: "type", value: "slide" },
  { node: slide, prop: "parent", value: under(row) },
  { node: layerX, prop: "type", value: "frame" },
  { node: layerX, prop: "parent", value: under(slide) },
  { node: layerY, prop: "type", value: "frame" },
  { node: layerY, prop: "parent", value: under(slide) },
])

function landedOn(fold: doom.Doom, once: string, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(fold, { once, author: person, writes, rev: doom.rev(fold.rev + 1) })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

const nameWrites = (kind: string, at: number): readonly doom.Write[] => [
  { node: kind === "x" ? layerX : layerY, prop: "name", value: kind === "x" ? `X ${String(at)}` : "Y" },
]
const onceOf = (kind: string, at: number) => (kind === "x" ? `x-${String(at)}` : "y")
const shownRev = (fold: doom.Doom) => fold.rev - start.rev
const queued = { edit: { once: "y", author: person, writes: nameWrites("y", 0) }, after: [null] }

function caughtUp(fold: doom.Doom, log: readonly string[], to: number): doom.Doom {
  let next = fold
  for (let at = shownRev(fold) + 1; at <= to; at += 1) {
    const kind = log[at - 1]!
    next = landedOn(next, onceOf(kind, at), nameWrites(kind, at))
  }
  return next
}

async function replay(route: readonly { readonly edge: Edge; readonly to: State }[]) {
  installIndexedDb()
  const deck = "stored-copy"
  await deviceStorage(deck).write({ fold: start, queue: [queued] })
  const open = async (): Promise<Tab> => {
    const storage = deviceStorage(deck)
    return { storage, fold: (await storage.read())!.fold!, saving: false }
  }
  const tabs = { A: await open(), B: await open() }
  for (const { edge, to } of route) {
    const name = edge.action.endsWith("A") ? "A" : "B"
    const tab = tabs[name]
    if (edge.action.startsWith("CatchUp")) {
      tab.fold = caughtUp(tab.fold, to.log as readonly string[], Number(name === "A" ? to.a : to.b))
      tab.saving = true
    } else if (edge.action.startsWith("Commit")) {
      const unsent = tab.fold.onces.has("y") ? [] : [queued]
      await tab.storage.write({ fold: tab.fold, ...(name === "B" ? { queue: unsent } : {}) })
      tab.saving = false
    } else if (edge.action.startsWith("Reopen")) tabs[name] = await open()
    else if (!edge.action.endsWith("Lands")) throw new Error(`no step for ${edge.action}`)
  }
  const kept = await deviceStorage(deck).read()
  const editOf = (node: doom.NodeId) => {
    const at = kept!.fold!.nodes.get(node)!.rev - start.rev
    return Math.max(0, at)
  }
  return {
    a: shownRev(tabs.A.fold),
    b: shownRev(tabs.B.fold),
    rev: shownRev(kept!.fold!),
    x: editOf(layerX),
    y: editOf(layerY),
    row: kept!.queue.length > 0,
  }
}

afterAll(deleteDatabase)

it("replays every edge of the stored copy model through the device storage of two tabs", async () => {
  const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "stored-copy")
  if (spec === undefined) throw new Error("no stored-copy spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const first = [...graph.states].find(([, state]) => (state.log as readonly string[]).length === 0)
  if (first === undefined) throw new Error("no start state")
  const paths = new Map<string, { readonly edge: Edge; readonly to: State }[]>([[first[0], []]])
  let checked = 0
  for (const [at, path] of paths)
    for (const edge of graph.edges.filter((each) => each.from === at)) {
      const to = graph.states.get(edge.to)!
      const route = [...path, { edge, to }]
      const trail = `${route.map((each) => each.edge.action).join(" ")} -> ${view.state(to)}`
      const { a, b, rev, x, y, row: unsent } = to
      expect(await replay(route), trail).toEqual({ a, b, rev, x, y, row: unsent })
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 240_000)
