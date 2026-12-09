import * as doom from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"
import { healEdit, healerOf } from "./doom-heal.js"
import type { Synced } from "./doom-deck-types.js"
import { at, card, deckNode, frame, start } from "./testing/offline-tabs.js"

const theme = style("clinical")!.theme
const wide = { w: 1920, h: 1080 }

function landed(fold: doom.Doom, writes: readonly doom.Write[]): doom.Doom {
  const next = doom.applyEdit(fold, {
    once: `e${String(fold.rev)}`,
    author: { kind: "person", id: "t" },
    writes,
    rev: doom.rev(fold.rev + 1),
  })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

const bound = landed(landed(doom.emptyDoom, start.writes), [
  { node: deckNode, prop: "theme", value: theme },
  { node: deckNode, prop: "size", value: wide },
  { node: frame, prop: "radius", value: variablesOf(theme, wide)["radius.card"] },
  { node: frame, prop: "bound", value: { radius: "radius.card" } },
])

function counted(fold: () => doom.Doom) {
  const seen = { scans: 0, waiting: false }
  const healer = healerOf({
    server: () => {
      seen.scans += 1
      return fold()
    },
    edits: () => true,
    waiting: () => seen.waiting,
    send: () => Promise.resolve({ ok: true, rev: 0 }),
    once: () => "heal",
    author: { kind: "person", id: "t" },
    reach: () => Promise.resolve(true),
    catchUp: () => Promise.resolve(),
    thrown: () => ({ ok: true }) as Synced,
    pause: () => Promise.resolve(),
    kick: () => undefined,
  })
  return { seen, healer }
}

it("looks for stale bound fields once when a tab opens, never on an ordinary incoming edit, and again after a look change", () => {
  let server = bound
  const { seen, healer } = counted(() => server)
  expect(healer.wanted()).toBe(false)
  expect(seen.scans).toBe(1)
  for (let at = 0; at < 20; at += 1) {
    const edit = {
      once: `r${String(at)}`,
      author: { kind: "person", id: "o" },
      writes: [{ node: deckNode, prop: "name", value: `Deck ${String(at)}` }],
    } as doom.Edit
    const before = server
    server = landed(server, edit.writes)
    healer.folded(before, edit)
    expect(healer.wanted()).toBe(false)
  }
  expect(seen.scans).toBe(1)
  const look = {
    once: "look",
    author: { kind: "person", id: "o" },
    writes: [{ node: deckNode, prop: "values.radius.card" as never, value: 30 }],
  } as doom.Edit
  const before = server
  server = landed(server, look.writes)
  healer.folded(before, look)
  expect(healer.wanted()).toBe(true)
  expect(seen.scans).toBe(2)
})

it("keeps the heal owed while the tab's own queue waits, so a queued edit that lands at an older look is still healed", () => {
  const stale = landed(bound, [{ node: deckNode, prop: "values.radius.card" as never, value: 30 }])
  const { seen, healer } = counted(() => stale)
  seen.waiting = true
  expect(healer.wanted()).toBe(false)
  expect(seen.scans).toBe(0)
  expect(healer.due()).toBe(true)
  seen.waiting = false
  expect(healer.wanted()).toBe(true)
})

it("heals a block's bound fields to an agent's deck value without unlinking the block or marking a field as set by hand", () => {
  const origin = { block: "kpi", props: { value: "12" } }
  const linked = landed(bound, [
    { node: frame, prop: "origin", value: origin },
    { node: card, prop: "parent", value: at(frame) },
    { node: card, prop: "radius", value: variablesOf(theme, wide)["radius.card"] },
    { node: card, prop: "bound", value: { radius: "radius.card" } },
  ])
  const valued = landed(linked, [{ node: deckNode, prop: "values.radius.card" as never, value: 30 }])
  const edit = healEdit(valued, () => "heal", { kind: "person", id: "t" })!
  expect(new Set(edit.writes.map((write) => write.prop))).toEqual(new Set(["radius", "bound"]))
  expect(edit.writes.filter((write) => write.prop === "bound").every((write) => write.base !== undefined)).toBe(true)
  const healed = landed(valued, edit.writes)
  expect(doom.propOf(healed.nodes.get(frame), "origin")).toEqual(origin)
  expect([frame, card].map((node) => doom.propOf(healed.nodes.get(node), "radius"))).toEqual([30, 30])
  expect([frame, card].map((node) => doom.propOf(healed.nodes.get(node), "bound"))).toEqual([
    { radius: "radius.card" },
    { radius: "radius.card" },
  ])
  expect([...healed.nodes.values()].filter((node) => "hand" in node)).toEqual([])
  expect(doom.staleBindings(healed, variablesOf(theme, wide, doom.deckOf(healed).values))).toEqual([])
})
