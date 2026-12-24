import { describe, expect, it } from "vitest"

import { barsOf, dayOf, figureOf, periodOf } from "./admin-figures.js"

const hour = 3_600_000
const day = 24 * hour
const now = Date.UTC(2026, 10, 11, 12)
const at = (iso: string) => Date.parse(iso)
const did = (who: string, when: string, amount = 1) => ({ who, at: at(when), amount })

describe("the admin's periods", () => {
  it.each([7, 30, 90] as const)(
    "compares %d days with the same length of time before, today partial in both",
    (days) => {
      const period = periodOf(now, days)
      expect(now - period.from).toBe(period.before.to - period.before.from)
      expect(now - period.from).toBe((days - 1) * day + 12 * hour)
      expect(period.from - period.before.from).toBe(days * day)
      expect(period.from % day).toBe(0)
    },
  )

  it("leaves out what happened later in the day the earlier period stops on", () => {
    const rows = [
      did("bo", "2026-10-28T23:59:59.999Z"),
      did("bo", "2026-10-29T00:00:00Z"),
      did("cy", "2026-11-04T11:59:59.999Z"),
      did("di", "2026-11-04T12:00:00Z"),
      did("di", "2026-11-04T23:59:59.999Z"),
      did("bo", "2026-11-05T00:00:00Z"),
    ]
    expect(figureOf(periodOf(now, 7), rows, "amounts", true)).toMatchObject({ value: 1, before: 2, people: 1 })
  })

  it("counts a person once however often they come, and adds amounts up", () => {
    const rows = [did("bo", "2026-11-05T01:00:00Z", 5), did("bo", "2026-11-11T01:00:00Z", 6)]
    const period = periodOf(now, 7)
    expect(figureOf(period, rows, "people", true)).toEqual({
      value: 1,
      before: 0,
      people: 0,
      line: [1, 0, 0, 0, 0, 0, 1],
    })
    expect(figureOf(period, rows, "amounts", true)).toMatchObject({ value: 11, line: [5, 0, 0, 0, 0, 0, 6] })
  })

  it("has nothing to compare with before records began", () => {
    expect(figureOf(periodOf(now, 7), [did("bo", "2026-11-04T01:00:00Z")], "amounts", false).before).toBeNull()
  })

  it.each([
    [7, 7, 1],
    [30, 30, 1],
    [90, 13, 6],
  ] as const)("draws %d days as %d bars that cover each day once and end today", (days, count, first) => {
    const period = periodOf(now, days)
    const every = Array.from({ length: days }, (_, back) => ({ who: "bo", at: period.from + back * day, amount: 1 }))
    const bars = barsOf(period, [
      ...every,
      { who: "bo", at: now, amount: 0 },
      { who: "bo", at: period.from - 1, amount: 9 },
    ])
    expect(bars).toHaveLength(count)
    expect(bars.map((bar) => (bar.to - bar.from) / day + 1)).toEqual(bars.map((bar) => bar.amount))
    expect(bars[0]).toMatchObject({ from: period.from, amount: first })
    expect(dayOf(bars.at(-1)?.to ?? 0)).toBe("2026-11-11")
  })
})
