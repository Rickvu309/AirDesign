import * as doom from "@airdesign/doom"
import { invert } from "@airdesign/doom/testing"
import { healEdit } from "@airdesign/live"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/deck-values/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]
type State = Readonly<Record<string, unknown>>

const id = doom.nodeId
const [deckNode, row, slide, frame, card] = [id("dv:1"), id("dv:2"), id("dv:3"), id("dv:4"), id("dv:5")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const styles = [style("clinical")!.theme, style("editorial")!.theme] as const
const sizes = [
  { w: 1920, h: 1080, product: "deck" as const },
  { w: 1440, h: 1080, product: "deck" as const },
] as const
const plainSize = ({ w, h }: doom.ProductSize) => ({ w, h })
const ownOne = { 1: 12, 2: 6 } as const
const ownTwo = 40
const tabA: doom.Author = { kind: "person", id: "tab-a" }
const writer: doom.Author = { kind: "person", id: "writer-b" }
const agent: doom.Author = { kind: "person", id: "agent" }
const measure = doom.measureWith({})

const resolved = (theme: doom.Theme, size: doom.ProductSize, values?: doom.DeckValues) =>
  variablesOf(theme, size, values)
const plain = resolved(styles[0], sizes[0])

const start: doom.Edit = {
  once: "start",
  author: tabA,
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: styles[0] },
    { node: deckNode, prop: "size", value: plainSize(sizes[0]) },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    { node: frame, prop: "type", value: "frame" },
    { node: frame, prop: "parent", value: at(slide) },
    { node: card, prop: "type", value: "shape" },
    { node: card, prop: "parent", value: at(slide) },
    { node: frame, prop: "radius", value: plain["radius.card"] },
    {
      node: frame,
      prop: "box",
      value: { x: 0, y: 0, w: plain["layout.region.body.w"], h: 50, rotation: 0, flipH: false, flipV: false },
    },
    {
      node: frame,
      prop: "layout",
      value: { mode: "row", gap: plain["gap.group"], padding: { t: 0, r: 0, b: 0, l: 0 }, align: "top-left" },
    },
    {
      node: frame,
      prop: "bound",
      value: { radius: "radius.card", "layout.gap": "gap.group", "box.w": "layout.region.body.w" },
    },
  ],
}

const opensOutOfStep: doom.Edit = {
  ...start,
  writes: start.writes.map((write) =>
    write.node === frame && write.prop === "radius"
      ? { ...write, value: resolved(styles[1], sizes[0])["radius.card"] }
      : write,
  ),
}

function must<T>(made: T | doom.Refusal): T {
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

const landedOn = (fold: doom.Doom, edit: doom.Edit) =>
  must(doom.applyEdit(fold, { ...edit, rev: doom.rev(fold.rev + 1) }))

function withRebound(fold: doom.Doom, writes: readonly doom.Write[], only?: ReadonlySet<doom.NodeId>) {
  const held = must(doom.applyEdit(fold, { once: "probe", author: agent, writes, rev: doom.rev(fold.rev + 1) }))
  const { theme, size, values } = doom.deckOf(held)
  const rebound = doom.reboundWrites(held, resolved(theme, size, values), only)
  const stamped = doom.onTop(held, { once: "probe", author: agent, writes: rebound }).writes
  return [
    ...writes,
    ...rebound.map((write, at) => (doom.props[write.prop as doom.PropName].conflict === "base" ? stamped[at]! : write)),
  ]
}

const stroke = "part.slice.series.7"

const cell = (name: string, value: number | null): doom.Write => ({
  node: deckNode,
  prop: `values.${name}` as never,
  value,
})

function compiled(fold: doom.Doom, intent: doom.Intent): readonly doom.Write[] {
  const made = doom.intentWrites(fold, [intent], {
    mint: () => id("dv:9"),
    placement: placementRules,
    starts: startRules,
  })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  return made.writes
}

type Held = { readonly edit: doom.Edit; readonly before?: doom.Doom; readonly landed?: doom.Landed }
type World = { server: doom.Doom; a?: Held; b?: Held; turn: number }
type Reached = { readonly route: readonly Edge[]; readonly world: World }

function act(world: World, action: string): World {
  const { server } = world
  const once = `${action}-${String((world.turn += 1))}`
  if (action === "Switch") {
    const theme = styles[1 - styles.findIndex((each) => doom.sameValue(each, doom.deckOf(server).theme))]!
    const landed = must(
      doom.land(server, compiled(server, { op: "variables", theme }), {
        author: tabA,
        once,
        measure,
        starts: startRules,
        variables: variablesOf,
      }),
    )
    return { ...world, a: { edit: landed.edit } }
  }
  if (action === "SendSwitch") {
    const next = landedOn(server, world.a!.edit)
    return { ...world, server: next, a: { ...world.a!, before: server, landed: { ...world.a!.edit, rev: next.rev } } }
  }
  if (action === "UndoSwitch") {
    const { landed, before } = world.a!
    const undone = must(
      doom.undo(
        server,
        { step: landed!, before: before! },
        { author: tabA, once, measure, owned: new Set([landed!.rev]), variables: variablesOf },
      ),
    )
    return { ...world, server: undone.edit.writes.length === 0 ? server : landedOn(server, undone.edit) }
  }
  if (action === "SetOwn")
    return {
      ...world,
      b: {
        edit: { once, author: writer, writes: withRebound(server, [cell("radius.card", ownOne[1])], new Set([frame])) },
      },
    }
  if (action === "SendOwn") {
    const next = landedOn(server, world.b!.edit)
    return { ...world, server: next, b: { ...world.b!, before: server, landed: { ...world.b!.edit, rev: next.rev } } }
  }
  if (action === "UndoOwn") {
    const { landed, before } = world.b!
    const back = invert(before!, server, landed!)
    if (back.length === 0) return world
    return { ...world, server: landedOn(server, { once, author: writer, writes: withRebound(server, back) }) }
  }
  if (action === "AgentResizes") {
    const writes = withRebound(server, compiled(server, { op: "variables", size: plainSize(sizes[1]) }))
    return { ...world, server: landedOn(server, { once, author: agent, writes }) }
  }
  if (action === "AgentSetsSame")
    return {
      ...world,
      server: landedOn(server, { once, author: agent, writes: withRebound(server, [cell("radius.card", ownOne[2])]) }),
    }
  if (action === "AgentSetsOther")
    return {
      ...world,
      server: landedOn(server, { once, author: agent, writes: withRebound(server, [cell("gap.group", ownTwo)]) }),
    }
  if (action === "AgentBindsStroke") {
    const color = resolved(doom.deckOf(server).theme, doom.deckOf(server).size)[stroke]
    const writes: doom.Write[] = [
      { node: card, prop: "strokes", value: [{ kind: "solid", color }] },
      { node: card, prop: "bound", value: { "strokes.0.color": stroke } },
    ]
    return { ...world, server: landedOn(server, { once, author: agent, writes }) }
  }
  if (action === "Heal") {
    const edit = healEdit(server, () => once, tabA)
    return edit === undefined ? world : { ...world, server: landedOn(server, edit) }
  }
  throw new Error(`no step for ${action}`)
}

function strokeOf(fold: doom.Doom) {
  const paint = doom.propOf(fold.nodes.get(card), "strokes")?.[0]
  return paint?.kind === "solid" ? paint.color : undefined
}

function seen(fold: doom.Doom) {
  const { theme, size, values } = doom.deckOf(fold)
  const s = styles.findIndex((each) => doom.sameValue(each, theme))
  const z = sizes.findIndex((each) => doom.sameValue(each, size))
  const own = values?.["radius.card"]
  const v1 = own === undefined ? 0 : own === ownOne[1] ? 1 : own === ownOne[2] ? 2 : -1
  const v2 = values?.["gap.group"] === undefined ? 0 : values["gap.group"] === ownTwo ? 3 : -1
  const node = fold.nodes.get(frame)
  const one = (want: number) => (want === 0 ? 10 + s : want)
  const field = (value: unknown, choices: Readonly<Record<number, unknown>>) =>
    Number(Object.entries(choices).find(([, each]) => each === value)?.[0] ?? -1)
  const styled = (name: string) => Object.fromEntries(styles.map((theme, at) => [at, resolved(theme, size)[name]]))
  return {
    s,
    z,
    v1,
    v2,
    f1: field(doom.propOf(node, "radius"), {
      ...Object.fromEntries(Object.entries(styled("radius.card")).map(([at, value]) => [10 + Number(at), value])),
      1: ownOne[1],
      2: ownOne[2],
    }),
    f2: field((doom.propOf(node, "layout") as { readonly gap?: unknown } | undefined)?.gap, {
      30: styled("gap.group")[0],
      3: ownTwo,
    }),
    f3: field(doom.propOf(node, "box")?.w, {
      20: resolved(styles[0], sizes[0])["layout.region.body.w"],
      21: resolved(styles[0], sizes[1])["layout.region.body.w"],
    }),
    f4: field(strokeOf(fold), {
      0: undefined,
      ...Object.fromEntries(styles.map((theme, at) => [40 + at, resolved(theme, size)[stroke]])),
    }),
    bound: doom.propOf(node, "bound"),
    wanted: one(v1),
  }
}

const shown = (state: State) => ({
  s: state.s,
  z: state.z,
  v1: state.v1,
  v2: state.v2,
  f1: state.f1,
  f2: state.f2,
  f3: state.f3,
  f4: state.f4,
})

async function replayed(named: (topic: { name: string }) => boolean, opened: doom.Edit, other: string) {
  const spec = topics(process.cwd()).find(named)
  if (spec === undefined) throw new Error("no spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const first = [...graph.states].find(
    ([, state]) =>
      state.a === "idle" &&
      state.b === "idle" &&
      state.other === other &&
      state.f1 === seen(landedOn(doom.emptyDoom, opened)).f1,
  )
  if (first === undefined) throw new Error("no start state")
  const start: World = { server: must(doom.applyEdit(doom.emptyDoom, { ...opened, rev: doom.rev(1) })), turn: 0 }
  const reached = new Map<string, Reached>([[first[0], { route: [], world: start }]])
  let checked = 0
  for (const [from, held] of reached) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const route = [...held.route, edge]
      const world = act(held.world, edge.action)
      const target = graph.states.get(edge.to)!
      const { bound, wanted: _wanted, ...got } = seen(world.server)
      const trail = `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`
      expect(got, trail).toEqual(shown(target))
      expect(bound, trail).toEqual({
        radius: "radius.card",
        "layout.gap": "gap.group",
        "box.w": "layout.region.body.w",
      })
      const reread = doom.readFold(JSON.parse(JSON.stringify(doom.foldToJson(world.server))))
      expect(JSON.stringify(doom.foldToJson(reread!)), trail).toBe(JSON.stringify(doom.foldToJson(world.server)))
      checked += 1
      if (!reached.has(edge.to)) reached.set(edge.to, { route, world })
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(reached.size).toBe(graph.states.size)
}

it("replays every edge of the deck values model through Doom and the tab's heal", async () => {
  await replayed((topic) => topic.name === "deck-values", start, "none")
}, 120_000)

it("replays every edge of a deck that opens with a bound field out of step through Doom and the tab's heal", async () => {
  await replayed((topic) => topic.name === "deck-values-open", opensOutOfStep, "opened")
}, 120_000)
