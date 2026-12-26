import { readDeckId, type SlideScreenshots } from "@airdesign/catalog"
import { screenshotsWantedMilliseconds } from "@airdesign/catalog"
import { nodeId, type NodeId } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { DeckScreenshots, leaseGrace, type Shelf, shelfOf, silentFor } from "./deck-screenshots.js"

function deckOf(name: string): Shelf {
  const read = readDeckId(name)
  if (!read.ok) throw new Error(name)
  return shelfOf(read.deck, "owner@example.com")
}

const deck = deckOf("deck")
const first = nodeId("t:3")
const second = nodeId("t:4")
const key = (letter: string) => letter.repeat(64)
const image = (slide: NodeId, letter: string, data = "QUFB"): SlideScreenshots["images"][number] => ({
  slide,
  key: key(letter),
  type: "image/jpeg",
  data,
})

function report(keys: readonly [NodeId, string][], images: SlideScreenshots["images"] = []): SlideScreenshots {
  return { keys: keys.map(([slide, letter]) => ({ slide, key: key(letter) })), images }
}

describe("the latest screenshot of each slide, as a painter painted it", () => {
  it("keeps where a shot's things stand with its picture, and only for as long", () => {
    const screenshots = new DeckScreenshots()
    const moments = [{ beat: 0, things: [[0, 0, 1, 1] as const], letters: [] }]
    screenshots.keep(deck, 3, report([[first, "a"]], [{ ...image(first, "a"), moments }]))
    expect(screenshots.moments(deck, { slide: first, key: key("a") })).toEqual(moments)
    expect(screenshots.moments(deck, { slide: first, key: key("b") })).toEqual([])
    screenshots.keep(deck, 4, report([[first, "b"]], [image(first, "b")]))
    expect(screenshots.moments(deck, { slide: first, key: key("b") })).toEqual([])
  })

  it("names the slides it lacks, keeps a screenshot until its slide's key changes, and serves it only at that key", () => {
    const screenshots = new DeckScreenshots()
    expect(
      screenshots.keep(
        deck,
        3,
        report([
          [first, "a"],
          [second, "b"],
        ]),
      ),
    ).toEqual([first, second])
    expect(
      screenshots.keep(
        deck,
        3,
        report(
          [
            [first, "a"],
            [second, "b"],
          ],
          [image(first, "a")],
        ),
      ),
    ).toEqual([second])
    expect(
      screenshots.keep(
        deck,
        3,
        report(
          [
            [first, "a"],
            [second, "b"],
          ],
          [image(second, "b")],
        ),
      ),
    ).toEqual([])
    expect(screenshots.fresh(deck, first, key("a"))).toBe("QUFB")
    expect(screenshots.fresh(deck, first, key("z"))).toBeUndefined()
    expect(
      screenshots.keep(
        deck,
        5,
        report([
          [first, "a"],
          [second, "c"],
        ]),
      ),
    ).toEqual([second])
    expect(screenshots.fresh(deck, first, key("a"))).toBe("QUFB")
    expect(screenshots.fresh(deck, second, key("c"))).toBeUndefined()
    expect(screenshots.revision(deck)).toBe(5)
  })

  it("ignores a report older than the one it holds", () => {
    const screenshots = new DeckScreenshots()
    screenshots.keep(deck, 5, report([[first, "a"]], [image(first, "a")]))
    expect(screenshots.keep(deck, 4, report([[first, "z"]], [image(first, "z", "WldX")]))).toEqual([])
    expect(screenshots.fresh(deck, first, key("a"))).toBe("QUFB")
  })

  it("heals after a restart: a new store names every slide missing, and the tab's next report fills it", () => {
    const before = new DeckScreenshots()
    before.keep(
      deck,
      7,
      report(
        [
          [first, "a"],
          [second, "b"],
        ],
        [image(first, "a"), image(second, "b")],
      ),
    )
    const after = new DeckScreenshots()
    expect(
      after.keep(
        deck,
        7,
        report([
          [first, "a"],
          [second, "b"],
        ]),
      ),
    ).toEqual([first, second])
    expect(
      after.keep(
        deck,
        7,
        report(
          [
            [first, "a"],
            [second, "b"],
          ],
          [image(first, "a"), image(second, "b")],
        ),
      ),
    ).toEqual([])
    expect(after.fresh(deck, second, key("b"))).toBe("QUFB")
  })

  it("drops a deleted slide's screenshot and the least recently used deck past its byte cap", () => {
    const screenshots = new DeckScreenshots(12)
    const other = deckOf("other")
    screenshots.keep(
      deck,
      1,
      report(
        [
          [first, "a"],
          [second, "b"],
        ],
        [image(first, "a"), image(second, "b")],
      ),
    )
    screenshots.keep(deck, 2, report([[first, "a"]]))
    expect(screenshots.fresh(deck, second, key("b"))).toBeUndefined()
    screenshots.keep(other, 1, report([[first, "a"]], [image(first, "a", "QkJCQkJC")]))
    expect(screenshots.fresh(other, first, key("a"))).toBe("QkJCQkJC")
    screenshots.keep(deck, 2, report([[first, "a"]], [image(first, "a", "Q0NDQ0ND")]))
    expect(screenshots.fresh(other, first, key("a"))).toBeUndefined()
    expect(screenshots.fresh(deck, first, key("a"))).toBe("Q0NDQ0ND")
  })

  it("wakes a waiting read when a report lands", async () => {
    const screenshots = new DeckScreenshots()
    const waited = screenshots.wait(deck, AbortSignal.timeout(1_000))
    screenshots.keep(deck, 1, report([[first, "a"]]))
    await waited
    expect(screenshots.revision(deck)).toBe(1)
  })
})

describe("the slides an agent has asked to see", () => {
  it("keeps earlier screenshots cached but only asks the painter to capture slides an agent is waiting for", async () => {
    const screenshots = new DeckScreenshots()
    screenshots.keep(
      deck,
      1,
      report(
        [
          [first, "a"],
          [second, "b"],
        ],
        [image(first, "a")],
      ),
    )
    expect(await screenshots.take(deck, [{ slide: first, key: key("a") }], 1_000)).toEqual(new Map([[first, "QUFB"]]))

    const taking = screenshots.take(deck, [{ slide: second, key: key("b") }], 1_000)
    const missing = screenshots.keep(
      deck,
      2,
      report([
        [first, "c"],
        [second, "b"],
      ]),
    )
    const wanted = screenshots.wantedAmong(deck, missing)
    screenshots.keep(
      deck,
      2,
      report(
        [
          [first, "c"],
          [second, "b"],
        ],
        [image(second, "b")],
      ),
    )

    expect(await taking).toEqual(new Map([[second, "QUFB"]]))
    expect(wanted).toEqual([second])
  })

  it("keeps both overlapping requests and releases each when it finishes", async () => {
    const screenshots = new DeckScreenshots()
    const keys: readonly [NodeId, string][] = [
      [first, "a"],
      [second, "b"],
    ]
    screenshots.keep(deck, 1, report(keys))
    const one = screenshots.take(deck, [{ slide: first, key: key("a") }], 1_000)
    const two = screenshots.take(deck, [{ slide: second, key: key("b") }], 1_000)
    expect(screenshots.wantedAmong(deck, [first, second])).toEqual([first, second])

    screenshots.keep(deck, 1, report(keys, [image(first, "a")]))
    expect(await one).toEqual(new Map([[first, "QUFB"]]))
    expect(screenshots.wantedAmong(deck, [first, second])).toEqual([second])
    screenshots.keep(deck, 1, report(keys, [image(second, "b")]))
    expect(await two).toEqual(new Map([[second, "QUFB"]]))
    expect(screenshots.wantedAmong(deck, [first, second])).toEqual([])
  })

  it("clears demand after an agent's wait expires", async () => {
    const screenshots = new DeckScreenshots()
    screenshots.keep(deck, 1, report([[first, "a"]]))
    const taking = screenshots.take(deck, [{ slide: first, key: key("a") }], 0)
    expect(screenshots.wantedAmong(deck, [first])).toEqual([first])
    expect(await taking).toEqual(new Map())
    expect(screenshots.wantedAmong(deck, [first])).toEqual([])
  })

  it("keeps telling a connecting painter that an agent asked until the window passes", async () => {
    let now = 1_000
    const screenshots = new DeckScreenshots(undefined, () => now)
    expect(screenshots.wanted(deck)).toBe(false)
    screenshots.keep(deck, 1, report([[first, "a"]]))
    const taking = screenshots.take(deck, [{ slide: first, key: key("a") }], 1_000)
    screenshots.keep(deck, 1, report([[first, "a"]], [image(first, "a")]))
    await taking
    now += screenshotsWantedMilliseconds - 1
    expect(screenshots.wanted(deck)).toBe(true)
    now += 1
    expect(screenshots.wanted(deck)).toBe(false)
  })

  it("wakes a painter's lease when an agent asks, and not for another deck", async () => {
    const screenshots = new DeckScreenshots()
    const stop = new AbortController()
    let woken: boolean | undefined
    const waiting = screenshots.lease(deck, stop.signal, stop.signal).then((asked) => (woken = asked))
    const other = deckOf("other")
    screenshots.keep(other, 1, report([[first, "a"]]))
    const unrelated = screenshots.take(other, [{ slide: first, key: key("a") }], 1_000)
    screenshots.keep(other, 1, report([[first, "a"]], [image(first, "a")]))
    await unrelated
    expect(woken).toBeUndefined()
    const taking = screenshots.take(deck, [{ slide: first, key: key("a") }], 1_000)
    expect(await waiting).toBe(true)
    screenshots.keep(deck, 1, report([[first, "a"]], [image(first, "a")]))
    await taking
    const gone = new AbortController()
    const left = screenshots.lease(deck, gone.signal, gone.signal)
    gone.abort()
    expect(await left).toBe(false)
  })

  it("holds each account's screenshots of one deck apart, and asks only that account's tab to paint for its agent", async () => {
    const screenshots = new DeckScreenshots()
    const read = readDeckId("shared")
    if (!read.ok) throw new Error("shared")
    const [mine, theirs] = [shelfOf(read.deck, "owner@example.com"), shelfOf(read.deck, "editor@example.com")]
    const asked = new AbortController()
    let woken: boolean | undefined
    void screenshots.lease(theirs, asked.signal, asked.signal).then((wanted) => (woken = wanted))
    screenshots.keep(theirs, 1, report([[first, "a"]], [image(first, "a", "WldX")]))
    expect(await screenshots.take(mine, [{ slide: first, key: key("a") }], 1_000)).toBe("no painter")
    screenshots.keep(mine, 1, report([[first, "a"]]))
    const taking = screenshots.take(mine, [{ slide: first, key: key("a") }], 1_000)
    expect(screenshots.wantedAmong(mine, [first])).toEqual([first])
    expect(screenshots.wantedAmong(theirs, [first])).toEqual([])
    expect(screenshots.keep(mine, 1, report([[first, "a"]], [image(first, "a")]))).toEqual([])
    expect(await taking).toEqual(new Map([[first, "QUFB"]]))
    expect(screenshots.fresh(theirs, first, key("a"))).toBe("WldX")
    expect(woken).toBeUndefined()
    asked.abort()
  })

  it("paints on the server at once for a minute after a painter lets an ask pass unanswered, still asking it, until it reports again", async () => {
    let now = 1_000
    const screenshots = new DeckScreenshots(undefined, () => now)
    const painter = new AbortController()
    void screenshots.lease(deck, painter.signal, painter.signal)
    const asked = [{ slide: first, key: key("a") }]
    expect(await screenshots.take(deck, asked, 10)).toEqual(new Map())
    const nudged = screenshots.lease(deck, painter.signal, painter.signal)
    expect(await screenshots.take(deck, asked, 60_000)).toBe("no painter")
    expect(await nudged).toBe(true)
    expect(screenshots.wantedAmong(deck, [first])).toEqual([])
    screenshots.keep(deck, 1, report([[first, "a"]], [image(first, "a")]))
    expect(await screenshots.take(deck, asked, 60_000)).toEqual(new Map([[first, "QUFB"]]))
    const later = [{ slide: first, key: key("b") }]
    expect(await screenshots.take(deck, later, 10)).toEqual(new Map())
    now += silentFor
    const back = new AbortController()
    void screenshots.lease(deck, back.signal, back.signal)
    expect(await screenshots.take(deck, later, 10)).toEqual(new Map())
    painter.abort()
    back.abort()
  })

  it("waits past its head start only for a painter that reports after the ask, as one loading a font does", async () => {
    const screenshots = new DeckScreenshots()
    const painter = new AbortController()
    void screenshots.lease(deck, painter.signal, painter.signal)
    const asked = [{ slide: first, key: key("a") }]
    expect(await screenshots.take(deck, asked, 10, 60_000)).toEqual(new Map())
    screenshots.keep(deck, 1, report([[first, "a"]]))
    const taking = screenshots.take(deck, asked, 10, 60_000)
    screenshots.keep(deck, 1, report([[first, "a"]]))
    await new Promise((resolve) => setTimeout(resolve, 40))
    screenshots.keep(deck, 1, report([[first, "a"]], [image(first, "a")]))
    expect(await taking).toEqual(new Map([[first, "QUFB"]]))
    painter.abort()
  })
})

describe("the open tab an agent reads", () => {
  const account = "owner@example.com"
  const read = readDeckId("deck")
  if (!read.ok) throw new Error("deck")
  const tab = (ids: readonly NodeId[], slide = first) => ({ deck: read.deck, selection: { slide, ids } })

  function shelf() {
    const clock = { now: 0 }
    const screenshots = new DeckScreenshots(undefined, () => clock.now)
    const hold = (shown: ReturnType<typeof tab>) => {
      const answered = new AbortController()
      const gone = new AbortController()
      screenshots.watchTab(account, shown, AbortSignal.any([answered.signal, gone.signal]), gone.signal)
      return { answer: () => answered.abort(), leave: () => gone.abort() }
    }
    const choose = (shown: ReturnType<typeof tab>) => {
      screenshots.chooseTab(account, shown)
      return hold(shown)
    }
    return { clock, hold, choose, selection: () => screenshots.openTab(account)?.selection }
  }

  it("stays the one the person selected in last when idle tabs ask again", () => {
    const { hold, selection } = shelf()
    const idle = [hold(tab([])), hold(tab([]))]
    hold(tab([second]))
    for (const each of idle) each.answer()
    for (const _ of idle) hold(tab([]))
    expect(selection()).toEqual({ slide: first, ids: [second] })
  })

  it("clears at once though the chat never cancels the wait that held the selection", () => {
    const { hold, selection } = shelf()
    hold(tab([])).answer()
    hold(tab([]))
    hold(tab([second]))
    hold(tab([]))
    expect(selection()).toEqual({ slide: first, ids: [] })
  })

  it("names a layer selected again right after an edit, though the chat never cancelled the first wait", () => {
    const { hold, choose, selection } = shelf()
    const waits = [choose(tab([second])), choose(tab([]))]
    for (const each of waits) each.answer()
    hold(tab([]))
    choose(tab([second]))
    expect(selection()).toEqual({ slide: first, ids: [second] })
  })

  it("falls back to the tab still open when the one selected in closes", () => {
    const { hold, selection } = shelf()
    hold(tab([], second))
    const chosen = hold(tab([second]))
    chosen.leave()
    expect(selection()).toEqual({ slide: second, ids: [] })
  })

  it("counts a tab that comes back after its place lapsed as the newest", () => {
    const { clock, hold, selection } = shelf()
    hold(tab([])).answer()
    hold(tab([second]))
    clock.now = leaseGrace
    hold(tab([]))
    expect(selection()).toEqual({ slide: first, ids: [] })
  })
})
