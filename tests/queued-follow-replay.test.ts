import * as doom from "@airdesign/doom"
import { type DoomRemote, createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck } from "@airdesign/live"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/queued-follow/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide, card] = [id("q:1"), id("q:2"), id("q:3"), id("q:4")] as const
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
const colours = ["accent1", "accent2", "accent3"] as const
const paint = (writer: 1 | 2 | 3): doom.Write => ({
  node: card,
  prop: "fills",
  value: [{ kind: "solid", color: { var: colours[writer - 1] } }],
})
const writerOf = (seen: doom.Doom) => {
  const fills = doom.propOf(seen.nodes.get(card), "fills")
  const colour = fills?.[0]?.kind === "solid" ? (fills[0].color as { readonly var?: string }).var : undefined
  return colour === undefined ? 0 : colours.indexOf(colour as (typeof colours)[number]) + 1
}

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
  const join = async (client: string, how: "create" | "open", wire: DoomRemote) => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "queued-follow", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const other = await join("b", "create", remote)
  const person = await join("a", "open", through)
  let made = 0
  let recoloured = false
  let renamed = false

  for (const { action } of route) {
    if (action === "Recolour") {
      made += 1
      expect(person.push([paint(made as 1 | 2)]).ok).toBe(true)
    } else if (action === "OtherRecolours") {
      await other.catchUp()
      expect(other.push([paint(3)]).ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      recoloured = true
    } else if (action === "OtherElsewhere") {
      await other.catchUp()
      expect(other.push([{ node: slide, prop: "name", value: "Elsewhere" }]).ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      renamed = true
    } else if (action === "CatchUp") await person.catchUp()
    else if (action === "Send") {
      gate.quota = 1
      await person.sync()
      gate.quota = 0
      await person.catchUp()
    } else throw new Error(`no step for ${action}`)
  }

  const stored = await remote.open({ deck: person.deck })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  return {
    val: writerOf(stored.fold),
    by: writerOf(stored.fold),
    vBy: writerOf(person.view()),
    queue: person.pending().length,
    made,
    told: person.notices().length,
    other: recoloured,
    elsewhere: renamed,
  }
}

it("replays every edge of the queued follow model through a tab whose recolours wait and another tab", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "queued-follow")
  if (topic === undefined) throw new Error("no queued-follow spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initial = [...graph.states].find(([, state]) => state.made === 0 && state.other === false)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const { kBy: _kBy, moved: _moved, queue, ...wanted } = target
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
