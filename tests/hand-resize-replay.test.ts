import * as doom from "@airdesign/doom"
import {
  block,
  placementRules,
  rebuildOf,
  redrawBlocks,
  refitBlocks,
  startRules,
  style,
  variablesOf,
} from "@airdesign/taste"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/hand-resize/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const theme = style("house")!.theme
const size = { w: 1920, h: 1080, product: "deck" as const }
const measure = doom.measureWith({})
const person: doom.Author = { kind: "person", id: "tab-a" }
const agent: doom.Author = { kind: "person", id: "agent" }
const other: doom.Author = { kind: "person", id: "other" }
let turn = 0
let minted = 0
const replayed = "bar"
const rowsOf = (south: number) => [
  ["North", 58],
  ["South", south],
  ["East", 9],
]
const printed = (d: number) => String(14 + 3 * d)
const typed = "14 pts"
const handFill = [{ kind: "solid" as const, color: { var: "text2" as const } }]

function must<T>(made: T | doom.Refusal): T {
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

type Step = { readonly step: doom.Landed; readonly before: doom.Doom }
type World = {
  server: doom.Doom
  root: doom.NodeId
  layer: doom.NodeId
  label: doom.NodeId
  placed: doom.Props["box"]
  resize?: Step
  resizeUndo?: Step
  retype?: Step
  retypeUndo?: Step
  run?: Step
  detach?: Step
  data: number
  saved: boolean
}

type Reached = { readonly route: readonly Edge[]; readonly world: World }

function landed(
  world: World,
  writes: readonly doom.Write[],
  author: doom.Author,
): Step & { readonly after: doom.Doom } {
  const landing = must(
    doom.land(world.server, writes, {
      author,
      once: `w-${String((turn += 1))}`,
      measure,
      starts: startRules,
      variables: variablesOf,
      refit: refitBlocks,
    }),
  )
  return { step: { ...landing.edit, rev: landing.after.rev }, before: world.server, after: landing.after }
}

function undone(world: World, { step, before }: Step): Step & { readonly after: doom.Doom } {
  const back = must(
    doom.undo(
      world.server,
      { step, before },
      {
        author: step.author,
        once: `u-${String((turn += 1))}`,
        measure,
        owned: new Set([step.rev]),
        variables: variablesOf,
        redraw: redrawBlocks,
      },
    ),
  )
  return { step: { ...back.edit, rev: back.after.rev }, before: world.server, after: back.after }
}

const labelOf = (fold: doom.Doom, root: doom.NodeId) =>
  doom.descendantsOf(fold, root).find((node) => doom.propOf(node, "name") === "Value: South")!.id

function fresh(): World {
  const empty = doom.doomFromTree({ theme, size, slides: [{ children: [] }] }).doom
  const slide = doom.slidesOf(empty)[0]!.id
  const world: World = {
    server: empty,
    root: slide,
    layer: slide,
    label: slide,
    placed: undefined as never,
    data: 0,
    saved: true,
  }
  const piece = block(replayed, { rows: rowsOf(14) }, { theme, size, room: {} })
  const made = doom.intentWrites(empty, [{ op: "paste", parent: slide, piece }], {
    mint: () => doom.nodeId(`p:${String((minted += 1))}`),
    placement: placementRules,
    starts: startRules,
  })
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  world.server = landed(world, made.writes, person).after
  world.root = doom.childrenOf(world.server, slide)[0]!.id
  world.layer = doom
    .descendantsOf(world.server, world.root)
    .find((node) => doom.propOf(node, "fills") !== undefined)!.id
  world.label = labelOf(world.server, world.root)
  world.placed = doom.propOf(world.server.nodes.get(world.root), "box")!
  return world
}

function act(world: World, action: string): World {
  if (action === "Resize") {
    const root = world.server.nodes.get(world.root)
    const box = doom.propOf(root, "box")!
    const sizing = doom.propOf(root, "sizing") ?? { w: "fixed" as const, h: "fixed" as const }
    const made = landed(
      world,
      [
        { node: world.root, prop: "box", value: { ...box, w: box.w - 200, h: box.h - 100 } },
        { node: world.root, prop: "sizing", value: { ...sizing, w: "fixed", h: "fixed" } },
      ],
      person,
    )
    const read = made.step.writes.every((write) => write.base === undefined || write.base <= made.before.rev)
    return { ...world, server: made.after, resize: made, saved: read }
  }
  if (action === "Undo") {
    const back = undone(world, world.resize!)
    return { ...world, server: back.after, resizeUndo: back }
  }
  if (action === "Redo") return { ...world, server: undone(world, world.resizeUndo!).after }
  if (action === "Retype") {
    const text = doom.propOf(world.server.nodes.get(world.label), "text")!
    const made = landed(world, [{ node: world.label, prop: "text", value: { ...text, chars: typed } }], person)
    return { ...world, server: made.after, retype: made }
  }
  if (action === "UndoRetype") {
    const back = undone(world, world.retype!)
    return { ...world, server: back.after, retypeUndo: back }
  }
  if (action === "RedoRetype") {
    const again = undone(world, world.retypeUndo!)
    return { ...world, server: again.after, retype: again }
  }
  if (action === "AgentSets") {
    const made = landed(world, [{ node: world.layer, prop: "fills", value: handFill }], agent)
    return { ...world, server: made.after, run: made }
  }
  if (action === "RunUndo") return { ...world, server: undone(world, world.run!).after }
  if (action === "Detach") {
    const made = landed(world, [{ node: world.root, prop: "radius", value: 12 }], other)
    return { ...world, server: made.after, detach: made }
  }
  if (action === "UndoDetach") return { ...world, server: undone(world, world.detach!).after }
  if (action === "DataChange") {
    const root = world.server.nodes.get(world.root)!
    const { w, h } = doom.propOf(root, "box")!
    const { base, next } = rebuildOf(
      doom.propOf(root, "origin")!,
      { rows: rowsOf(17) },
      { theme, size, room: { w, h } },
    )
    const made = doom.intentWrites(world.server, [{ op: "rebuild", target: world.root, base, next }], {
      mint: () => doom.nodeId(`d:${String((minted += 1))}`),
      placement: placementRules,
      starts: startRules,
      measure,
    })
    if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
    return { ...world, server: landed(world, made.writes, other).after, data: 1 }
  }
  throw new Error(`no step for ${action}`)
}

function labelSeen(world: World): number {
  const label = world.server.nodes.get(world.label)
  const chars = doom.propOf(label, "text")?.chars
  const marked = Object.keys(doom.propOf(label, "hand") ?? {}).some((field) => field.startsWith("text"))
  const origin = doom.propOf(world.server.nodes.get(world.root), "origin")
  const rows = (origin?.props as { rows: [string, number][] } | undefined)?.rows
  const d = rows === undefined ? world.data : rows[1]![1] === 17 ? 1 : 0
  if (chars === typed && marked) return 99
  return chars === printed(d) && !marked ? 20 + d : -1
}

function seen(world: World) {
  const root = world.server.nodes.get(world.root)
  const layer = world.server.nodes.get(world.layer)
  const sized = !doom.sameValue(
    [doom.propOf(root, "box")?.w, doom.propOf(root, "box")?.h],
    [world.placed.w, world.placed.h],
  )
  const marks = Object.keys(doom.propOf(root, "hand") ?? {}).filter((field) => field.startsWith("box."))
  return {
    z: sized ? 1 : 0,
    zm: marks.length > 0,
    hand: doom.sameValue(doom.propOf(layer, "fills"), handFill),
    m: doom.propOf(layer, "hand")?.fills === true,
    linked: doom.propOf(root, "origin") !== undefined,
    r: doom.propOf(root, "radius") === 12,
    saved: world.saved,
    t: labelSeen(world),
  }
}

it("replays every edge of the hand resize model through Doom's land, refit, undo and redraw", async () => {
  const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "hand-resize")
  if (spec === undefined) throw new Error("no hand-resize spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const first = [...graph.states].find(
    ([, state]) => state.a === "idle" && state.run === "idle" && state.d === 0 && state.l === "idle",
  )
  if (first === undefined) throw new Error("no start state")
  const reached = new Map<string, Reached>([[first[0], { route: [], world: fresh() }]])
  let checked = 0
  for (const [from, held] of reached) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const route = [...held.route, edge]
      const world = act(held.world, edge.action)
      const target = graph.states.get(edge.to)!
      const trail = `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`
      expect(seen(world), trail).toEqual({
        z: target.z,
        zm: target.zm,
        hand: target.f === 7,
        m: target.m,
        linked: target.linked,
        r: target.r,
        saved: target.saved,
        t: target.t,
      })
      checked += 1
      if (!reached.has(edge.to)) reached.set(edge.to, { route, world })
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(reached.size).toBe(graph.states.size)
}, 180_000)
