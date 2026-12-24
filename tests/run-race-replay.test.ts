import { callTool, type Answer, type DeckHost } from "@airdesign/agent"
import { memoryDecks } from "@airdesign/agent/testing/evals"
import { catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/run-race/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseDot, type Graph } from "./spec-graph.js"

type State = Graph["states"] extends Map<string, infer S> ? S : never
type Edge = Graph["edges"][number]
type Name = "a" | "b"
type Held = { readonly at: number; readonly save: () => Promise<Answer> }

const execute = projectTools(catalog).find((tool) => tool.op === "execute")!.name

function signal() {
  let raise = () => {}
  const raised = new Promise<void>((resolve) => {
    raise = resolve
  })
  return { raise: () => raise(), raised }
}

const blank = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Slide",
        children: [
          {
            type: "shape",
            name: "Layer",
            props: { box: { x: 0, y: 0, w: 400, h: 200, rotation: 0, flipH: false, flipV: false } },
          },
        ],
      },
    ],
  }).doom

async function world(same: boolean) {
  const decks = memoryDecks(blank)
  const made = await decks.create(undefined, undefined, undefined, "deck")
  if (!made.ok) throw new Error("no deck")
  const { deck } = made
  const layer = [...made.fold.nodes.values()].find((node) => doom.propOf(node, "name") === "Layer")!.id
  const now = () => decks.decks.get(deck)!
  const calls: Record<Name, { phase: string; at: number; held?: Held }> = {
    a: { phase: "idle", at: 0 },
    b: { phase: "idle", at: 0 },
  }
  const boxes = { a: 100, b: 700 }
  let ver = 0
  let lost = false

  const open = async (name: Name) => {
    const paused = signal()
    const released = signal()
    const host: DeckHost = {
      ...decks,
      edit: async (id, edit) => {
        paused.raise()
        await released.raised
        return decks.edit(id, edit)
      },
    }
    const change = name === "b" && !same ? "opacity: 0.5" : `box: { x: ${String(boxes[name])} }`
    const answer = callTool(
      execute,
      { deck, script: `update({ target: "${layer}", ${change} })` },
      { agent: "claude", mint: () => `mint-${name}`, once: `call-${name}` },
      host,
    )
    const early = await Promise.race([paused.raised, answer])
    if (early !== undefined) throw new Error(JSON.stringify(early.fields))
    const save = () => {
      released.raise()
      return answer
    }
    calls[name] = { phase: "open", at: ver, held: { at: ver, save } }
  }

  const save = async (name: Name) => {
    const { held } = calls[name]
    if (held === undefined) throw new Error(`call ${name} is not open`)
    const before = now()
    const { ok, fields } = await held.save()
    const writesBox = name === "a" || same
    if (ok) {
      const layerNow = now().nodes.get(layer)
      if (writesBox) expect(doom.propOf(layerNow, "box")?.x).toBe(boxes[name])
      else expect(doom.propOf(layerNow, "opacity")).toBe(0.5)
      if (writesBox) {
        lost ||= held.at !== ver
        ver += 1
      }
    } else {
      expect(fields).toMatchObject({ refusal: "stale", node: layer, prop: "box" })
      expect(now()).toBe(before)
    }
    calls[name] = { phase: ok ? "saved" : "refused", at: held.at }
  }

  const steps: Readonly<Record<string, () => Promise<void>>> = {
    OpenA: () => open("a"),
    OpenB: () => open("b"),
    SaveA: () => save("a"),
    SaveB: () => save("b"),
  }
  return {
    act: async (action: string) => {
      const step = steps[action]
      if (step === undefined) throw new Error(`no action ${action}`)
      await step()
    },
    seen: () => ({
      same,
      callA: calls.a.phase,
      callB: calls.b.phase,
      ver,
      atA: calls.a.at,
      atB: calls.b.at,
      lost,
    }),
  }
}

it("replays every edge of two overlapping agent calls through the real execute", async () => {
  const spec = topics(process.cwd()).find((topic: { name: string }) => topic.name === "run-race")
  if (spec === undefined) throw new Error("no run-race spec")
  const [dump] = await dumpTopics([spec])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseDot(dump.graph)
  const starts = [...graph.states].filter(([, state]) => state.callA === "idle" && state.callB === "idle")
  expect(starts).toHaveLength(2)
  const paths = new Map<string, { readonly same: boolean; readonly route: readonly Edge[] }>(
    starts.map(([id, state]) => [id, { same: state.same === true, route: [] }]),
  )
  let checked = 0
  let refused = 0
  for (const [from, { same, route }] of paths) {
    for (const edge of graph.edges.filter((each) => each.from === from)) {
      const next = [...route, edge]
      if (!paths.has(edge.to)) paths.set(edge.to, { same, route: next })
      const target = graph.states.get(edge.to) as State
      const { act, seen } = await world(same)
      for (const each of next) await act(each.action)
      expect(seen(), `${next.map((each) => each.action).join(" ")} -> ${view.state(target)}`).toEqual(target)
      checked += 1
      if (target.callA === "refused" || target.callB === "refused") refused += 1
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
  expect(refused).toBeGreaterThan(0)
}, 60_000)
