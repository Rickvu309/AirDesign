import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/undo-link/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide] = [id("u:1"), id("u:2"), id("u:3")] as const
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
const block = (value: string): doom.TreeNode => ({
  type: "frame",
  name: "KPI",
  props: { box: box(0, 0), origin: { block: "kpi", props: { value } } },
  children: [
    { type: "shape", name: "Value", props: { box: box(0, 0), text: words(value) } },
    { type: "shape", name: "Label", props: { box: box(0, 100), text: words("Revenue") } },
  ],
})
const linkOf = (node: doom.Node | undefined) => {
  const origin = doom.propOf(node, "origin")
  return origin === undefined ? 0 : (origin.props as { value: string }).value === "42 m" ? 1 : 2
}

async function replay(route: readonly Edge[]) {
  const remote = memoryDoomRemote(start)
  const gate = { cut: false, quota: 1 }
  const through: DoomRemote = {
    ...remote,
    async edit(body) {
      if (gate.cut || gate.quota === 0) throw new TypeError("offline")
      const answer = await remote.edit(body)
      if (answer.ok) gate.quota -= 1
      return answer
    },
    async since(body, signal) {
      if (gate.cut) throw new TypeError("offline")
      return remote.since(body, signal)
    },
  }
  const join = async (client: string, how: "create" | "open", wire: DoomRemote) => {
    let next = 0
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "undo-link", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const person = await join("a", "create", through)
  const pasted = doom.intentWrites(person.view(), [{ op: "paste", piece: block("42 m"), parent: slide }], {
    mint: person.mint,
    placement,
    starts,
  })
  if ("refused" in pasted) throw new Error(JSON.stringify(pasted))
  const placed = person.push(pasted.writes)
  if (!placed.ok || !("once" in placed)) throw new Error(JSON.stringify(placed))
  expect(await person.sync()).toEqual({ ok: true })
  const other = await join("b", "open", remote)
  const root = doom.childrenOf(person.view(), slide).at(-1)!.id
  const value = doom.childrenOf(person.view(), root).find((child) => doom.propOf(child, "name") === "Value")!.id
  const label = doom.childrenOf(person.view(), root).find((child) => doom.propOf(child, "name") === "Label")!.id
  const writers = new Map<string, number>([[placed.once, 0]])
  let wentOff = false
  let resized = false
  let made = 0
  let third: Awaited<ReturnType<typeof join>> | undefined
  const writerOf = (seen: doom.Doom) => {
    const rev = seen.revs.get(root)?.get("origin")
    const once = [...seen.onces].find(([, each]) => each === rev)?.[0]
    return once === undefined ? -1 : (writers.get(once) ?? -1)
  }
  const served = async () => {
    const stored = await remote.open({ deck: person.deck })
    if (!stored.ok) throw new Error(JSON.stringify(stored))
    return stored.fold
  }

  const settles = () => !gate.cut && person.pending().length === 0
  const step = async (number: number, act: () => { ok: boolean; once?: string }) => {
    const landsNow = settles()
    gate.quota = landsNow ? 1 : 0
    const done = act()
    expect(done.ok).toBe(true)
    if (done.once !== undefined) writers.set(done.once, number)
    made = number
    if (landsNow) expect(await person.sync()).toEqual({ ok: true })
  }

  for (const { action } of route) {
    if (action === "GoOffline") {
      gate.cut = true
      wentOff = true
    } else if (action === "Reconnect") {
      gate.cut = false
      if (person.pending().length === 0) await person.catchUp()
    } else if (action === "Move") await step(1, () => person.push([{ node: value, prop: "box", value: box(40, 0) }]))
    else if (action === "Undo") await step(2, () => person.undo())
    else if (action === "ChangeData") {
      const change = doom.intentWrites(
        person.view(),
        [{ op: "rebuild", target: root, base: block("42 m"), next: block("57 m") }],
        { mint: person.mint, placement, starts },
      )
      if ("refused" in change) throw new Error(JSON.stringify(change))
      await step(3, () => person.push(change.writes))
    } else if (action === "Send") {
      gate.quota = 1
      await person.sync()
    } else if (action === "OtherUnlinks") {
      const unlinked = other.push([{ node: root, prop: "opacity", value: 0.5 }])
      expect(unlinked.ok).toBe(true)
      if ("once" in unlinked) writers.set(unlinked.once, 4)
      expect(await other.sync()).toEqual({ ok: true })
      if (settles()) await person.catchUp()
    } else if (action === "OtherReshapes") {
      if (third === undefined) throw new Error("the other tab never saw the person's unlink")
      const resize = third.push([{ node: label, prop: "box", value: box(0, 140) }])
      expect(resize.ok).toBe(true)
      if ("once" in resize) writers.set(resize.once, 5)
      expect(await third.sync()).toEqual({ ok: true })
      resized = true
      if (settles()) await person.catchUp()
    } else throw new Error(`no step for ${action}`)
    if (third === undefined && writerOf(await served()) === 1) third = await join("c", "open", remote)
  }

  const fold = await served()
  const changed = [...writers].some(([once, number]) => number === 3 && fold.onces.has(once))
  const refused = person
    .notices()
    .filter((notice) => notice.refused === "stale")
    .map((notice) => notice.once)
  return {
    link: linkOf(fold.nodes.get(root)),
    by: writerOf(fold),
    moved: doom.propOf(fold.nodes.get(value), "box")?.x === 40 ? 1 : 0,
    vLink: linkOf(person.view().nodes.get(root)),
    vBy: writerOf(person.view()),
    vMoved: doom.propOf(person.view().nodes.get(value), "box")?.x === 40 ? 1 : 0,
    online: !gate.cut,
    wentOff,
    made,
    queue: person.pending().length,
    other: [...writers.values()].includes(4),
    changed,
    told: refused.some((once) => writers.get(once) === 3),
    resized,
  }
}

it("replays every edge of the block link model through two tabs", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "undo-link")
  if (topic === undefined) throw new Error("no undo-link spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initial = [...graph.states].find(([, state]) => state.made === 0 && state.wentOff === false && !state.other)
  if (initial === undefined) throw new Error("no initial state")
  const paths = new Map<string, Edge[]>([[initial[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const {
        before: _before,
        vBefore: _vBefore,
        knew: _knew,
        vReshaped: _vReshaped,
        overLink: _overLink,
        queue,
        ...wanted
      } = target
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
