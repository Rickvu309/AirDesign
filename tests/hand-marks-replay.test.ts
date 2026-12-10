import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { placementRules, startRules } from "@airdesign/taste"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/hand-marks/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]

const tabA: doom.Author = { kind: "person", id: "tab-a" }
const agent: doom.Author = { kind: "person", id: "agent" }
const tabB: doom.Author = { kind: "person", id: "tab-b" }
const measure = doom.measureWith({})
const box = { x: 0, y: 0, w: 400, h: 200, rotation: 0, flipH: false, flipV: false }
const paint = (name: "accent1" | "accent2" | "accent3" | "text2") => [{ kind: "solid" as const, color: { var: name } }]
const values = { 10: paint("accent1"), 11: paint("accent2"), 5: paint("accent3"), 7: paint("text2") } as const

const fades = { 10: 0.3, 11: 0.4, 5: 1, 7: 0.8 } as const

type Field = {
  readonly prop: "fills" | "opacity"
  readonly drawn: (f: 10 | 11) => object
  readonly set: (bar: doom.NodeId, f: 5 | 7) => readonly doom.Write[]
  readonly shown: (bar: doom.Node | undefined) => number
}

const fill: Field = {
  prop: "fills",
  drawn: (f) => ({ fills: values[f] }),
  set: (bar, f) => [{ node: bar, prop: "fills", value: values[f] }],
  shown: (bar) =>
    Number(Object.entries(values).find(([, each]) => doom.sameValue(each, doom.propOf(bar, "fills")))?.[0] ?? -1),
}

const fade: Field = {
  prop: "opacity",
  drawn: (f) => ({ opacity: fades[f] }),
  set: (bar, f) => [
    { node: bar, prop: "opacity", value: fades[f] },
    { node: bar, prop: "hand.opacity" as never, value: true },
  ],
  shown: (bar) => Number(Object.entries(fades).find(([, each]) => each === doom.propOf(bar, "opacity"))?.[0] ?? -1),
}

let field = fill

const drawing = (s: number): doom.TreeNode => ({
  type: "frame",
  name: "Bars",
  props: { box, origin: { block: "bars", props: { s } } },
  children: [{ type: "shape", name: "Bar", props: { box, ...field.drawn(s === 0 ? 10 : 11) } }],
})

function must<T>(made: T | doom.Refusal): T {
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

type Step = { readonly step: doom.Landed; readonly before: doom.Doom; readonly after: doom.Doom }
type World = {
  server: doom.Doom
  root: doom.NodeId
  bar: doom.NodeId
  turn: number
  a?: Step
  aUndone?: Step
  run?: Step
  released?: Step
  held?: readonly doom.Write[]
}

function fresh(): World {
  const placed = drawing(0)
  const tree = { ...placed, props: { ...(placed.props as object), hand: { block: true } } } as doom.TreeNode
  const server = doom.doomFromTree({ theme: testTheme, slides: [{ children: [tree] }] }).doom
  const root = doom.childrenOf(server, doom.slidesOf(server)[0]!.id)[0]!.id
  return { server, root, bar: doom.childrenOf(server, root)[0]!.id, turn: 0 }
}

function landed(world: World, writes: readonly doom.Write[], author: doom.Author): Step {
  const landing = must(
    doom.land(world.server, writes, { author, once: `w-${String((world.turn += 1))}`, measure, starts: startRules }),
  )
  return { step: { ...landing.edit, rev: landing.after.rev }, before: world.server, after: landing.after }
}

function undone(world: World, { step, before }: Step, author: doom.Author): Step {
  const back = must(
    doom.undo(
      world.server,
      { step, before },
      { author, once: `u-${String((world.turn += 1))}`, measure, owned: new Set([step.rev]) },
    ),
  )
  return { step: { ...back.edit, rev: back.after.rev }, before: world.server, after: back.after }
}

const after = (_: World, step: Step) => step.after

const styleOf = (world: World) => doom.propOf(world.server.nodes.get(world.root), "origin")!.props.s as number

function switched(world: World): readonly doom.Write[] {
  const s = styleOf(world)
  const made = doom.intentWrites(
    world.server,
    [{ op: "rebuild", target: world.root, base: drawing(s), next: drawing(1 - s) }],
    {
      mint: () => doom.nodeId(`b:${String((world.turn += 1))}`),
      placement: placementRules,
      starts: startRules,
    },
  )
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

function release(world: World): Step {
  const s = styleOf(world)
  const made = doom.intentWrites(
    world.server,
    [
      {
        op: "rebuild",
        target: world.root,
        base: drawing(s),
        next: drawing(s),
        release: { node: world.bar, fields: [field.prop] },
      },
    ],
    { mint: () => doom.nodeId(`r:${String((world.turn += 1))}`), placement: placementRules, starts: startRules },
  )
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return landed(world, made.writes, agent)
}

function act(world: World, action: string): World {
  if (action === "Send") {
    const a = landed(world, field.set(world.bar, 5), tabA)
    return { ...world, server: after(world, a), a }
  }
  if (action === "Undo") {
    const back = undone(world, world.a!, tabA)
    return { ...world, server: after(world, back), aUndone: back }
  }
  if (action === "Redo") {
    const again = undone(world, world.aUndone!, tabA)
    return { ...world, server: after(world, again) }
  }
  if (action === "AgentSets") {
    const run = landed(world, field.set(world.bar, 7), agent)
    return { ...world, server: after(world, run), run }
  }
  if (action === "RunUndo") return { ...world, server: after(world, undone(world, world.run!, agent)) }
  if (action === "Release") {
    const released = release(world)
    return { ...world, server: after(world, released), released }
  }
  if (action === "ReleaseUndo") return { ...world, server: after(world, undone(world, world.released!, agent)) }
  if (action === "HoldSwitch") return { ...world, held: switched(world) }
  if (action === "SendSwitch") {
    const send = (writes: readonly doom.Write[]) => {
      const edit = { once: `s-${String((world.turn += 1))}`, author: tabB, writes }
      const stamped = doom.onTop(world.server, edit).writes
      const kept = writes.map((write, at) => (write.base === undefined ? stamped[at]! : write))
      return doom.applyEdit(world.server, { ...edit, writes: kept, rev: doom.rev(world.server.rev + 1) })
    }
    const first = send(world.held!)
    return { ...world, server: doom.isRefusal(first) ? must(send(switched(world))) : first }
  }
  throw new Error(`no step for ${action}`)
}

function seen(world: World) {
  const bar = world.server.nodes.get(world.bar)
  const linked = doom.propOf(world.server.nodes.get(world.root), "origin") !== undefined
  return { s: linked ? styleOf(world) : -1, f: field.shown(bar), m: doom.propOf(bar, "hand")?.[field.prop] === true }
}

it.each([
  ["a fill, which the tab marks", fill],
  ["an opacity, sent with its mark as a writing tab sends it", fade],
])(
  "replays every edge of the hand marks model through Doom's land, undo and redraw, for %s",
  async (_, kind) => {
    field = kind
    const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "hand-marks")
    if (spec === undefined) throw new Error("no hand-marks spec")
    const [dump] = await dumpTopics([spec])
    if (dump === undefined) throw new Error("no graph")
    const graph = parseListDot(dump.graph)
    const first = [...graph.states].find(
      ([, state]) => state.a === "idle" && state.run === "idle" && state.b === "idle",
    )
    if (first === undefined) throw new Error("no start state")
    const paths = new Map<string, Edge[]>([[first[0], []]])
    let checked = 0
    for (const [from, path] of paths) {
      for (const edge of graph.edges.filter((each) => each.from === from)) {
        const route = [...path, edge]
        let world = fresh()
        for (const each of route) world = act(world, each.action)
        const target = graph.states.get(edge.to)!
        const trail = `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`
        expect(seen(world), trail).toEqual({ s: target.s, f: target.f, m: target.m })
        const reread = doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(world.server))))
        expect(JSON.stringify(doom.foldToJson(reread!)), trail).toBe(JSON.stringify(doom.foldToJson(world.server)))
        checked += 1
        if (!paths.has(edge.to)) paths.set(edge.to, route)
      }
    }
    expect(checked).toBe(graph.edges.length)
    expect(paths.size).toBe(graph.states.size)
  },
  120_000,
)

it.fails("draws an unmarked field when a style switch worked out while it was marked lands after an undo", () => {
  field = fill
  let world = fresh()
  for (const action of ["Send", "HoldSwitch", "Undo", "SendSwitch"]) world = act(world, action)
  expect(seen(world)).toEqual({ s: 1, f: 11, m: false })
})
