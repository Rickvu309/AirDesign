import * as doom from "@airdesign/doom"
import { type DoomRemote, createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck } from "@airdesign/live"
import { placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/queued-follow/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide] = [id("q:1"), id("q:2"), id("q:3")] as const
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
  ],
}
const values = ["42", "57", "61", "70"] as const
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})
const kpi = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: {
    box: { x: 0, y: 0, w: 300, h: 80, rotation: 0, flipH: false, flipV: false },
    origin: { block: "kpi", props: { value } },
  },
  children: [
    {
      type: "shape",
      name: "Value",
      props: { box: { x: 0, y: 0, w: 300, h: 80, rotation: 0, flipH: false, flipV: false }, text: words(value) },
    },
  ],
})
const valueOf = (seen: doom.Doom, root: doom.NodeId) =>
  (doom.propOf(seen.nodes.get(root), "origin")?.props as { readonly value?: string } | undefined)?.value
const writerOf = (seen: doom.Doom, root: doom.NodeId) => Math.max(0, values.indexOf(valueOf(seen, root) as never))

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
  const placed = doom.intentWrites(other.view(), [{ op: "paste", piece: kpi(values[0]), parent: slide }], {
    mint: other.mint,
    placement,
    starts,
  })
  if ("refused" in placed) throw new Error(JSON.stringify(placed))
  expect(other.push(placed.writes).ok).toBe(true)
  expect(await other.sync()).toEqual({ ok: true })
  const person = await join("a", "open", through)
  const root = doom.childrenOf(person.view(), slide).at(-1)!.id
  const change = (deck: typeof person, to: 1 | 2 | 3) => {
    const view = deck.view()
    const from = valueOf(view, root)
    const writes = doom.intentWrites(
      view,
      [{ op: "rebuild", target: root, base: kpi(from ?? values[0]), next: kpi(values[to]) }],
      { mint: deck.mint, placement, starts },
    )
    if ("refused" in writes) throw new Error(JSON.stringify(writes))
    expect(deck.push(writes.writes).ok).toBe(true)
  }
  const known: number[] = []
  let heard = 0
  person.subscribe(() => {
    const told = person.notices().length
    if (told > heard) known.push(writerOf(person.server(), root))
    heard = told
  })
  let made = 0
  let recoloured = false
  let renamed = false

  for (const { action } of route) {
    if (action === "ChangeData") {
      made += 1
      change(person, made as 1 | 2)
    } else if (action === "OtherChangesData") {
      await other.catchUp()
      change(other, 3)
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

  expect(known.filter((writer) => writer !== 3)).toEqual([])
  const stored = await remote.open({ deck: person.deck })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  return {
    val: writerOf(stored.fold, root),
    by: writerOf(stored.fold, root),
    vBy: writerOf(person.view(), root),
    queue: person.pending().length,
    made,
    told: person.notices().length,
    other: recoloured,
    elsewhere: renamed,
  }
}

it("replays every edge of the queued follow model through a tab whose data changes wait and another tab", async () => {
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
