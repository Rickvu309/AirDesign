import { fileURLToPath } from "node:url"
import { removable, versionsOf } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { invert, invertRun, placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { assertJar, jarPath, topics } from "../tooling/specs/check-specs.mjs"
import { dumpTopics } from "./spec-dump.js"
import { edgesBySource, parseListDot } from "./spec-graph.js"

type Who = "v1" | "a" | "c"
const agentA: doom.Author = { kind: "agent", id: "agent-a", run: "a" }
const agentC: doom.Author = { kind: "agent", id: "agent-c", run: "c" }
const tabP: doom.Author = { kind: "person", id: "tab-p" }
const [deck, row, slide] = [doom.nodeId("deck:1"), doom.nodeId("row:1"), doom.nodeId("slide:1")] as const
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const tones = { v1: "accent1", a: "accent2", c: "accent3" } as const
const paint = (who: Who) => [{ kind: "solid" as const, color: { var: tones[who] }, opacity: 1 }]
const definition = (v: number, who: Who) => ({
  definition: "deck/card",
  kind: "block",
  v,
  props: { title: { type: "text", default: "Title" } },
  root: { type: "frame", name: "Card", props: { fills: paint(who) }, children: [{ type: "shape", name: "Title" }] },
})
const drawn = (v: number, who: Who): doom.TreeNode => ({
  type: "frame",
  name: "Card",
  props: {
    box: { x: 0, y: 0, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
    fills: paint(who),
    origin: { block: "deck/card", v, props: { title: "Q3" } },
  },
  children: [{ type: "shape", name: "Title", props: { fills: paint(who) } }],
})

type State = Readonly<Record<string, unknown>>
type Pending = { readonly once: string; readonly author: doom.Author; readonly writes: readonly doom.Write[] }
type World = {
  readonly server: doom.Doom
  readonly block2?: doom.NodeId | undefined
  readonly a?: Pending | undefined
  readonly c?: Pending | undefined
  readonly p?: (Pending & { readonly root: doom.NodeId }) | undefined
  readonly saved?: { readonly before: doom.Doom; readonly step: doom.Landed } | undefined
  readonly undo?: "edit" | "run" | undefined
  readonly path?: string | undefined
}

function must(fold: doom.Doom | doom.Refusal): doom.Doom {
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  return fold
}

function compiled(fold: doom.Doom, intents: readonly doom.Intent[], mint: () => doom.NodeId) {
  const made = doom.intentWrites(fold, intents, { mint, placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

let minters = 0
const minter = (_label: string) => {
  const prefix = `m${String((minters += 1))}`
  let made = 0
  return () => doom.nodeId(`${prefix}:${String((made += 1))}`)
}

const originOf = (fold: doom.Doom, id: doom.NodeId | undefined) =>
  id === undefined ? undefined : doom.propOf(fold.nodes.get(id), "origin")

function save(world: World, who: "a" | "c", v: number, block1: doom.NodeId, prefix: string): Pending {
  const { server } = world
  const redraw = (id: doom.NodeId) => {
    const origin = originOf(server, id)!
    const was = doom.propOf(server.nodes.get(id), "fills")![0]!
    const from = (Object.keys(tones) as Who[]).find((each) => sameTone(was, each))!
    return { target: id, base: drawn(origin.v ?? 1, from), next: drawn(v, who) }
  }
  const linked = [block1, ...(world.block2 !== undefined && originOf(server, world.block2) ? [world.block2] : [])]
  const drops = removable(server, "deck/card", new Set(linked))
  const entries = {
    [`deck/card@${String(v)}`]: definition(v, who) as never,
    ...Object.fromEntries(drops.map((old) => [`deck/card@${String(old)}`, null])),
  }
  const writes = compiled(server, [{ op: "define", entries, follow: linked.map(redraw) }], minter(prefix))
  const author = who === "a" ? agentA : agentC
  return { once: prefix, author, writes }
}

const sameTone = (fill: unknown, who: Who) => doom.sameValue(fill, paint(who)[0])

function send(server: doom.Doom, pending: Pending, first: boolean) {
  return doom.applyEdit(server, {
    ...pending,
    ...(first && pending.author.kind === "agent" ? { phase: "start" as const } : {}),
    rev: doom.rev(server.rev + 1),
  })
}

it("replays every order of two agents saving one block, a tab placing it offline, and undo of a save by edit and by run", async () => {
  assertJar(jarPath())
  const spec = topics(fileURLToPath(new URL("..", import.meta.url))).find(
    (topic: { name: string }) => topic.name === "deck-define",
  )
  if (spec === undefined) throw new Error("no deck-define model")
  const [dumped] = await dumpTopics([spec])
  if (dumped === undefined) throw new Error("no deck-define graph")
  const graph = parseListDot(dumped.graph)
  const edges = edgesBySource(graph as never)
  const start = [...graph.states].find(([, state]) => state.a === "idle" && state.c === "idle" && state.p === "idle")
  if (start === undefined) throw new Error("no start state")

  const opened = must(
    doom.applyEdit(doom.emptyDoom, {
      author: tabP,
      once: "start",
      rev: doom.rev(1),
      writes: [
        { node: deck, prop: "type", value: "deck" },
        { node: deck, prop: "theme", value: testTheme },
        { node: deck, prop: "size", value: { w: 1920, h: 1080 } },
        { node: row, prop: "type", value: "slideRow" },
        { node: row, prop: "parent", value: at(deck) },
        { node: slide, prop: "type", value: "slide" },
        { node: slide, prop: "parent", value: at(row) },
        { node: deck, prop: "definitions.deck/card@1" as never, value: definition(1, "v1") },
      ],
    }),
  )
  const placing = compiled(opened, [{ op: "paste", piece: drawn(1, "v1"), parent: slide }], minter("b1"))
  const placed = must(doom.applyEdit(opened, { author: tabP, once: "place", writes: placing, rev: doom.rev(2) }))
  const block1 = doom.childrenOf(placed, slide).at(-1)!.id

  const seen = new Set<string>()
  let overwrites = 0
  const check = (now: doom.Doom, next: State, world: World, action: string) => {
    const owner = next.owner as readonly Who[]
    const tone = (id: doom.NodeId) => doom.propOf(now.nodes.get(id), "fills")?.[0]
    expect(originOf(now, block1)?.v ?? 1, action).toBe(next.ver)
    expect(sameTone(tone(block1), next.drawn as Who), action).toBe(true)
    const p = next.placed as number
    if (p === 0) expect(world.block2, action).toBeUndefined()
    else {
      const id = world.block2!
      expect(sameTone(tone(id), next.pdrawn as Who), action).toBe(true)
      if (p === 99) expect(originOf(now, id), action).toBeUndefined()
      else expect(originOf(now, id)?.v, action).toBe(p)
    }
    const held = doom.propOf(doom.deckNode(now), "definitions") ?? {}
    const defs = (next.defs as readonly number[]).toSorted()
    expect(Object.keys(held).toSorted(), action).toEqual(defs.map((v) => `deck/card@${String(v)}`))
    for (const v of defs) expect(held[`deck/card@${String(v)}`], action).toEqual(definition(v, owner[v - 1]!))
    expect(Math.max(...versionsOf(now, "deck/card")), action).toBe(Math.max(...(next.stamped as number[])))
    const reread = doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(now))))
    expect(JSON.stringify(doom.foldToJson(reread!)), action).toBe(JSON.stringify(doom.foldToJson(now)))
  }

  function outcomes(world: World, action: string, next: State, to: string): readonly World[] {
    const { server } = world
    if (action === "SaveA") {
      expect(Math.max(...versionsOf(server, "deck/card")) + 1, action).toBe(next.aV)
      return [{ ...world, a: save(world, "a", next.aV as number, block1, `a-${to}`) }]
    }
    if (action === "SaveC") return [{ ...world, c: save(world, "c", next.cV as number, block1, `c-${to}`) }]
    if (action === "SendA" || action === "SendC") {
      const pending = (action === "SendA" ? world.a : world.c)!
      const sent = send(server, pending, true)
      const who = action === "SendA" ? next.a : next.c
      if (who === "refused") {
        expect(sent, action).toMatchObject({ refused: "stale" })
        const entry = pending.writes.find(
          ({ prop, value }) => doom.cellOf(prop).kind === "definition" && value !== null,
        )!
        const cell = doom.cellOf(entry.prop)
        const held =
          cell.kind === "definition" ? doom.propOf(doom.deckNode(server), "definitions")?.[cell.entry] : undefined
        if (held !== undefined && !doom.sameValue(held, entry.value)) {
          overwrites += 1
          expect(send(server, { ...pending, writes: [entry] }, true), action).toMatchObject({ refused: "stale" })
        }
        return [action === "SendA" ? { ...world, a: undefined } : { ...world, c: undefined }]
      }
      const landed = must(sent)
      if (action === "SendC") return [{ ...world, server: landed, c: undefined }]
      const step = { ...pending, phase: "start" as const, rev: doom.rev(server.rev + 1) }
      return [{ ...world, server: landed, a: undefined, saved: { before: server, step } }]
    }
    if (action === "PlaceBlock") {
      const v = next.pv as number
      const piece = drawn(v, next.ppaint as Who)
      const writes = compiled(server, [{ op: "paste", piece, parent: slide }], minter(`p-${to}`))
      const root = writes.find((write) => write.prop === "origin")!.node
      return [{ ...world, p: { once: `p-${to}`, author: tabP, writes, root } }]
    }
    if (action === "SendPlace") {
      const landed = must(send(server, world.p!, false))
      return [{ ...world, server: landed, block2: world.p!.root, p: undefined }]
    }
    if (action === "UndoA") {
      const { before, step } = world.saved!
      const byEdit = invert(before, server, step)
      const run = [{ ...step, replaced: doom.replacedBy(before, step) }]
      const byRun = invertRun(server, run).writes
      return [
        { ...world, a: { once: `undo-${to}`, author: agentA, writes: byEdit }, undo: "edit" },
        { ...world, a: { once: `undo-run-${to}`, author: agentA, writes: byRun }, undo: "run" },
      ]
    }
    if (action === "SendUndo") {
      const sent = doom.applyEdit(server, {
        ...world.a!,
        ...(world.undo === "run" ? { runUndo: { run: "a", undone: true } } : {}),
        rev: doom.rev(server.rev + 1),
      })
      if (next.a === "saved") {
        expect(sent, `${String(world.path)} ${action} by ${String(world.undo)}`).toMatchObject({ refused: "stale" })
        return [{ ...world, a: undefined }]
      }
      return [{ ...world, server: must(sent), a: undefined }]
    }
    throw new Error(action)
  }

  const expanded = new Set<string>()
  function replay(name: string, world: World) {
    const key = `${name}|${world.undo ?? ""}`
    if (expanded.has(key)) return
    expanded.add(key)
    for (const edge of edges.get(name) ?? []) {
      seen.add(`${edge.from}:${edge.action}:${edge.to}`)
      const next = graph.states.get(edge.to)
      if (next === undefined) throw new Error("missing target state")
      for (const out of outcomes(world, edge.action, next, edge.to)) {
        const after = { ...out, path: `${world.path ?? ""} ${edge.action}` }
        check(after.server, next, after, `${after.path} ${after.undo ?? ""}`)
        replay(edge.to, after)
      }
    }
  }
  replay(start[0], { server: placed })
  expect(seen.size).toBe(graph.edges.length)
  expect(seen.size).toBeGreaterThanOrEqual(300)
  expect(overwrites).toBeGreaterThan(0)
}, 120_000)
