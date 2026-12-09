import { fileURLToPath } from "node:url"
import { removable, usesOf, versionsOf } from "@airdesign/agent"
import * as doom from "@airdesign/doom"
import { invert, placement, starts, testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { assertJar, jarPath, topics } from "../tooling/specs/check-specs.mjs"
import { dumpTopics } from "./spec-dump.js"
import { edgesBySource, parseListDot } from "./spec-graph.js"

const person: doom.Author = { kind: "person", id: "person" }
const agentR: doom.Author = { kind: "agent", id: "agent-r", run: "r" }
const agentQ: doom.Author = { kind: "agent", id: "agent-q", run: "q" }
const agentS: doom.Author = { kind: "agent", id: "agent-s", run: "s" }
const [deck, row, slide] = [doom.nodeId("deck:1"), doom.nodeId("row:1"), doom.nodeId("slide:1")] as const
const name = "deck/card"
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const definition = (v: number) => ({
  definition: name,
  kind: "block",
  v,
  props: { title: { type: "text", default: "Title" } },
  root: { type: "frame", name: "Card", children: [{ type: "shape", name: "Title" }] },
})
const drawn = (v: number): doom.TreeNode => ({
  type: "frame",
  name: "Card",
  props: {
    box: { x: 0, y: 0, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
    origin: { block: name, v, props: { title: "Q3" } },
  },
  children: [{ type: "shape", name: "Title" }],
})

type State = Readonly<Record<string, unknown>>
type Pending = { readonly once: string; readonly author: doom.Author; readonly writes: readonly doom.Write[] }
type Done = { readonly before: doom.Doom; readonly step: doom.Landed }
type World = {
  readonly server: doom.Doom
  readonly block2?: doom.NodeId | undefined
  readonly deleted?: Done | undefined
  readonly r?: Pending | undefined
  readonly removed?: Done | undefined
  readonly q?: Pending | undefined
  readonly qRemoved?: Done | undefined
  readonly p?: (Pending & { readonly root: doom.NodeId }) | undefined
}

function must(fold: doom.Doom | doom.Refusal): doom.Doom {
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  return fold
}

let minters = 0
const mint = () => {
  const prefix = `m${String((minters += 1))}`
  let made = 0
  return () => doom.nodeId(`${prefix}:${String((made += 1))}`)
}

function compiled(fold: doom.Doom, intents: readonly doom.Intent[]) {
  const made = doom.intentWrites(fold, intents, { mint: mint(), placement, starts })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

const land = (server: doom.Doom, pending: Pending, extra: Partial<doom.Landed> = {}) =>
  doom.applyEdit(server, { ...pending, ...extra, rev: doom.rev(server.rev + 1) })

function purged(fold: doom.Doom, root: doom.NodeId): doom.Doom {
  const gone = new Set([root, ...doom.descendantsOf(fold, root).map(({ id }) => id)])
  const json = doom.foldToJson(fold) as { nodes: Record<string, unknown>; revs: Record<string, unknown> }
  for (const id of gone) {
    delete json.nodes[id]
    delete json.revs[id]
  }
  return doom.readFold(JSON.parse(JSON.stringify(json)))!
}

it("replays every order of removing a saved block, deleting and purging its last layer, an offline place and a later save", async () => {
  assertJar(jarPath())
  const spec = topics(fileURLToPath(new URL("..", import.meta.url))).find(
    (topic: { name: string }) => topic.name === "deck-remove",
  )
  if (spec === undefined) throw new Error("no deck-remove model")
  const [dumped] = await dumpTopics([spec])
  if (dumped === undefined) throw new Error("no deck-remove graph")
  const graph = parseListDot(dumped.graph)
  const edges = edgesBySource(graph as never)
  const start = [...graph.states].find(([, state]) => state.b1 === "deck" && state.r === "idle" && state.p === "idle")
  if (start === undefined) throw new Error("no start state")

  const opened = must(
    doom.applyEdit(doom.emptyDoom, {
      author: person,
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
        { node: deck, prop: `definitions.${name}@1` as never, value: definition(1) },
      ],
    }),
  )
  const placed = must(
    land(opened, {
      once: "place",
      author: person,
      writes: compiled(opened, [{ op: "paste", piece: drawn(1), parent: slide }]),
    }),
  )
  const block1 = doom.childrenOf(placed, slide).at(-1)!.id

  let sent = 0
  function outcomes(world: World, action: string, next: State, state: string): World {
    const to = `${state}-${String((sent += 1))}`
    const { server } = world
    if (action === "Delete") {
      const pending = {
        once: `delete-${to}`,
        author: person,
        writes: [{ node: block1, prop: "parent" as const, value: null }],
      }
      const step = { ...pending, rev: doom.rev(server.rev + 1) }
      return { ...world, server: must(doom.applyEdit(server, step)), deleted: { before: server, step } }
    }
    if (action === "Restore") {
      const { before, step } = world.deleted!
      const writes = invert(before, server, step)
      return { ...world, server: must(land(server, { once: `restore-${to}`, author: person, writes })) }
    }
    if (action === "Purge") return { ...world, server: purged(server, block1) }
    if (action === "RemoveR" || action === "RemoveQ") {
      const uses = usesOf(server, name)
      expect(uses.layers, action).toBe(0)
      const drops = removable(server, name)
      const entries = Object.fromEntries(drops.map((v) => [`${name}@${String(v)}`, null]))
      const writes = drops.length === 0 ? [] : compiled(server, [{ op: "define", entries }])
      const author = action === "RemoveR" ? agentR : agentQ
      const pending = { once: `remove-${to}`, author, writes }
      return action === "RemoveR" ? { ...world, r: pending } : { ...world, q: pending }
    }
    if (action === "SendRemove" || action === "SendQ") {
      const step = {
        ...(action === "SendRemove" ? world.r! : world.q!),
        phase: "start" as const,
        rev: doom.rev(server.rev + 1),
      }
      const done = { before: server, step }
      const landed = must(doom.applyEdit(server, step))
      return action === "SendRemove"
        ? { ...world, server: landed, r: undefined, removed: done }
        : { ...world, server: landed, q: undefined, qRemoved: done }
    }
    if (action === "UndoR" || action === "UndoQ") {
      const { before, step } = (action === "UndoR" ? world.removed : world.qRemoved)!
      const writes = invert(before, server, step)
      const author = action === "UndoR" ? agentR : agentQ
      return { ...world, server: must(land(server, { once: `undo-remove-${to}`, author, writes })) }
    }
    if (action === "PlaceP") {
      const writes = compiled(server, [{ op: "paste", piece: drawn(1), parent: slide }])
      const root = writes.find(
        (write) => write.prop === "parent" && (write.value as doom.Props["parent"])?.id === slide,
      )!.node
      return { ...world, p: { once: `p-${to}`, author: person, writes, root } }
    }
    if (action === "SendPlace")
      return { ...world, server: must(land(server, world.p!)), block2: world.p!.root, p: undefined }
    if (action === "SaveS") {
      const v = Math.max(...versionsOf(server, name)) + 1
      expect(v, action).toBe(next.sV)
      const linked = world.block2 !== undefined && doom.propOf(server.nodes.get(world.block2), "origin") !== undefined
      const follow = linked
        ? [
            {
              target: world.block2!,
              base: drawn(doom.propOf(server.nodes.get(world.block2!), "origin")!.v ?? 1),
              next: drawn(v),
            },
          ]
        : []
      const drops = removable(server, name, new Set(follow.map(({ target }) => target)))
      const entries = {
        [`${name}@${String(v)}`]: definition(v) as never,
        ...Object.fromEntries(drops.map((old) => [`${name}@${String(old)}`, null])),
      }
      const writes = compiled(server, [{ op: "define", entries, follow }])
      return {
        ...world,
        server: must(land(server, { once: `save-${to}`, author: agentS, writes }, { phase: "start" })),
      }
    }
    throw new Error(action)
  }

  const check = (now: doom.Doom, next: State, world: World, action: string) => {
    const node = now.nodes.get(block1)
    const b1 = next.b1 as string
    if (b1 === "gone") expect(node, action).toBeUndefined()
    else {
      expect(doom.onDeck(now.nodes, block1), action).toBe(b1 === "deck")
      expect(doom.propOf(node, "origin") !== undefined, `${action} link`).toBe(next.linked)
    }
    const held = new Set(Object.keys(doom.propOf(doom.deckNode(now), "definitions") ?? {}))
    for (const each of now.nodes.values()) {
      const origin = doom.propOf(each, "origin")
      if (origin !== undefined && doom.onDeck(now.nodes, each.id))
        expect(held.has(`${origin.block}@${String(origin.v ?? 1)}`), `${action} names a gone version`).toBe(true)
    }
    const p = next.placed as number
    if (p === 0) expect(world.block2, action).toBeUndefined()
    else expect(doom.propOf(now.nodes.get(world.block2!), "origin")?.v, action).toBe(p === 99 ? undefined : p)
    expect([...held].toSorted(), action).toEqual((next.defs as number[]).toSorted().map((v) => `${name}@${String(v)}`))
    const reread = doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(now))))
    expect(JSON.stringify(doom.foldToJson(reread!)), action).toBe(JSON.stringify(doom.foldToJson(now)))
  }

  const seen = new Set<string>()
  const expanded = new Set<string>()
  function replay(state: string, world: World, path: string) {
    if (expanded.has(state)) return
    expanded.add(state)
    for (const edge of edges.get(state) ?? []) {
      seen.add(`${edge.from}:${edge.action}:${edge.to}`)
      const next = graph.states.get(edge.to)
      if (next === undefined) throw new Error("missing target state")
      const where = `${path} ${edge.action}`
      const after = outcomes(world, edge.action, next, edge.to)
      check(after.server, next, after, where)
      replay(edge.to, after, where)
    }
  }
  replay(start[0], { server: placed }, "")
  expect(seen.size).toBe(graph.edges.length)
  expect(seen.size).toBeGreaterThanOrEqual(100)
}, 120_000)
