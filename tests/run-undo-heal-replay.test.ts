import { callTool } from "@airdesign/agent"
import { memoryDecks } from "@airdesign/agent/testing/evals"
import * as doom from "@airdesign/doom"
import { applyValuing } from "@airdesign/doom/testing"
import { placementRules, startRules, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/run-undo-heal/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseListDot, type ListGraph } from "./spec-graph.js"

type Edge = ListGraph["edges"][number]
type State = Readonly<Record<string, unknown>>

const id = doom.nodeId
const [deckNode, row, slide] = [id("rh:1"), id("rh:2"), id("rh:3")] as const
const cards = { 1: id("rh:4"), 2: id("rh:5") } as const
const at = (parent: doom.NodeId) => ({ id: parent, at: doom.orderKeyBetween(null, null) })
const styles = [style("clinical")!.theme, style("editorial")!.theme] as const
const wide = { w: 1920, h: 1080 }
const radii = styles.map((theme) => variablesOf(theme, wide)["radius.card"])
const own = 24
const byHand = 3
const person: doom.Author = { kind: "person", id: "tab" }
const measure = doom.measureWith({})
const deck = "replay"

const start: doom.Edit = {
  once: "start",
  author: person,
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: deckNode, prop: "theme", value: styles[0] },
    { node: deckNode, prop: "size", value: wide },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...Object.values(cards).flatMap((card): doom.Write[] => [
      { node: card, prop: "type", value: "frame" },
      { node: card, prop: "parent", value: at(slide) },
      { node: card, prop: "radius", value: radii[0] },
      { node: card, prop: "bound", value: { radius: "radius.card" } },
    ]),
  ],
}

function must<T>(made: T | doom.Refusal): T {
  if (doom.isRefusal(made)) throw new Error(JSON.stringify(made))
  return made
}

function world() {
  const first = must(doom.applyEdit(doom.emptyDoom, { ...start, rev: doom.rev(1) }))
  const host = memoryDecks(() => first, new Map([[deck, first]]))
  const [key] = [...host.decks.keys()]
  const fold = () => host.decks.get(key!)!
  const byPerson = (writes: readonly doom.Write[], once: string) => {
    const edit = { once, author: person, writes, readBase: fold().rev }
    host.decks.set(key!, must(applyValuing(fold(), { ...edit, rev: doom.rev(fold().rev + 1) })))
  }
  const landed = (writes: readonly doom.Write[], once: string, author: doom.Author, phase?: "start") =>
    must(
      doom.land(fold(), writes, {
        author,
        once,
        measure,
        starts: startRules,
        variables: variablesOf,
        ...(phase === undefined ? {} : { phase }),
      }),
    ).edit
  let turn = 0
  const act = async (action: string, to: State) => {
    const once = `${action}-${String((turn += 1))}`
    if (action === "Switch") {
      const theme = styles[1 - styles.findIndex((each) => doom.sameValue(each, doom.deckOf(fold()).theme))]!
      const made = doom.intentWrites(fold(), [{ op: "variables", theme }], {
        mint: () => id("rh:9"),
        placement: placementRules,
        starts: startRules,
      })
      if ("refused" in made) throw new Error(JSON.stringify(made))
      return byPerson(landed(made.writes, once, person).writes, once)
    }
    if (action === "Value") {
      const value = { node: deckNode, prop: "values.radius.card" as never, value: own }
      const held = must(applyValuing(fold(), { once, author: person, writes: [value], rev: doom.rev(fold().rev + 1) }))
      const { theme, size, values } = doom.deckOf(held)
      return byPerson([value, ...doom.reboundWrites(held, variablesOf(theme, size, values))], once)
    }
    if (action === "Hand")
      return byPerson(
        landed([{ node: cards[to.hand as 1 | 2], prop: "radius", value: byHand }], once, person).writes,
        once,
      )
    if (action === "Delete") {
      const agent = { kind: "agent" as const, id: "aira", run: "delete" }
      const writes = Object.values(cards).map((card) => ({ node: card, prop: "parent" as const, value: null }))
      expect(await host.edit(key!, landed(writes, once, agent, "start"))).toMatchObject({ ok: true })
      return
    }
    if (action === "Undo") {
      const undone = await callTool(
        "airdesign_undo_run",
        { deck: key, runId: "delete" },
        { agent: "aira", mint: () => "mint", once },
        host,
      )
      expect(undone.fields).toMatchObject({ ok: true })
      return
    }
    if (action === "Heal") return
    throw new Error(`no step for ${action}`)
  }
  return { fold, act }
}

const modelRadius = (radius: unknown) =>
  radius === radii[0] ? 10 : radius === radii[1] ? 11 : radius === own ? 30 : radius === byHand ? 3 : -1

function seen(fold: doom.Doom) {
  const s = styles.findIndex((each) => doom.sameValue(each, doom.deckOf(fold).theme))
  const card = (node: doom.NodeId) => fold.nodes.get(node)
  const each = (pick: (node: doom.NodeId) => unknown) => [pick(cards[1]), pick(cards[2])]
  return {
    s,
    v: doom.deckOf(fold).values?.["radius.card"] === own ? 30 : 0,
    f: each((node) => modelRadius(doom.propOf(card(node), "radius"))),
    b: each((node) => doom.sameValue(doom.propOf(card(node), "bound"), { radius: "radius.card" })),
    p: each((node) => doom.parentOf(card(node)) != null),
  }
}

const shown = (state: State) => ({ s: state.s, v: state.v, f: state.f, b: state.b, p: state.p })

it("replays every edge of the run undo heal model through the agent's undo tool and Doom", async () => {
  expect(new Set([...radii, own, byHand]).size).toBe(4)
  const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "run-undo-heal")
  if (spec === undefined) throw new Error("no run-undo-heal spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseListDot(dump.graph)
  const first = [...graph.states].find(
    ([, state]) => state.c === "idle" && state.switches === 0 && state.hand === 0 && state.v === 0,
  )
  if (first === undefined) throw new Error("no start state")
  const paths = new Map<string, Edge[]>([[first[0], []]])
  let checked = 0
  for (const [from, path] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const route = [...path, edge]
      const target = graph.states.get(edge.to)!
      if (!paths.has(edge.to)) paths.set(edge.to, route)
      if (target.lock !== "none") continue
      const { fold, act } = world()
      for (const each of route) await act(each.action, graph.states.get(each.to)!)
      const trail = `${route.map((each) => each.action).join(" ")} -> ${view.state(target)}`
      expect(seen(fold()), trail).toEqual(shown(target))
      checked += 1
    }
  }
  expect(checked).toBeGreaterThan(graph.edges.length / 2)
  expect(paths.size).toBe(graph.states.size)
}, 300_000)
