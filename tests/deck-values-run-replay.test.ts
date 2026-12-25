import { callTool, type Answer, type Session } from "@airdesign/agent"
import { evalDeckId, memoryDecks, type MemoryDecks } from "@airdesign/agent/testing/evals"
import * as doom from "@airdesign/doom"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/deck-values-run/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]
type State = Readonly<Record<string, unknown>>

const id = doom.nodeId
const [deckNode, row, slide, frame] = [id("dr:1"), id("dr:2"), id("dr:3"), id("dr:4")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const styles = [style("clinical")!.theme, style("editorial")!.theme] as const
const sizes = [
  { w: 1920, h: 1080, product: "deck" as const },
  { w: 1440, h: 1080, product: "deck" as const },
] as const
const plainSize = ({ w, h }: doom.ProductSize) => ({ w, h })
const own = { 1: 12, 2: 6 } as const
const person: doom.Author = { kind: "person", id: "tab" }
const measure = doom.measureWith({})
const plain = variablesOf(styles[0], sizes[0])

const start: doom.Edit = {
  once: "start",
  author: person,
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
    { node: frame, prop: "radius", value: plain["radius.card"] },
    {
      node: frame,
      prop: "box",
      value: { x: 0, y: 0, w: plain["layout.region.body.w"], h: 50, rotation: 0, flipH: false, flipV: false },
    },
    { node: frame, prop: "bound", value: { radius: "radius.card", "box.w": "layout.region.body.w" } },
  ],
}

function must<T>(made: T | doom.Refusal): T {
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

type World = {
  readonly decks: MemoryDecks
  readonly runs: Partial<Record<"one" | "two", string>>
  cleared?: { readonly step: doom.Landed; readonly before: doom.Doom }
  turn: number
}

const fold = (world: World) => world.decks.decks.get(evalDeckId as never)!

async function agent(world: World, who: "one" | "two" | "size", args: Readonly<Record<string, unknown>>, tool: string) {
  const session: Session = {
    agent: who,
    name: who,
    mint: () => `${who}${String(world.turn)}`,
    once: `${who}-${String((world.turn += 1))}`,
  }
  const answer: Answer = await callTool(tool, { deck: evalDeckId, ...args }, session, world.decks)
  if (!answer.ok) throw new Error(JSON.stringify(answer.fields))
  return answer
}

function personLands(world: World, intent: doom.Intent) {
  const server = fold(world)
  const made = doom.intentWrites(server, [intent], {
    mint: () => id("dr:9"),
    placement: placementRules,
    starts: startRules,
  })
  if ("refused" in made) throw new Error(JSON.stringify(made))
  const landing = must(
    doom.land(server, made.writes, {
      author: person,
      once: `person-${String((world.turn += 1))}`,
      measure,
      starts: startRules,
      variables: variablesOf,
    }),
  )
  world.decks.decks.set(evalDeckId as never, landing.after)
  return { step: { ...landing.edit, rev: landing.after.rev }, before: server }
}

async function act(world: World, action: string): Promise<void> {
  const set = (value: number) => `variables({ values: { "radius.card": ${String(value)} } }); 1`
  const run = async (who: "one" | "two", value: number) => {
    const runId = (await agent(world, who, { script: set(value) }, "airdesign_execute")).fields.runId as string
    await agent(world, who, { runId }, "airdesign_stop_run")
    return runId
  }
  if (action === "RunOne") world.runs.one = await run("one", own[1])
  else if (action === "RunTwo") world.runs.two = await run("two", own[2])
  else if (action === "UndoRunOne") await agent(world, "one", { runId: world.runs.one }, "airdesign_undo_run")
  else if (action === "UndoRunTwo") await agent(world, "two", { runId: world.runs.two }, "airdesign_undo_run")
  else if (action === "Clear") world.cleared = personLands(world, { op: "variables", values: { "radius.card": null } })
  else if (action === "UndoClear") {
    const server = fold(world)
    const undone = must(
      doom.undo(server, world.cleared!, {
        author: person,
        once: `undo-${String((world.turn += 1))}`,
        measure,
        owned: new Set([world.cleared!.step.rev]),
        variables: variablesOf,
      }),
    )
    if (undone.edit.writes.length > 0)
      world.decks.decks.set(
        evalDeckId as never,
        must(doom.applyEdit(server, { ...undone.edit, rev: doom.rev(server.rev + 1) })),
      )
  } else if (action === "Switch") {
    const theme = styles[1 - styles.findIndex((each) => doom.sameValue(each, doom.deckOf(fold(world)).theme))]!
    personLands(world, { op: "variables", theme })
  } else if (action === "Resize")
    await agent(
      world,
      "size",
      { script: `variables({ size: ${JSON.stringify(plainSize(sizes[1]))} }); 1` },
      "airdesign_execute",
    )
  else throw new Error(`no step for ${action}`)
}

function seen(server: doom.Doom) {
  const { theme, size, values } = doom.deckOf(server)
  const s = styles.findIndex((each) => doom.sameValue(each, theme))
  const z = sizes.findIndex((each) => doom.sameValue(each, size))
  const held = values?.["radius.card"]
  const v = held === undefined ? 0 : held === own[1] ? 1 : held === own[2] ? 2 : -1
  const node = server.nodes.get(frame)
  const radius = doom.propOf(node, "radius")
  const styled = styles.map((each) => variablesOf(each, size)["radius.card"])
  const f1 =
    radius === own[1]
      ? 1
      : radius === own[2]
        ? 2
        : styled.indexOf(radius as number) === -1
          ? -1
          : 10 + styled.indexOf(radius as number)
  const widths = sizes.map((each) => variablesOf(styles[0], each)["layout.region.body.w"])
  const w = doom.propOf(node, "box")?.w
  return {
    s,
    z,
    v,
    f1,
    f3: widths.indexOf(w as number) === -1 ? -1 : 20 + widths.indexOf(w as number),
    bound: doom.propOf(node, "bound"),
  }
}

it("replays every edge of the deck values run model through the agent's tools and a person's tab", async () => {
  const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "deck-values-run")
  if (spec === undefined) throw new Error("no deck-values-run spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const first = [...graph.states].find(
    ([, state]) => state.r1 === "none" && state.r2 === "none" && state.look === "none" && state.p === "idle",
  )
  if (first === undefined) throw new Error("no start state")
  const startFold = must(doom.applyEdit(doom.emptyDoom, { ...start, rev: doom.rev(1) }))
  const from = new Map<string, Edge[]>()
  for (const edge of graph.edges) from.set(edge.from, [...(from.get(edge.from) ?? []), edge])
  const paths = new Map<string, readonly Edge[]>([[first[0], []]])
  for (const [at, path] of paths)
    for (const edge of from.get(at) ?? []) if (!paths.has(edge.to)) paths.set(edge.to, [...path, edge])
  const left = new Set(graph.edges)
  const next = (at: string) => from.get(at)?.find((edge) => left.has(edge))
  for (const [at, path] of paths) {
    for (const unwalked of from.get(at) ?? []) {
      if (!left.has(unwalked)) continue
      const world: World = {
        decks: memoryDecks(() => startFold, new Map([[evalDeckId, startFold]])),
        runs: {},
        turn: 0,
      }
      const walked: string[] = []
      const ahead = [...path, unwalked]
      for (let edge = ahead.shift(); edge !== undefined; edge = ahead.shift() ?? next(edge.to)) {
        await act(world, edge.action)
        walked.push(edge.action)
        const target: State = graph.states.get(edge.to)!
        const { bound, ...got } = seen(fold(world))
        const trail = `${walked.join(" ")} -> ${view.state(target)}`
        expect(got, trail).toEqual({ s: target.s, z: target.z, v: target.v, f1: target.f1, f3: target.f3 })
        expect(bound, trail).toEqual({ radius: "radius.card", "box.w": "layout.region.body.w" })
        left.delete(edge)
      }
    }
  }
  expect(left.size).toBe(0)
  expect(paths.size).toBe(graph.states.size)
}, 600_000)
