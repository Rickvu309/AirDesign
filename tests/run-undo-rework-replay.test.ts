import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, type DoomRemote } from "@airdesign/live"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/run-undo-rework/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide] = [id("r:1"), id("r:2"), id("r:3")] as const
const layers = [1, 2, 3, 4, 5].map((each) => id(`r:${String(10 + each)}`))
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const box = (x: number) => ({ x, y: 0, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...layers.flatMap((layer): doom.Write[] => [
      { node: layer, prop: "type", value: "shape" },
      { node: layer, prop: "parent", value: at(slide) },
      { node: layer, prop: "box", value: box(0) },
    ]),
  ],
}
const numbers = (value: unknown) =>
  (Array.isArray(value) ? value : []).map(Number).sort((first, second) => first - second)

async function replay(route: readonly Edge[]) {
  const remote = memoryDoomRemote(start)
  const gate = { quota: 0 }
  const through: DoomRemote = {
    ...remote,
    async edit(body) {
      if (gate.quota === 0) throw new TypeError("offline")
      gate.quota -= 1
      return remote.edit(body)
    },
  }
  let next = 0
  const opened = await createDoomDeck(through, "run-undo-rework", {
    once: () => `a-${String((next += 1))}`,
    client: "a",
    storage: memoryStorage(),
    pause: () => Promise.resolve(),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  const mine = opened.deck
  let landed = 0
  let pressed = false
  for (const { action } of route) {
    if (action === "AgentWrites") {
      landed += 1
      const edit: doom.Edit = {
        once: `agent-${String(landed)}`,
        author: { kind: "agent", id: "aira", run: "run-1" },
        writes: [{ node: layers[landed - 1]!, prop: "box", value: box(10 * landed) }],
        ...(landed === 1 ? { phase: "start" as const } : {}),
      }
      expect(await remote.edit({ deck: "run-undo-rework", edit })).toMatchObject({ ok: true })
    } else if (action === "Press") {
      await mine.catchUp()
      expect((await mine.undoRun("run-1")).ok).toBe(true)
      pressed = true
    } else if (action === "Send") {
      gate.quota = 1
      await mine.sync()
      gate.quota = 0
    } else throw new Error(`no step for ${action}`)
  }
  const stored = await remote.open({ deck: "run-undo-rework" })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  const fold = stored.fold
  return {
    landed,
    held: layers.flatMap((layer, index) =>
      (doom.propOf(fold.nodes.get(layer), "box")?.x ?? 0) > 0 ? [index + 1] : [],
    ),
    undone: fold.runs.get("run-1")?.undone === true,
    pressed,
    queued: mine.pending().length > 0,
    told: mine.notices().some((notice) => notice.refused === "stale"),
  }
}

it("replays every edge of the run undo rework model through a tab", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "run-undo-rework")
  if (topic === undefined) throw new Error("no run-undo-rework spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initial = [...graph.states].find(([, state]) => state.landed === 0)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const { rev: _rev, base: _base, covers: _covers, tries: _tries, held, ...wanted } = target
      expect(await replay(route), `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`).toEqual({
        ...wanted,
        held: numbers(held),
      })
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 120_000)
