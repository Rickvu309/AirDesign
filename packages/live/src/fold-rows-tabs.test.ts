import * as doom from "@airdesign/doom"
import { foldToJson, testTheme } from "@airdesign/doom/testing"
import fc from "fast-check"
import { afterEach, beforeEach, expect, it } from "vitest"
import { installIndexedDb, traffic } from "./browser-fixtures.js"
import { deleteDatabase } from "./device.js"
import { openDoomDeck } from "./doom-deck-open.js"
import type { DoomRemote } from "./doom-remote.js"
import { deviceStorage } from "./doom-storage.js"
import { slowStore } from "./testing/browser-shelf.js"

const author: doom.Author = { kind: "agent", id: "agent", run: "run", name: "Agent" }
const slow = slowStore()

function deckOf(layers: number) {
  const grown = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: Array.from({ length: layers }, (_, at) => ({ type: "shape" as const, name: `Layer ${String(at)}` })),
      },
    ],
  })
  const layer = (at: number) => grown.ids[`Layer ${String(at % layers)}`]!
  return { fold: grown.doom, slide: grown.slides[0]!, layer }
}

const writesOf: Record<string, (deck: ReturnType<typeof deckOf>, at: number) => readonly doom.Write[]> = {
  rename: (deck, at) => [{ node: deck.layer(at), prop: "name", value: `Named ${String(at)}` }],
  insert: (deck, at) => [
    { node: doom.nodeId(`new:${String(at)}`), prop: "type", value: "shape" },
    {
      node: doom.nodeId(`new:${String(at)}`),
      prop: "parent",
      value: { id: deck.slide, at: doom.orderKeyBetween(null, null) },
    },
  ],
}

type Deck = ReturnType<typeof deckOf>

function landed(fold: doom.Doom, deck: Deck, at: number, kind = "rename"): doom.Doom {
  const next = doom.applyEdit(fold, {
    once: `edit-${String(at)}`,
    author,
    ...(at === 0 ? { phase: "start" as const } : {}),
    writes: writesOf[kind]!(deck, at),
    rev: doom.rev(fold.rev + 1),
  })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

async function tabOn(name: string, deck: Deck, kinds: readonly string[] = []) {
  const storage = deviceStorage(name)
  let fold = (await storage.read())!.fold!
  return {
    storage,
    fold: () => fold,
    hold: (next: doom.Doom) => (fold = next),
    catchUp(edits: number) {
      for (let at = fold.rev - deck.fold.rev; at < edits; at += 1) fold = landed(fold, deck, at, kinds[at])
      return fold
    },
  }
}

const ordered = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(ordered)
    : typeof value === "object" && value !== null
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([one], [two]) => (one < two ? -1 : 1))
            .map(([key, each]) => [key, ordered(each)]),
        )
      : value
const shown = (fold: doom.Doom | undefined) => JSON.stringify(fold && ordered(foldToJson(fold)))

beforeEach(() => {
  installIndexedDb(slow)
})
afterEach(async () => {
  slow.drop()
  await deleteDatabase()
})

const edits = 24

async function putsOf(layers: number, tabs: number) {
  const name = `burst-${String(layers)}-${String(tabs)}`
  const deck = deckOf(layers)
  await deviceStorage(name).write({ fold: deck.fold, queue: [] })
  const open = await Promise.all(Array.from({ length: tabs }, () => tabOn(name, deck)))
  const before = traffic.puts
  for (let at = 1; at <= edits; at += 1)
    for (const [index, tab] of open.entries())
      if (at === edits || at % tabs === index) await tab.storage.write({ fold: tab.catchUp(at) })
  const puts = traffic.puts - before
  expect(shown((await deviceStorage(name).read())?.fold)).toBe(shown(open[0]!.fold()))
  return puts
}

it.each([2, 5])("%i tabs that catch up a step apart write each changed layer once, at any deck size", async (tabs) => {
  const small = await putsOf(32, tabs)
  expect(small).toBeLessThanOrEqual(edits * 3)
  expect(await putsOf(600, tabs)).toBe(small)
})

it("a tab that is behind keeps the newer copy and still takes its own landed edit off the queue", async () => {
  const deck = deckOf(8)
  await deviceStorage("ahead").write({ fold: deck.fold, queue: [] })
  const [ahead, behind] = [await tabOn("ahead", deck), await tabOn("ahead", deck)]
  await behind.storage.write({
    queue: [{ edit: { once: "edit-0", author, writes: writesOf.rename!(deck, 0) }, after: [null] }],
  })
  await ahead.storage.write({ fold: ahead.catchUp(3) })
  await behind.storage.write({ fold: behind.catchUp(1), queue: [] })
  const unreachable = () => Promise.reject(new TypeError("offline"))
  const offline: DoomRemote = { create: unreachable, open: unreachable, since: unreachable, edit: unreachable }
  const reloaded = await openDoomDeck(offline, "ahead", { client: "a" })
  if (!reloaded.ok) throw new Error("the kept copy opens offline")
  expect(reloaded.deck.pending()).toEqual([])
  expect(reloaded.deck.view().nodes.get(deck.layer(0))?.name).toBe("Named 0")
  expect(shown(reloaded.deck.server())).toBe(shown(ahead.fold()))
})

it("a tab closed before its write commits leaves the copy whole, and the other tab writes on from it", async () => {
  const deck = deckOf(200)
  await deviceStorage("closed").write({ fold: deck.fold, queue: [] })
  const closing = await tabOn("closed", deck)
  slow.hold()
  void closing.storage.write({ fold: closing.catchUp(2) }).catch(() => undefined)
  for (let round = 0; round < 50; round += 1) await Promise.resolve()
  slow.drop()
  const [first, left] = [await tabOn("closed", deck), await tabOn("closed", deck)]
  expect(shown(first.fold())).toBe(shown(deck.fold))
  await first.storage.write({ fold: first.catchUp(1) })
  const before = traffic.puts
  await left.storage.write({ fold: left.catchUp(3) })
  expect(traffic.puts - before).toBe(5)
  expect(shown((await deviceStorage("closed").read())?.fold)).toBe(shown(left.fold()))
})

const reopened = (fold: doom.Doom, once: number): doom.Doom => {
  const { onces, ...rest } = foldToJson(fold) as { readonly onces: Readonly<Record<string, number>> }
  const kept = Object.fromEntries(Object.entries(onces).filter((_, at) => at !== once))
  return doom.readFold({ ...rest, onces: kept })!
}

it("a tab that opens the deck again at the copy's revision saves the copy it now holds", async () => {
  const deck = deckOf(8)
  await deviceStorage("again").write({ fold: deck.fold, queue: [] })
  const [other, opened] = [await tabOn("again", deck), await tabOn("again", deck)]
  await other.storage.write({ fold: other.catchUp(2) })
  opened.catchUp(2)
  const fold = opened.hold(reopened(opened.fold(), 0))
  const before = traffic.puts
  await opened.storage.write({ fold })
  expect(traffic.puts).toBeGreaterThan(before)
  expect(shown((await deviceStorage("again").read())?.fold)).toBe(shown(fold))
})

type Step = { readonly kind: "write" | "reload" | "reopen" | "older app"; readonly tab: number; readonly ahead: number }

it("never moves the copy back or mixes two revisions, however tabs catch up, reload, reopen and meet the older app", async () => {
  const step: fc.Arbitrary<Step> = fc.record({
    kind: fc.constantFrom("write", "write", "write", "write", "reload", "reopen", "older app"),
    tab: fc.nat(2),
    ahead: fc.integer({ min: 1, max: 3 }),
  })
  let round = 0
  await fc.assert(
    fc.asyncProperty(
      fc.array(fc.constantFrom("rename", "insert"), { minLength: 6, maxLength: 12 }),
      fc.array(step, { minLength: 4, maxLength: 24 }),
      async (kinds, steps) => {
        const name = `mix-${String((round += 1))}`
        const deck = deckOf(5)
        await deviceStorage(name).write({ fold: deck.fold, queue: [] })
        const tabs = await Promise.all([0, 1, 2].map(() => tabOn(name, deck, kinds)))
        const wrote = new Set([shown(deck.fold)])
        let stored: number = deck.fold.rev
        for (const { kind, tab, ahead } of steps) {
          if (kind === "reload") {
            tabs[tab] = await tabOn(name, deck, kinds)
            continue
          }
          const mine = tabs[tab]!
          const next = mine.catchUp(Math.min(mine.fold().rev - deck.fold.rev + ahead, kinds.length))
          if (kind === "reopen") mine.hold(reopened(next, ahead))
          wrote.add(shown(mine.fold()))
          await (kind === "older app" ? deviceStorage(name) : mine.storage).write({ fold: mine.fold() })
          const kept = (await deviceStorage(name).read())?.fold
          expect(wrote).toContain(shown(kept))
          if (kind !== "older app") expect(kept!.rev).toBeGreaterThanOrEqual(stored)
          stored = kept!.rev
        }
      },
    ),
    { numRuns: 80 },
  )
})
