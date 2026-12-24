import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/undo-keeps-link/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide] = [id("k:1"), id("k:2"), id("k:3")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const box = (x: number, y: number) => ({ x, y, w: 300, h: 80, rotation: 0, flipH: false, flipV: false })
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})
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
const data = { A: "42 m", B: "57 m" } as const
const chart = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: box(0, 0), origin: { block: "kpi", props: { value } } },
  children: [
    { type: "shape", name: "Value", props: { box: box(0, 0), text: words(value) } },
    { type: "shape", name: "Label", props: { box: box(0, 100), text: words("Revenue") } },
  ],
})
const nameOf = (value: string | undefined) => (value === data.A ? "A" : value === data.B ? "B" : "none")

async function replay(route: readonly Edge[]) {
  const remote: DoomRemote = memoryDoomRemote(start)
  const join = async (client: string, how: "create" | "open") => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, "undo-keeps-link", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const person = await join("a", "create")
  const pasted = doom.intentWrites(person.view(), [{ op: "paste", piece: chart(data.A), parent: slide }], {
    mint: person.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  expect(person.push(pasted.writes).ok).toBe(true)
  expect(await person.sync()).toEqual({ ok: true })
  const other = await join("b", "open")
  const root = doom.childrenOf(person.view(), slide).at(-1)!.id
  const value = doom.childrenOf(person.view(), root)[0]!.id
  const label = doom.childrenOf(person.view(), root)[1]!.id
  let changed = false
  let undone = false
  let out = false
  let real = false
  let gone = false
  let spent = false
  for (const { action } of route) {
    if (action === "Change") {
      await person.catchUp()
      const change = doom.intentWrites(
        person.view(),
        [{ op: "rebuild", target: root, base: chart(data.A), next: chart(data.B) }],
        { mint: person.mint, placement, starts },
      )
      if ("refused" in change) throw new Error(JSON.stringify(change))
      expect(person.push(change.writes).ok).toBe(true)
      expect(await person.sync()).toEqual({ ok: true })
      changed = true
    } else if (action === "OtherUnlinks") {
      await other.catchUp()
      expect(other.push([{ node: root, prop: "radius", value: 12 }]).ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      out = true
    } else if (action === "OtherUndoes") {
      await other.catchUp()
      expect(other.undo().ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      out = false
    } else if (action === "OtherChangesInside") {
      await other.catchUp()
      expect(other.push([{ node: label, prop: "box", value: box(0, 140) }]).ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      real = true
    } else if (action === "OtherDeletes") {
      await other.catchUp()
      expect(other.push([{ node: root, prop: "parent", value: null }]).ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      gone = true
    } else if (action === "OtherRestores") {
      await other.catchUp()
      expect(other.undo().ok).toBe(true)
      expect(await other.sync()).toEqual({ ok: true })
      gone = false
    } else if (action === "UndoWhileDeleted") {
      await person.catchUp()
      expect(person.undo()).toEqual({ ok: false, reason: "changed" })
      spent = true
    } else if (action === "Undo") {
      await person.catchUp()
      expect(person.undo().ok).toBe(true)
      expect(await person.sync()).toEqual({ ok: true })
      undone = true
    } else throw new Error(`no step for ${action}`)
  }
  const stored = await remote.open({ deck: person.deck })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  const origin = doom.propOf(stored.fold.nodes.get(root), "origin")?.props as { readonly value?: string } | undefined
  return {
    link: nameOf(origin?.value),
    layers: nameOf(doom.propOf(stored.fold.nodes.get(value), "text")?.chars),
    changed,
    undone,
    out,
    real,
    gone,
    spent,
  }
}

it("replays every edge of the undo keeps link model through two tabs", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "undo-keeps-link")
  if (topic === undefined) throw new Error("no undo-keeps-link spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initial = [...graph.states].find(([, state]) => state.changed === false && state.real === false && !state.out)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const { owner: _owner, saved: _saved, ...wanted } = target
      expect(await replay(route), `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`).toEqual(
        wanted,
      )
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 120_000)
