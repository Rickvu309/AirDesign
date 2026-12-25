import * as doom from "@airdesign/doom"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { createDoomDeck } from "./doom-deck-open.js"
import { httpDoomRemote, memoryDoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const card = doom.nodeId("s:1")
const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [{ node: card, prop: "type", value: "deck" }],
}
const tabs = 50
const workMilliseconds = 560
const editEveryMilliseconds = 240_000
const second = 1_000

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const seeded = (seed: number) => () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647

function busyServer() {
  const shared = memoryDoomRemote(start)
  const line: (() => Promise<void>)[] = []
  const server = { stalled: false, working: false }
  const work = () => {
    if (server.stalled || server.working || line.length === 0) return
    server.working = true
    setTimeout(() => {
      server.working = false
      void line.shift()!()
      work()
    }, workMilliseconds)
  }
  vi.stubGlobal(
    "fetch",
    (path: string, { body, signal }: { readonly body: string; readonly signal: AbortSignal }) =>
      new Promise<Response>((resolve, reject) => {
        signal.addEventListener("abort", () => reject(signal.reason))
        line.push(async () => {
          const asked = JSON.parse(body)
          if (!asked.wait)
            return resolve(Response.json(await (path.endsWith("/edit") ? shared.edit(asked) : shared.since(asked))))
          if (signal.aborted) return
          const hold = new AbortController()
          setTimeout(() => hold.abort(), 75 * second)
          void shared.since(asked, AbortSignal.any([signal, hold.signal])).then(
            (answer) => resolve(Response.json(answer)),
            async () => resolve(Response.json(await shared.since({ deck: asked.deck, rev: asked.rev }))),
          )
        })
        work()
      }),
  )
  return {
    shared,
    stall: (stalled: boolean) => {
      server.stalled = stalled
      work()
    },
  }
}

it("lets a busy server catch up within seven minutes of a 90 second stall, though it still does the work of requests the tabs gave up", async () => {
  const { shared, stall } = busyServer()
  const random = seeded(7)
  const stop = new AbortController()
  const decks = await Promise.all(
    Array.from({ length: tabs }, async (_, tab) => {
      const wire = httpDoomRemote(random)
      const made = await createDoomDeck({ ...shared, edit: wire.edit, since: wire.since }, `crowd${tab}`, {
        client: `tab${tab}`,
        storage: memoryStorage(),
      })
      if (!made.ok) throw new Error("open")
      const { deck } = made
      const edit = () => {
        deck.push([{ node: card, prop: "name", value: `Typed at ${Date.now()}` }])
        type()
      }
      const type = () => void setTimeout(edit, -Math.log(1 - random()) * editEveryMilliseconds)
      setTimeout(
        () => {
          void deck.follow(stop.signal)
          type()
        },
        random() * 75 * second,
      )
      return deck
    }),
  )
  const unsaved = () => decks.filter((deck) => deck.pending().length > 0).length
  await vi.advanceTimersByTimeAsync(300 * second)
  expect(unsaved()).toBeLessThanOrEqual(3)
  stall(true)
  await vi.advanceTimersByTimeAsync(90 * second)
  expect(unsaved()).toBeGreaterThan(10)
  stall(false)
  const counts: number[] = []
  for (let waited = 0; waited < 900; waited += 30) {
    await vi.advanceTimersByTimeAsync(30 * second)
    counts.push(unsaved())
  }
  expect(Math.max(...counts.slice(14))).toBeLessThanOrEqual(3)
  stop.abort()
}, 60_000)
