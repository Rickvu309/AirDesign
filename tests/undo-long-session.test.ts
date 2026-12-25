import { getHeapStatistics, setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"
import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { expect, it } from "vitest"
import { at, id, nudge, slide, start, tabs, xOf } from "../packages/live/src/testing/offline-tabs.js"

const layers = 2000
const edits = 70

const crowdedDeck: doom.Edit = {
  ...start,
  writes: [
    ...start.writes,
    ...Array.from({ length: layers }, (_, n) => id(`l:${String(n + 1)}`)).flatMap((node): doom.Write[] => [
      { node, prop: "type", value: "shape" },
      { node, prop: "parent", value: at(slide) },
    ]),
  ],
}

setFlagsFromString("--expose-gc")
const collectGarbage = runInNewContext("gc") as () => void

function heldBytes(): number {
  collectGarbage()
  return getHeapStatistics().used_heap_size
}

function paintAndKeep(deck: DoomDeck) {
  for (const { nodes, onces } of [deck.view(), deck.server()])
    expect([...nodes, ...onces].length).toBeGreaterThan(layers)
}

const withoutRevs = (view: doom.Doom) => [...view.nodes.values()].map((node) => ({ ...node, rev: 0 }))

async function nudged(deck: DoomDeck, from: number, saves: boolean) {
  for (let x = from; x < from + edits; x += 1) {
    expect(deck.push(nudge(x)).ok).toBe(true)
    paintAndKeep(deck)
    if (saves) expect(await deck.sync()).toEqual({ ok: true })
    paintAndKeep(deck)
  }
}

for (const saves of [true, false])
  it(`a long session on a large deck ${saves ? "online" : "offline"} holds a small part of the deck for each step, and undo goes back to its first step and redo to its last`, async () => {
    const { mine, theirs, cut } = await tabs(crowdedDeck)
    cut.off = !saves
    await nudged(mine, 1, saves)
    const before = heldBytes()
    await nudged(mine, 1 + edits, saves)
    expect((heldBytes() - before) / edits).toBeLessThan(25_000)

    const last = withoutRevs(mine.view())
    for (let x = edits * 2 - 1; x >= 0; x -= 1) {
      expect(mine.undo().ok).toBe(true)
      expect(xOf(mine.view())).toBe(x)
    }
    expect(mine.undo()).toEqual({ ok: false, reason: "nothing" })
    for (let x = 1; x <= edits * 2; x += 1) expect(mine.redo().ok).toBe(true)
    expect(withoutRevs(mine.view())).toEqual(last)
    cut.off = false
    expect(await mine.sync()).toEqual({ ok: true })
    await theirs.catchUp()
    expect(withoutRevs(theirs.view())).toEqual(last)
  })
