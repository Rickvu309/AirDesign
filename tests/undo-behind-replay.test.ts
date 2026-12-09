import * as doom from "@airdesign/doom"
import {
  type DoomDeck,
  type DoomRemote,
  createDoomDeck,
  memoryDoomRemote,
  memoryStorage,
  openDoomDeck,
} from "@airdesign/live"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/undo-behind/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide, card, title] = [id("u:1"), id("u:2"), id("u:3"), id("u:4"), id("u:5")] as const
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
    { node: card, prop: "type", value: "frame" },
    { node: card, prop: "parent", value: at(slide) },
    { node: title, prop: "type", value: "frame" },
    { node: title, prop: "parent", value: at(slide) },
  ],
}
const names = [undefined, "Theirs", "Mine"]

async function replay(route: readonly Edge[], states: ListGraph["states"]) {
  const remote = memoryDoomRemote(start)
  const gate = { quota: 0, touches: 0, ahead: [] as ("cursor" | "offline")[] }
  const touches = new Set<string>()
  const typed: { deck?: DoomDeck } = {}
  const through: DoomRemote = {
    ...remote,
    async edit(body) {
      if (gate.quota === 0) throw new TypeError("offline")
      const answer = await remote.edit(body)
      if (answer.ok) gate.quota -= 1
      return answer
    },
    async since(body, signal) {
      const next = gate.ahead.shift()
      if (next === "cursor") return { ok: false, refusal: "cursor" }
      if (next === "offline") throw new TypeError("offline")
      return remote.since(body, signal)
    },
  }
  const join = async (client: string, how: "create" | "open", wire: DoomRemote) => {
    let next = 0
    let clock = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "undo-behind", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
      slices: {
        now: () => (clock += 100),
        nextTask: async () => {
          if (gate.touches === 0 || typed.deck === undefined) return
          gate.touches -= 1
          const once = `agent-touch-${String(touches.size)}`
          const writes = [{ node: slide, prop: "name" as const, value: once }]
          const edit: doom.Edit = { once, author: { kind: "person", id: "agent" }, writes }
          expect(await remote.edit({ deck: typed.deck.deck, edit })).toMatchObject({ ok: true })
          await typed.deck.catchUp()
          touches.add(once)
        },
      },
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const other = await join("b", "create", remote)
  expect(other.push([{ node: title, prop: "parent", value: null }]).ok).toBe(true)
  expect(await other.sync()).toEqual({ ok: true })
  const person = await join("a", "open", through)
  typed.deck = person
  const writers = new Map<string, number>([["other-1", 1]])
  let made = 0
  let renamed = false
  let restored = false

  for (const { action, to } of route) {
    if (action === "Rename") {
      const pushed = person.push([{ node: card, prop: "name", value: "Mine" }])
      expect(pushed.ok).toBe(true)
      if ("once" in pushed) writers.set(pushed.once, 2)
      made = 1
    } else if (action === "Undo") {
      const turned = person.undo()
      if (turned.ok) writers.set(turned.once, 3)
      made = 2
    } else if (action === "OtherRenames") {
      const edit: doom.Edit = {
        once: "other-1",
        author: { kind: "person", id: "other" },
        writes: [{ node: card, prop: "name", value: "Theirs" }],
      }
      expect(await remote.edit({ deck: person.deck, edit })).toMatchObject({ ok: true })
      renamed = true
    } else if (action === "Restore") {
      expect(other.undo().ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      restored = true
    } else if (action === "Follow") await person.catchUp()
    else if (action === "Send" || action === "SendTouched") {
      const reruns = Number(states.get(to)!.reruns)
      gate.quota = 1
      gate.touches = action === "SendTouched" ? (reruns === 3 ? 10 : reruns) : 0
      await person.sync()
      gate.touches = 0
    } else if (action === "SendReopen") {
      gate.quota = 1
      gate.ahead = states.get(to)!.unread === true ? ["cursor", "offline"] : ["cursor"]
      await person.sync()
      expect(gate.ahead).toEqual([])
    } else throw new Error(`no step for ${action}`)
  }

  const stored = await remote.open({ deck: person.deck })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  const nameOf = (seen: doom.Doom) => names.indexOf(doom.propOf(seen.nodes.get(card), "name"))
  const writerOf = (seen: doom.Doom) => {
    const rev = seen.revs.get(card)?.get("name")
    if (rev === undefined) return 0
    const once = [...seen.onces].find(([, each]) => each === rev)?.[0]
    return once === undefined ? -1 : (writers.get(once) ?? -1)
  }
  return {
    name: nameOf(stored.fold),
    by: writerOf(stored.fold),
    vName: nameOf(person.view()),
    vBy: writerOf(person.view()),
    queue: person.pending().filter((edit) => !touches.has(edit.once)).length,
    made,
    behind: person.server().rev < stored.fold.rev,
    unfolded: restored && !person.server().nodes.has(title),
    other: renamed,
    restored,
    reruns: touches.size,
  }
}

it("replays every edge of the undo-behind model through a tab that is behind and another writer", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "undo-behind")
  if (topic === undefined) throw new Error("no undo-behind spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initial = [...graph.states].find(([, state]) => state.made === 0 && !state.other && !state.restored)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const {
        held: _held,
        vBefore: _vBefore,
        undoTo: _undoTo,
        otherAfter: _after,
        unread: _unread,
        queue,
        ...wanted
      } = target
      expect(
        await replay(route, graph.states),
        `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`,
      ).toEqual({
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
