import { readDeckId, type SlideScreenshots } from "@airdesign/catalog"
import { nodeId } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { DeckScreenshots, leaseGrace, type Shelf, shelfOf } from "./deck-screenshots.js"

function deckOf(name: string): Shelf {
  const read = readDeckId(name)
  if (!read.ok) throw new Error(name)
  return shelfOf(read.deck, "owner@example.com")
}

const deck = deckOf("deck")
const slide = nodeId("t:3")
const key = "a".repeat(64)
const painted: SlideScreenshots = { keys: [{ slide, key }], images: [{ slide, key, type: "image/jpeg", data: "QUFB" }] }

describe("a device painter's lease on a deck", () => {
  it("answers a screenshot from a painter that holds a lease, with no editor tab open", async () => {
    const screenshots = new DeckScreenshots()
    const painter = new AbortController()
    const asked = screenshots.lease(deck, painter.signal, painter.signal)
    const taken = screenshots.take(deck, [{ slide, key }], 5_000)
    expect(await asked).toBe(true)
    expect(screenshots.wantedAmong(deck, [slide])).toEqual([slide])
    screenshots.keep(deck, 1, painted)
    expect(await taken).toEqual(new Map([[slide, "QUFB"]]))
    painter.abort()
  })

  it("answers at once that no painter holds the deck when nobody leases it", async () => {
    const screenshots = new DeckScreenshots()
    const started = performance.now()
    expect(await screenshots.take(deck, [{ slide, key }], 60_000)).toBe("no painter")
    expect(performance.now() - started).toBeLessThan(1_000)
    expect(screenshots.wantedAmong(deck, [slide])).toEqual([])
  })

  it("keeps the lease while the painter waits and for a few seconds after its hold ends", () => {
    let now = 1_000
    const screenshots = new DeckScreenshots(undefined, () => now)
    expect(screenshots.leased(deck)).toBe(false)
    const hold = new AbortController()
    void screenshots.lease(deck, hold.signal, new AbortController().signal)
    now += 60_000
    expect(screenshots.leased(deck)).toBe(true)
    hold.abort()
    now += leaseGrace - 1
    expect(screenshots.leased(deck)).toBe(true)
    now += 1
    expect(screenshots.leased(deck)).toBe(false)
    screenshots.keep(deck, 3, painted)
    expect(screenshots.leased(deck)).toBe(true)
    expect(screenshots.leased(deckOf("other"))).toBe(false)
  })

  it("lets go of the lease at once when the painter hangs up", () => {
    let now = 1_000
    const screenshots = new DeckScreenshots(undefined, () => now)
    const painter = new AbortController()
    void screenshots.lease(deck, painter.signal, painter.signal)
    now += 60_000
    painter.abort()
    expect(screenshots.leased(deck)).toBe(false)
  })
})
