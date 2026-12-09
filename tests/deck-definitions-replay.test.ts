import { fileURLToPath } from "node:url"
import * as doom from "@airdesign/doom"
import { invert, invertRun, placement, starts } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { assertJar, jarPath, topics } from "../tooling/specs/check-specs.mjs"
import { dumpTopics } from "./spec-dump.js"
import { edgesBySource, parseListDot } from "./spec-graph.js"

const tabA: doom.Author = { kind: "agent", id: "tab-a", run: "a" }
const tabB: doom.Author = { kind: "person", id: "tab-b" }
const person: doom.Author = { kind: "person", id: "person" }
const [deck, row, slide] = [doom.nodeId("deck:1"), doom.nodeId("row:1"), doom.nodeId("slide:1")] as const
const at = (id: doom.NodeId) => ({ id, at: doom.orderKeyBetween(null, null) })
const paint = (v: number) => [
  { kind: "solid" as const, color: { var: v === 1 ? ("accent1" as const) : ("accent2" as const) }, opacity: 1 },
]
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})
const definition = (v: number) => ({
  definition: "deck/card",
  kind: "block",
  v,
  props: { title: { type: "text", default: "Title" } },
  root: { type: "frame", name: "Card", children: [{ type: "shape", name: "Title" }] },
})
const drawn = (v: number, title: string): doom.TreeNode => ({
  type: "frame",
  name: "Card",
  props: {
    box: { x: 0, y: 0, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
    origin: { block: "deck/card", v, props: { title } },
  },
  children: [{ type: "shape", name: "Title", props: { fills: paint(v), text: words(title) } }],
})
const defining = (v: number): doom.Write => ({
  node: deck,
  prop: `definitions.deck/card@${String(v)}` as never,
  value: definition(v),
})

let minted = 0
const by = { mint: () => doom.nodeId(`n:${String((minted += 1))}`), placement, starts }

function landed(fold: doom.Doom, author: doom.Author, once: string, writes: readonly doom.Write[]) {
  return doom.applyEdit(fold, { author, once, writes, rev: doom.rev(fold.rev + 1) })
}

function must(fold: doom.Doom | doom.Refusal): doom.Doom {
  if (doom.isRefusal(fold)) throw new Error(JSON.stringify(fold))
  return fold
}

function compiled(fold: doom.Doom, intent: doom.Intent): readonly doom.Write[] {
  const made = doom.intentWrites(fold, [intent], by)
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

type Pending = { readonly once: string; readonly writes: readonly doom.Write[] }

it("replays every order of a definition replace, another tab's prop change, offline sends and undo", async () => {
  assertJar(jarPath())
  const spec = topics(fileURLToPath(new URL("..", import.meta.url))).find(
    (topic: { name: string }) => topic.name === "deck-definitions",
  )
  if (spec === undefined) throw new Error("no deck-definitions model")
  const [dumped] = await dumpTopics([spec])
  if (dumped === undefined) throw new Error("no deck-definitions graph")
  const graph = parseListDot(dumped.graph)
  const edges = edgesBySource(graph as never)
  const start = [...graph.states].find(([, state]) => state.orev === 0 && state.a === "idle" && state.b === "idle")
  if (start === undefined) throw new Error("no start state")

  const opened = must(
    landed(doom.emptyDoom, person, "start", [
      { node: deck, prop: "type", value: "deck" },
      { node: deck, prop: "theme", value: (await import("@airdesign/doom/testing")).testTheme },
      { node: deck, prop: "size", value: { w: 1920, h: 1080 } },
      { node: row, prop: "type", value: "slideRow" },
      { node: row, prop: "parent", value: at(deck) },
      { node: slide, prop: "type", value: "slide" },
      { node: slide, prop: "parent", value: at(row) },
      defining(1),
    ]),
  )
  const placed = must(
    landed(opened, person, "place", compiled(opened, { op: "paste", piece: drawn(1, "Q3"), parent: slide })),
  )
  const block = doom.childrenOf(placed, slide).at(-1)!.id
  const titleLayer = doom.childrenOf(placed, block)[0]!.id

  type World = {
    readonly server: doom.Doom
    readonly a?: Pending | undefined
    readonly b?: Pending | undefined
    readonly replaced?: { readonly before: doom.Doom; readonly step: doom.Landed }
    readonly undo?: "edit" | "run" | undefined
  }

  const seen = new Set<string>()
  function replay(name: string, world: World) {
    for (const edge of edges.get(name) ?? []) {
      seen.add(`${edge.from}:${edge.action}:${edge.to}`)
      const next = graph.states.get(edge.to)
      if (next === undefined) throw new Error("missing target state")
      for (const way of edge.action === "UndoReplace" ? (["edit", "run"] as const) : [world.undo])
        follow(edge, next, { ...world, undo: way })
    }
  }
  function follow(edge: { action: string; to: string }, next: Record<string, unknown>, world: World) {
    {
      const { server } = world
      let after: World = world
      const origin = doom.propOf(server.nodes.get(block), "origin")!
      const title = String(origin.props.title)
      if (edge.action === "ReplaceDefinition") {
        const holding = must(landed(server, person, "hold", [defining(2)]))
        const redraw = compiled(holding, { op: "rebuild", target: block, base: drawn(1, title), next: drawn(2, title) })
        after = { ...world, a: { once: `replace-${edge.to}`, writes: [defining(2), ...redraw] } }
      } else if (edge.action === "SendReplace") {
        const step = { ...world.a!, author: tabA, phase: "start" as const, rev: doom.rev(server.rev + 1) }
        const sent = doom.applyEdit(server, step)
        if (next.a === "idle") {
          expect(sent, edge.action).toMatchObject({ refused: "stale" })
          after = { server, b: world.b }
        } else after = { server: must(sent), b: world.b, replaced: { before: server, step } }
      } else if (edge.action === "ChangeTitle") {
        const v = origin.v ?? 1
        const redraw = compiled(server, { op: "rebuild", target: block, base: drawn(v, title), next: drawn(v, "Q4") })
        after = { ...world, b: { once: `title-${edge.to}`, writes: redraw } }
      } else if (edge.action === "SendTitle") {
        const sent = doom.applyEdit(server, { ...world.b!, author: tabB, rev: doom.rev(server.rev + 1) })
        if (next.b === "idle") {
          expect(sent, edge.action).toMatchObject({ refused: "stale" })
          after = { ...world, b: undefined }
        } else after = { ...world, server: must(sent), b: undefined }
      } else if (edge.action === "UndoReplace") {
        const { before, step } = world.replaced!
        const writes =
          world.undo === "run"
            ? invertRun(server, [{ ...step, replaced: doom.replacedBy(before, step) }]).writes
            : invert(before, server, step)
        after = { ...world, a: { once: `undo-${edge.to}`, writes } }
      } else if (edge.action === "SendUndo") {
        const sent = doom.applyEdit(server, {
          author: person,
          once: world.a!.once,
          writes: world.a!.writes,
          ...(world.undo === "run" ? { runUndo: { run: "a", undone: true } } : {}),
          rev: doom.rev(server.rev + 1),
        })
        if (next.a === "replaced") {
          expect(sent, edge.action).toMatchObject({ refused: "stale" })
          after = { ...world, a: undefined }
        } else after = { ...world, server: must(sent), a: undefined }
      } else throw new Error(edge.action)

      const now = after.server
      const held = doom.propOf(doom.deckNode(now), "definitions") ?? {}
      const nowOrigin = doom.propOf(now.nodes.get(block), "origin")!
      const layer = now.nodes.get(titleLayer)
      expect(nowOrigin.v ?? 1, edge.action).toBe(next.ver as never)
      expect(doom.propOf(layer, "fills"), edge.action).toEqual(paint(next.drawn as never))
      expect(doom.propOf(layer, "text")?.chars, edge.action).toBe(next.title as never)
      expect(String(nowOrigin.props.title), edge.action).toBe(next.title as never)
      const defs = next.defs as readonly number[]
      expect(Object.keys(held).sort(), edge.action).toEqual(defs.map((v) => `deck/card@${String(v)}`).sort())
      const reread = doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(now))))
      expect(JSON.stringify(doom.foldToJson(reread!)), edge.action).toBe(JSON.stringify(doom.foldToJson(now)))
      replay(edge.to, after)
    }
  }
  replay(start[0], { server: placed })
  expect(seen.size).toBe(graph.edges.length)
  expect(seen.size).toBeGreaterThanOrEqual(20)
}, 30_000)
