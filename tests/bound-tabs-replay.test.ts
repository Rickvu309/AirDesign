import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, openDoomDeck, type DoomRemote } from "@airdesign/live"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/bound-tabs/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const id = doom.nodeId
const [deckNode, row, slide, frame] = [id("v:1"), id("v:2"), id("v:3"), id("v:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const neutral = style("neutral")!.theme
const wide = { w: 1920, h: 1080, product: "deck" as const }
const card = variablesOf(neutral, wide)["radius.card"] as number
const widths = ["layout.region.body.w", "layout.region.kpi.w"] as const
const sized = (w: number) => ({ x: 0, y: 0, w, h: 200, rotation: 0, flipH: false, flipV: false })
const widthOf = (name: string) => variablesOf(neutral, wide)[name] as number
const values = [card, 4, 8]

const start = (bound: boolean): doom.Edit => ({
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: neutral },
    ...doom.sizeWrites(deckNode, wide),
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: frame, prop: "type", value: "frame" },
    { node: frame, prop: "parent", value: at(slide) },
    { node: frame, prop: "radius", value: card },
    { node: frame, prop: "box", value: sized(widthOf(widths[0])) },
    {
      node: frame,
      prop: "bound",
      value: { "box.w": widths[0], ...(bound ? { radius: "radius.card" } : {}) },
    },
  ],
})

async function replay(first: boolean, route: readonly Edge[]) {
  const remote = memoryDoomRemote(start(first))
  const gate = { cut: false, quota: 0 }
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
    const opened = await (how === "create" ? createDoomDeck : openDoomDeck)(wire, "bound-tabs", {
      once: () => `${client}-${String((next += 1))}`,
      client,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!opened.ok) throw new Error(JSON.stringify(opened))
    return opened.deck
  }
  const person = await join("a", "create", through)
  const other = await join("b", "open", remote)
  const writers = new Map<string, number>([["start", 0]])
  let wentOff = false
  let made = 0
  let otherDid = "none"
  const settles = () => !gate.cut && person.pending().length === 0
  const step = async (number: number, act: () => { ok: boolean; once?: string; reason?: string }) => {
    const landsNow = settles()
    gate.quota = landsNow ? 1 : 0
    const done = act()
    expect(
      done.ok || (number === 2 && done.reason === "changed"),
      `${JSON.stringify(done)} ${route.map((each) => each.action).join(" ")}`,
    ).toBe(true)
    if (done.once !== undefined) writers.set(done.once, number)
    made = number
    if (landsNow) expect(await person.sync()).toEqual({ ok: true })
  }
  const otherWrites = async (writes: readonly doom.Write[], did: string) => {
    await other.catchUp()
    const pushed = other.push(writes)
    expect(pushed.ok).toBe(true)
    if ("once" in pushed) writers.set(pushed.once, 3)
    expect(await other.sync()).toEqual({ ok: true })
    otherDid = did
    if (settles()) await person.catchUp()
  }

  for (const { action } of route) {
    if (action === "GoOffline") {
      gate.cut = true
      wentOff = true
    } else if (action === "Reconnect") {
      gate.cut = false
      if (person.pending().length === 0) await person.catchUp()
    } else if (action === "Set") await step(1, () => person.push([{ node: frame, prop: "radius", value: 4 }]))
    else if (action === "Undo") await step(2, () => person.undo())
    else if (action === "Send") {
      gate.quota = 1
      await person.sync()
    } else if (action === "OtherSets") await otherWrites([{ node: frame, prop: "radius", value: 8 }], "set")
    else if (action === "OtherBinds") {
      await other.catchUp()
      const held = doom.propOf(other.view().nodes.get(frame), "bound")
      await otherWrites(
        [
          { node: frame, prop: "radius", value: card },
          { node: frame, prop: "bound", value: { ...held, radius: "radius.card" } },
        ],
        "bind",
      )
    } else if (action === "OtherRebinds") {
      await other.catchUp()
      const now = other.view().nodes.get(frame)
      const name = doom.propOf(now, "bound")?.["box.w"] === widths[0] ? widths[1] : widths[0]
      await otherWrites(
        [
          { node: frame, prop: "box", value: sized(widthOf(name)) },
          { node: frame, prop: "bound", value: { ...doom.propOf(now, "bound"), "box.w": name } },
        ],
        "rebind",
      )
    } else throw new Error(`no step for ${action}`)
  }

  const stored = await remote.open({ deck: person.deck })
  if (!stored.ok) throw new Error(JSON.stringify(stored))
  const fold = stored.fold
  const valueOf = (seen: doom.Doom) => values.indexOf(doom.propOf(seen.nodes.get(frame), "radius") as number)
  const boundOf = (seen: doom.Doom) => doom.propOf(seen.nodes.get(frame), "bound")?.radius === "radius.card"
  const obOf = (seen: doom.Doom) => widths.indexOf(doom.propOf(seen.nodes.get(frame), "bound")?.["box.w"] as never)
  const rev = fold.revs.get(frame)?.get("radius")
  const by = [...fold.onces].find(([, each]) => each === rev)?.[0]
  return {
    start: first,
    val: valueOf(fold),
    bound: boundOf(fold),
    by: by === undefined ? -1 : (writers.get(by) ?? -1),
    vVal: valueOf(person.view()),
    vBound: boundOf(person.view()),
    online: !gate.cut,
    wentOff,
    made,
    queue: person.pending().length,
    other: otherDid,
    ob: obOf(fold),
    vOb: obOf(person.view()),
  }
}

it("replays every edge of the bound field model through two tabs", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "bound-tabs")
  if (topic === undefined) throw new Error("no bound-tabs spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const initials = [...graph.states].filter(
    ([, state]) =>
      state.made === 0 &&
      state.ob === 0 &&
      state.wentOff === false &&
      state.other === "none" &&
      state.by === 0 &&
      state.val === 0 &&
      state.bound === state.start,
  )
  expect(initials).toHaveLength(2)
  const paths = new Map<string, Edge[]>(initials.map(([name]) => [name, []]))
  let checked = 0
  for (const [from, path] of paths) {
    const first = graph.states.get(path[0]?.from ?? from)!.start as boolean
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, edge]
      const {
        bVal: _bVal,
        bBound: _bBound,
        vBy: _vBy,
        vbVal: _vbVal,
        vbBound: _vbBound,
        rOb: _rOb,
        queue,
        ...wanted
      } = target
      expect(
        await replay(first, route),
        `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`,
      ).toEqual({ ...wanted, queue: (queue as readonly unknown[]).length })
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 120_000)
