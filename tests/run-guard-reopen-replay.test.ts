import { doomRoutes, stampFormat } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, openDoomDeck, createDoomDeck, type DoomRemote } from "@airdesign/live"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/run-guard-reopen/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseDot, type Graph } from "./spec-graph.js"

type Edge = Graph["edges"][number]
type State = Readonly<Record<string, unknown>>

const id = doom.nodeId
const [deckNode, row, slide, layer, block, title] = [
  id("rg:1"),
  id("rg:2"),
  id("rg:3"),
  id("rg:4"),
  id("rg:5"),
  id("rg:6"),
] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const deck = "replay"
const run = "run-1"
const agent: doom.Author = { kind: "agent", id: "aira", run }
const person: doom.Author = { kind: "person", id: "other" }

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "size", value: { w: 1920, h: 1080 } },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: layer, prop: "type", value: "frame" },
    { node: layer, prop: "parent", value: at(slide) },
  ],
}

const json = (raw: unknown): unknown => JSON.parse(JSON.stringify(raw))

function wired(remote: DoomRemote): DoomRemote {
  const opened = (raw: Awaited<ReturnType<DoomRemote["open"]>>) =>
    doomRoutes.open.result(json(stampFormat(raw.ok ? { ...raw, fold: doom.foldToJson(raw.fold) } : raw)))
  return {
    create: async (body) => opened(await remote.create(body)),
    open: async (body) => opened(await remote.open(body)),
    edit: async (body) => doomRoutes.edit.result(json(stampFormat(await remote.edit(json(body) as never)))),
    since: async (body, signal) => doomRoutes.since.result(json(stampFormat(await remote.since(body, signal)))),
  }
}

async function world() {
  const server = memoryDoomRemote(start)
  const remote = wired(server)
  let pages = 0
  const join = async (how: "create" | "open") => {
    pages += 1
    let next = 0
    const page = pages
    const made = await (how === "create" ? createDoomDeck : openDoomDeck)(remote, deck, {
      once: () => `tab${String(page)}-${String((next += 1))}`,
      client: `tab${String(page)}`,
      storage: memoryStorage(),
      pause: () => Promise.resolve(),
    })
    if (!made.ok) throw new Error(JSON.stringify(made))
    return made.deck
  }
  let tab = await join("create")
  let turn = 0
  const fold = async () => {
    const answer = await server.open({ deck })
    if (!answer.ok) throw new Error("no deck")
    return answer.fold
  }
  const send = async (author: doom.Author, writes: readonly doom.Write[], phase?: "start" | "stop") =>
    server.edit({
      deck,
      edit: { once: `edit-${String((turn += 1))}`, author, writes, ...(phase === undefined ? {} : { phase }) },
    })
  const turned = async () => {
    const now = await fold()
    const node = now.nodes.get(layer)!
    const live = doom.parentOf(node) !== null
    const base = now.revs.get(layer)?.get("parent")
    const write: doom.Write = { node: layer, prop: "parent", value: live ? null : at(slide) }
    return [base === undefined ? write : { ...write, base }]
  }
  let wrote = "none"
  let placed: doom.Rev | undefined
  const act = async (action: string) => {
    if (action === "Start") await send(agent, [], "start")
    else if (action === "Stop") await send(agent, [], "stop")
    else if (action === "Person") expect((await send(person, await turned())).ok).toBe(true)
    else if (action === "Agent") wrote = (await send(agent, await turned())).ok ? "landed" : "refused"
    else if (action === "Reopen") tab = await join("open")
    else if (action === "Place") {
      const landed = await send(person, [
        { node: block, prop: "type", value: "frame" },
        { node: block, prop: "parent", value: { id: slide, at: doom.orderKeyBetween(at(slide).at, null) } },
        { node: block, prop: "origin", value: { block: "card", props: {} } },
        { node: title, prop: "type", value: "shape" },
        { node: title, prop: "parent", value: at(block) },
      ])
      if (!landed.ok) throw new Error(JSON.stringify(landed))
      placed = doom.rev(landed.rev)
    } else if (action === "Discard") {
      const writes: doom.Write[] = [{ node: block, prop: "parent", value: null, base: placed!, blockUndo: "discard" }]
      expect((await send(person, writes)).ok).toBe(true)
    } else throw new Error(`no action ${action}`)
    await tab.catchUp()
  }
  const seen = async () => {
    const now = await fold()
    const mine = tab.view()
    return {
      r: now.runs.get(run)?.phase ?? "idle",
      live: doom.parentOf(now.nodes.get(layer)!) !== null,
      sg: now.runs.get(run)?.guarded.has(layer) ?? false,
      tg: mine.runs.get(run)?.guarded.has(layer) ?? false,
      held: mine.nodes.has(layer),
      w: wrote,
      b: now.nodes.has(block) ? "placed" : placed === undefined ? "none" : "discarded",
      bg: now.runs.get(run)?.guarded.has(block) ?? false,
      tbg: mine.runs.get(run)?.guarded.has(block) ?? false,
    }
  }
  return { act, seen }
}

const shown = (state: State) => ({
  r: state.r,
  live: state.live,
  sg: state.sg,
  tg: state.tg,
  held: state.held,
  w: state.w,
  b: state.b,
  bg: state.bg,
  tbg: state.tbg,
})

it("replays every edge of the run guard reopen model through the wire, a reopened tab and Doom", async () => {
  const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "run-guard-reopen")
  if (spec === undefined) throw new Error("no run-guard-reopen spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseDot(dump.graph)
  const first = [...graph.states].find(([, state]) => state.r === "idle" && state.d === 0 && state.reopens === 0)
  if (first === undefined) throw new Error("no start state")
  const paths = new Map<string, Edge[]>([[first[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const route = [...path, edge]
      if (!paths.has(edge.to)) paths.set(edge.to, route)
      const target = graph.states.get(edge.to)!
      const { act, seen } = await world()
      for (const each of route) await act(each.action)
      const trail = `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`
      expect(await seen(), trail).toEqual(shown(target))
      checked += 1
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
}, 300_000)
