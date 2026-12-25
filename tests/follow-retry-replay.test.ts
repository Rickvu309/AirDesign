import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage, type DoomRemote } from "@airdesign/live"
import type { DoomLanded } from "@airdesign/catalog"
import { expect, it, vi } from "vitest"
import { topics } from "../tooling/specs/check-specs.mjs"
import * as view from "../specs/follow-retry/view.mjs"
import { dumpTopics } from "./spec-dump.js"
import { parseDot, type Graph } from "./spec-graph.js"

type State = NonNullable<ReturnType<Graph["states"]["get"]>>
type Edge = Graph["edges"][number]
type Settle = "Answer" | "Over" | "Refuse" | "Lose"
type Read = { readonly wait: boolean; readonly rev: number; quiet: boolean; settle: (how: Settle) => void }
type Send = { readonly land: () => Promise<DoomLanded>; quiet: boolean; readonly take: () => void; lose: () => void }

const node = doom.nodeId("s:1")
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [{ node, prop: "type", value: "deck" }],
}
const other: doom.Edit = {
  once: "other",
  author: { kind: "person", id: "other" },
  writes: [{ node, prop: "name", value: "Theirs" }],
}

const shown = ({ again: _again, ...rest }: State) => rest

async function replay(initial: State, route: readonly { readonly edge: Edge; readonly target: State }[]) {
  const shared = memoryDoomRemote(start)
  let read: Read | undefined
  const sends: Send[] = []
  const pauses: (() => void)[] = []
  let faults = 0
  let fails = 0
  let others = 0
  let deaths = 0
  let took = false
  let head = 0
  const remote: DoomRemote = {
    ...shared,
    since(body, signal) {
      if (signal === undefined) return shared.since(body)
      const own = new AbortController()
      const both = AbortSignal.any([signal, own.signal])
      return new Promise((resolve, reject) => {
        const current: Read = { wait: body.wait === true, rev: body.rev, quiet: false, settle: () => undefined }
        read = current
        const done = () => {
          if (read === current) read = undefined
        }
        const forward = () =>
          shared.since(body, both).then(
            (answer) => {
              if (current.quiet) return
              done()
              resolve(answer)
            },
            (error: unknown) => {
              done()
              reject(error)
            },
          )
        both.addEventListener(
          "abort",
          () => {
            done()
            reject(both.reason)
          },
          { once: true },
        )
        current.settle = (how) => {
          if (how === "Answer") return void forward()
          done()
          if (how === "Over") resolve({ ok: true, deck: deck.deck, rev: doom.rev(head), role: "owner", edits: [] })
          else if (how === "Refuse") resolve({ ok: false, refusal: "session" })
          else reject(new TypeError("Failed to fetch"))
          own.abort()
        }
        if (current.wait) void forward()
      })
    },
    edit(body) {
      return new Promise((resolve, reject) => {
        const land = async () => {
          const answer = await shared.edit(body)
          if (answer.ok) head = Math.max(head, answer.rev)
          took = true
          return answer
        }
        const send: Send = {
          land,
          quiet: false,
          take: () => void land().then(resolve, reject),
          lose: () => reject(new TypeError("Failed to fetch")),
        }
        sends.push(send)
      })
    },
  }
  const opened = await createDoomDeck(remote, "follow-retry", {
    client: "tab",
    once: () => "mine",
    storage: memoryStorage(),
    pause: () =>
      new Promise<void>((resolve) => {
        const end = () => {
          const at = pauses.indexOf(end)
          if (at >= 0) pauses.splice(at, 1)
          resolve()
        }
        pauses.push(end)
      }),
  })
  if (!opened.ok) throw new Error(JSON.stringify(opened))
  const deck = opened.deck
  head = deck.server().rev
  const observe = () => ({
    q: deck.pending().length,
    pushed: deck.pending().length > 0 || deck.server().onces.has("mine"),
    s: sends.length > 0 ? "sending" : "idle",
    f:
      pauses.length > 0
        ? "paused"
        : read === undefined
          ? "none"
          : !read.wait
            ? "asking"
            : read.quiet || read.rev === head
              ? "held"
              : "answering",
    faults,
    fails,
    others,
    deaths,
    took,
    readQuiet: read?.quiet === true,
    sendQuiet: sends[0]?.quiet === true,
  })
  const reaches = (state: State, label: string) =>
    vi.waitFor(() => expect(observe(), label).toEqual(shown(state)), { interval: 1, timeout: 2_000 })
  const stop = new AbortController()
  const following = deck.follow(stop.signal)
  await reaches(initial, view.state(initial))
  let at = initial
  for (const { edge, target } of route) {
    const { action } = edge
    if (action === "Push") deck.push([{ node, prop: "name", value: "Mine" }])
    else if (action === "Answer" || action === "Over") read?.settle(action)
    else if (action === "Refuse" || action === "Lose") {
      faults += 1
      read?.settle(action)
    } else if (action === "DieUnheard" || action === "DieTaken") {
      deaths += 1
      if (read !== undefined) read.quiet = true
      if (sends[0] !== undefined) sends[0].quiet = true
      if (action === "DieTaken") await sends[0]?.land()
    } else if (action === "GiveUpRead") read?.settle("Lose")
    else if (action === "GiveUpSend") sends.shift()?.lose()
    else if (action === "Other") {
      others += 1
      const landed = await shared.edit({ deck: deck.deck, edit: other })
      if (!landed.ok) throw new Error(JSON.stringify(landed))
      head = landed.rev
    } else if (action === "Resume") pauses[0]?.()
    else if (action === "Taken") sends.shift()?.take()
    else if (action === "Failed") {
      fails += 1
      sends.shift()?.lose()
    } else throw new Error(`unknown step ${action}`)
    await reaches(target, `${view.state(at)} -${action}-> ${view.state(target)}`)
    at = target
  }
  stop.abort()
  for (const end of [...pauses]) end()
  await following
}

it("replays every follow retry edge through the device deck", async () => {
  const topic = topics(process.cwd()).find((topic: { name: string }) => topic.name === "follow-retry")
  if (topic === undefined) throw new Error("no follow-retry spec")
  const [dump] = await dumpTopics([topic])
  if (dump === undefined) throw new Error("no graph")
  const graph = parseDot(dump.graph)
  const start = [...graph.states].find(
    ([, state]) => state.pushed === false && state.others === 0 && state.f === "asking" && state.faults === 0,
  )
  if (start === undefined) throw new Error("no initial state")
  const [initialId, initial] = start
  const paths = new Map<string, { readonly edge: Edge; readonly target: State }[]>([[initialId, []]])
  let checked = 0
  for (const [id, path] of paths) {
    for (const edge of graph.edges.filter((edge) => edge.from === id)) {
      const target = graph.states.get(edge.to)!
      const route = [...path, { edge, target }]
      await replay(initial, route)
      checked += 1
      if (!paths.has(edge.to)) paths.set(edge.to, route)
    }
  }
  expect(checked).toBe(graph.edges.length)
  expect(paths.size).toBe(graph.states.size)
  expect(new Set(graph.edges.map((edge) => edge.action)).size).toBe(13)
}, 120_000)
