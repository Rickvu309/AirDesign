import * as doom from "@airdesign/doom"
import { type DoomRemote, createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck } from "@airdesign/live"
import { testTheme } from "@airdesign/doom/testing"
import { deleteDatabase, installIndexedDb } from "@airdesign/live/testing"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/undo-reload/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("r:1"), id("r:2"), id("r:3"), id("r:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: testTheme },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: at(slide) },
  ],
}
const names = [undefined, "Mine", "Theirs"]

async function replay(route: readonly Edge[]) {
  installIndexedDb()
  const remote = memoryDoomRemote(start)
  const gate = { quota: 0 }
  let serial = 0
  const page = (dead: { gone: boolean }, unread = false): DoomRemote => ({
    ...remote,
    async edit(body) {
      if (dead.gone || gate.quota === 0) throw new TypeError("offline")
      gate.quota -= 1
      return remote.edit(body)
    },
    async since(body, signal) {
      if (dead.gone || (unread && body.rev === 0)) throw new TypeError("offline")
      return remote.since(body, signal)
    },
  })
  const join = async (client: string, how: "create" | "open", wire: DoomRemote, device = false) => {
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "undo-reload", {
      once: () => `${client}-${String((serial += 1))}`,
      client,
      ...(device ? {} : { storage: memoryStorage() }),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const other = await join("b", "create", remote)
  let dead = { gone: false }
  let person = await join("a", "open", page(dead), true)
  const writers = new Map<string, number>()
  const renamed = person.push([{ node: card, prop: "name", value: "Mine" }])
  if (renamed.ok && "once" in renamed) writers.set(renamed.once, 1)
  let pressed = false
  let reloads = 0
  let changed = false

  for (const { action } of route) {
    if (action === "Undo") {
      const turned = person.undo()
      expect(turned.ok).toBe(true)
      if (turned.ok) writers.set(turned.once, 3)
      pressed = true
    } else if (action === "OtherRenames") {
      await other.catchUp()
      const pushed = other.push([{ node: card, prop: "name", value: "Theirs" }])
      if (pushed.ok && "once" in pushed) writers.set(pushed.once, 2)
      expect(await other.sync()).toEqual({ ok: true })
      changed = true
    } else if (action === "Reload" || action === "ReloadUnread") {
      await person.saved()
      dead.gone = true
      dead = { gone: false }
      person = await join("a", "open", page(dead, action === "ReloadUnread"), true)
      reloads += 1
    } else if (action === "SendRename" || action === "SendUndo") {
      gate.quota = 1
      await person.sync()
      gate.quota = 0
    } else throw new Error(`no step for ${action}`)
  }

  await person.saved()
  dead.gone = true
  await deleteDatabase()
  const stored = await remote.open({ deck: person.deck })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  const rev = stored.fold.revs.get(card)?.get("name")
  const once = [...stored.fold.onces].find(([, each]) => each === rev)?.[0]
  return {
    name: names.indexOf(doom.propOf(stored.fold.nodes.get(card), "name")),
    by: rev === undefined ? 0 : once === undefined ? -1 : (writers.get(once) ?? -1),
    queue: person.pending().length,
    pressed,
    reloads,
    other: changed,
    told: person.notices().length > 0,
  }
}

it("replays every edge of the undo reload model through a page that reloads and another tab", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "undo-reload")
  if (topic === undefined) throw new Error("no undo-reload spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initial = [...graph.states].find(([, state]) => state.pressed === false && state.other === false)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const { held: _held, undoTo: _undoTo, knows: _knows, since: _since, late: _late, queue, ...wanted } = target
      expect(await replay(route), `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`).toEqual({
        ...wanted,
        queue: (queue as readonly unknown[]).length,
      })
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 120_000)
