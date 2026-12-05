import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { createDoomDeck, openDoomDeck, type DoomDeck } from "./doom-deck.js"
import { settled, shown, sameFold, type Queued } from "./doom-queue.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { memoryStorage } from "./doom-storage.js"

const id = doom.nodeId
const [deckNode, row, slide] = [id("s:1"), id("s:2"), id("s:3")] as const
const shapes = [id("s:4"), id("s:5"), id("s:6")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "height",
  alignV: "top",
})

const start: doom.Edit = {
  once: "start",
  author: { kind: "person", id: "start" },
  writes: [
    { node: deckNode, prop: "type", value: "deck" },
    { node: row, prop: "type", value: "slideRow" },
    { node: row, prop: "parent", value: at(deckNode) },
    { node: slide, prop: "type", value: "slide" },
    { node: slide, prop: "parent", value: at(row) },
    ...shapes.flatMap((shape) => [
      { node: shape, prop: "type", value: "shape" } as const,
      { node: shape, prop: "parent", value: at(slide) } as const,
      { node: shape, prop: "text", value: words("start") } as const,
    ]),
  ],
}

type Mode = "online" | "offline" | "one"

type Step =
  | { readonly kind: "push"; readonly shape: number; readonly prop: "text" | "name"; readonly value: string }
  | { readonly kind: "theirs"; readonly shape: number; readonly value: string }
  | { readonly kind: "mode"; readonly mode: Mode }
  | { readonly kind: "undo" }
  | { readonly kind: "sync" }
  | { readonly kind: "reopen" }

const step: fc.Arbitrary<Step> = fc.oneof(
  {
    arbitrary: fc.record({
      kind: fc.constant("push" as const),
      shape: fc.nat(2),
      prop: fc.constantFrom("text" as const, "name" as const),
      value: fc.constantFrom("a", "b", "c"),
    }),
    weight: 5,
  },
  {
    arbitrary: fc.record({ kind: fc.constant("theirs" as const), shape: fc.nat(2), value: fc.constantFrom("x", "y") }),
    weight: 2,
  },
  {
    arbitrary: fc.record({
      kind: fc.constant("mode" as const),
      mode: fc.constantFrom<Mode>("online", "offline", "one"),
    }),
    weight: 2,
  },
  { arbitrary: fc.constant({ kind: "undo" } as const), weight: 1 },
  { arbitrary: fc.constant({ kind: "sync" } as const), weight: 1 },
  { arbitrary: fc.constant({ kind: "reopen" } as const), weight: 1 },
)

function steered(shared: DoomRemote) {
  let mode: Mode = "online"
  const remote: DoomRemote = {
    ...shared,
    edit: async (body) => {
      if (mode === "offline") throw new TypeError("offline")
      if (mode === "one") mode = "offline"
      return shared.edit(body)
    },
  }
  return { remote, set: (next: Mode) => (mode = next) }
}

const quiet = async () => {
  for (let round = 0; round < 6; round += 1) await new Promise((resolve) => setTimeout(resolve, 0))
}

let decks = 0

function options(client: string, storage: ReturnType<typeof memoryStorage>) {
  let next = 0
  return { client, storage, once: () => `${client}-${String((next += 1))}` }
}

describe("a deck's queue under any run of edits, landings, refusals and reopens", () => {
  it("keeps every edit until it lands or is told, and its view equals a replay of the kept queue", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), async (steps) => {
        decks += 1
        const name = `model${String(decks)}`
        const shared = memoryDoomRemote(start)
        const steer = steered(shared)
        const storage = memoryStorage()
        const made = await createDoomDeck(steer.remote, name, options("mine", storage))
        const other = await openDoomDeck(shared, name, options("theirs", memoryStorage()))
        if (!made.ok || !other.ok) throw new Error("open")
        let mine: DoomDeck = made.deck
        let opens = 0
        const pushed = new Set<string>()
        const told = new Set<string>()
        const check = async () => {
          await quiet()
          for (const notice of mine.notices()) told.add(notice.once)
          const queue: readonly Queued[] = storage.saved()?.queue ?? []
          const server = mine.server()
          expect(queue.map((each) => each.edit.once)).toEqual(mine.pending().map((edit) => edit.once))
          expect(sameFold(mine.view(), shown(server, queue))).toBe(true)
          expect(settled(server, queue)).toEqual(queue)
          const earlier = new Set<string>()
          for (const each of queue) {
            for (const name of [...each.after, ...(each.afterRead ?? []), each.follows ?? null])
              if (name !== null) expect(earlier.has(name) || server.onces.has(name)).toBe(true)
            earlier.add(each.edit.once)
          }
          const truth = await shared.open({ deck: name })
          if (!truth.ok) throw new Error("server")
          const queued = new Set(queue.map((each) => each.edit.once))
          for (const once of pushed) expect(truth.fold.onces.has(once) || queued.has(once) || told.has(once)).toBe(true)
        }
        for (const each of steps) {
          if (each.kind === "push") {
            const shape = shapes[each.shape]!
            const value = each.prop === "text" ? words(each.value) : each.value
            const result = mine.push([{ node: shape, prop: each.prop, value }])
            if (result.ok && "once" in result) pushed.add(result.once)
          } else if (each.kind === "theirs") {
            other.deck.push([{ node: shapes[each.shape]!, prop: "text", value: words(each.value) }])
            expect(await other.deck.sync()).toEqual({ ok: true })
          } else if (each.kind === "mode") steer.set(each.mode)
          else if (each.kind === "undo") {
            const result = mine.undo()
            if (result.ok) pushed.add(result.once)
          } else if (each.kind === "sync") await mine.sync()
          else {
            await quiet()
            opens += 1
            const again = await openDoomDeck(steer.remote, name, options(`mine${String(opens)}`, storage))
            if (!again.ok) throw new Error("reopen")
            mine = again.deck
          }
          await check()
        }
        steer.set("online")
        await mine.sync()
        await check()
        expect(mine.pending()).toEqual([])
      }),
      { numRuns: 25 },
    )
  }, 30_000)
})
