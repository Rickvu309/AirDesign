import { orderKeyBetween } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import fc from "fast-check"
import { describe, expect, it } from "vitest"
import { installIndexedDb } from "./browser-fixtures.js"
import { deleteDatabase } from "./device.js"
import { createDoomDeck, openDoomDeck } from "./doom-deck-open.js"
import { type DoomDeck } from "./doom-deck.js"
import { settled, shown, sameFold, type Queued } from "./doom-queue.js"
import { memoryDoomRemote, type DoomRemote } from "./doom-remote.js"
import { deviceStorage, memoryStorage } from "./doom-storage.js"
import { slowStore } from "./testing/browser-shelf.js"
import { words } from "./testing/offline-tabs.js"

const id = doom.nodeId
const [deckNode, row, slide] = [id("s:1"), id("s:2"), id("s:3")] as const
const shapes = [id("s:4"), id("s:5"), id("s:6")] as const
const at = (parent: doom.NodeId) => ({ id: parent, at: orderKeyBetween(null, null) })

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

async function replay(steps: readonly Step[]) {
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
  const undid = new Map<string, readonly doom.Write[]>()
  const yielded = (history: readonly doom.Landed[], once: string) =>
    undid
      .get(once)
      ?.every((write) =>
        history.some(
          (edit) =>
            edit.once.startsWith("theirs") &&
            edit.rev > (write.base ?? 0) &&
            edit.writes.some(({ node, prop }) => node === write.node && prop === write.prop),
        ),
      ) === true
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
    const landings = await shared.since({ deck: name, rev: 0 })
    if (!truth.ok || !landings.ok) throw new Error("server")
    const history = landings.edits as readonly doom.Landed[]
    const queued = new Set(queue.map((each) => each.edit.once))
    for (const once of pushed)
      expect(truth.fold.onces.has(once) || queued.has(once) || told.has(once) || yielded(history, once)).toBe(true)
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
      if (result.ok) {
        pushed.add(result.once)
        const writes = mine.pending().find((edit) => edit.once === result.once)?.writes
        if (writes !== undefined) undid.set(result.once, writes)
      }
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
}

describe("a deck's queue under any run of edits, landings, refusals and reopens", () => {
  it("keeps every edit until it lands or is told, and its view equals a replay of the kept queue", async () => {
    await fc.assert(fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 12 }), replay), { numRuns: 25 })
  }, 30_000)

  it("lets an undo leave quietly when another tab wrote its text first, even after the person types there again", async () => {
    await replay([
      { kind: "push", shape: 2, prop: "text", value: "a" },
      { kind: "theirs", shape: 0, value: "x" },
      { kind: "theirs", shape: 2, value: "x" },
      { kind: "undo" },
      { kind: "push", shape: 2, prop: "text", value: "a" },
      { kind: "push", shape: 0, prop: "text", value: "a" },
    ])
  })
})

type Closing =
  | { readonly kind: "push"; readonly shape: number; readonly value: string }
  | { readonly kind: "hold" }
  | { readonly kind: "release" }
  | { readonly kind: "mode"; readonly mode: Mode }
  | { readonly kind: "close" }

const closing: fc.Arbitrary<Closing> = fc.oneof(
  {
    arbitrary: fc.record({ kind: fc.constant("push" as const), shape: fc.nat(2), value: fc.constantFrom("a", "b") }),
    weight: 5,
  },
  { arbitrary: fc.constant({ kind: "hold" } as const), weight: 2 },
  { arbitrary: fc.constant({ kind: "release" } as const), weight: 1 },
  {
    arbitrary: fc.record({
      kind: fc.constant("mode" as const),
      mode: fc.constantFrom<Mode>("online", "offline", "one"),
    }),
    weight: 1,
  },
  { arbitrary: fc.constant({ kind: "close" } as const), weight: 2 },
)

async function sameTask() {
  for (let round = 0; round < 50; round += 1) await Promise.resolve()
}

const never = () => new Promise<never>(() => undefined)

function gone(open: () => boolean, remote: DoomRemote): DoomRemote {
  const quietAfterClose = Object.entries(remote).map(([key, call]) => [
    key,
    (...args: unknown[]) => (open() ? (call as (...args: unknown[]) => unknown)(...args) : never()),
  ])
  return Object.fromEntries(quietAfterClose) as DoomRemote
}

describe("a deck's device journal under any run of edits, slow journal writes and page closes", () => {
  it("holds every edit pushed before the page closed, unless the server has it, after the deck reopens", async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(closing, { minLength: 1, maxLength: 12 }), async (steps) => {
        const slow = slowStore()
        installIndexedDb(slow)
        decks += 1
        const name = `closing${String(decks)}`
        const shared = memoryDoomRemote(start)
        let page = 0
        const pageOf = (mode: Mode) => {
          const at = (page += 1)
          let now = mode
          const open = () => at === page
          const remote = gone(open, {
            ...shared,
            edit: async (body) => {
              if (now === "offline") throw new TypeError("offline")
              if (now === "one") now = "offline"
              return shared.edit(body)
            },
          })
          const pause = () => (open() ? Promise.resolve() : never())
          return {
            remote,
            set: (next: Mode) => (now = next),
            options: { client: `page${String(at)}`, storage: deviceStorage(name), pause, once: onces(at) },
          }
        }
        const onces = (at: number) => {
          let next = 0
          return () => `page${String(at)}-${String((next += 1))}`
        }
        let current = pageOf("online")
        const made = await createDoomDeck(current.remote, name, current.options)
        if (!made.ok) throw new Error("create")
        let mine: DoomDeck = made.deck
        let mode: Mode = "online"
        const pushed = new Set<string>()
        try {
          for (const each of steps) {
            if (each.kind === "push") {
              const result = mine.push([{ node: shapes[each.shape]!, prop: "text", value: words(each.value) }])
              if (result.ok && "once" in result) pushed.add(result.once)
              await sameTask()
            } else if (each.kind === "hold") slow.hold()
            else if (each.kind === "release") {
              slow.release()
              await quiet()
            } else if (each.kind === "mode") {
              mode = each.mode
              current.set(mode)
            } else {
              await sameTask()
              slow.drop()
              current = pageOf(mode)
              const again = await openDoomDeck(current.remote, name, current.options)
              if (!again.ok) throw new Error("reopen")
              mine = again.deck
              const truth = await shared.open({ deck: name })
              if (!truth.ok) throw new Error("server")
              const kept = new Set(mine.pending().map((edit) => edit.once))
              for (const once of pushed) expect(truth.fold.onces.has(once) || kept.has(once)).toBe(true)
            }
          }
        } finally {
          slow.drop()
          page += 1
          await deleteDatabase()
        }
      }),
      { numRuns: 40 },
    )
  }, 30_000)
})
