import { timelineLimit, type AdminTimelineEntry } from "@airdesign/catalog"
import { describe, expect, it } from "vitest"

import { timelineOf, timelineSince } from "./admin-timeline.js"
import { gathered } from "./gathered.js"

const minute = 60_000
const day = 86_400_000
const now = Date.UTC(2026, 10, 11, 12)
const start = Date.UTC(2026, 10, 10, 9)
const at = (minutes: number) => new Date(start + minutes * minute).toISOString()

describe("the edges of a timeline", () => {
  const plain = (minutes: number): AdminTimelineEntry => ({ kind: "did", at: at(minutes), what: "exported" })

  it("reaches a day past the 90 shown, for any time zone, or before the last visit when that was earlier", () => {
    expect(timelineSince(now, new Date(now)).toISOString()).toBe("2026-08-13T00:00:00.000Z")
    expect(timelineSince(now, new Date(now - 10 * day)).toISOString()).toBe("2026-08-03T00:00:00.000Z")
    expect(timelineSince(now, null).toISOString()).toBe("2026-08-13T00:00:00.000Z")
  })

  it("keeps the newest events and the sign-up when there are too many, and says it was cut", () => {
    const many = Array.from({ length: timelineLimit + 5 }, (_, minutes) => plain(minutes))
    const signedUp = new Date(start - day).toISOString()
    const timeline = timelineOf(new Date(start - 90 * day), now, signedUp, many)
    expect(timeline.entries).toHaveLength(timelineLimit)
    expect(timeline.entries[0]).toEqual(plain(timelineLimit + 4))
    expect(timeline.entries.at(-1)).toEqual({ kind: "signed up", at: signedUp })
    expect(timeline).toMatchObject({ cut: true, since: at(6) })
  })

  it("starts a new stretch after a pause of more than 30 minutes", () => {
    const spans = gathered([0, 30, 61], (minutes) => ({ at: at(minutes), until: at(minutes) }))
    expect(spans.map((span) => span.rows)).toEqual([[0, 30], [61]])
  })
})
