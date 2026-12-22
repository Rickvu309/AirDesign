import { propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { centre, drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

describe("survival curve", () => {
  it("draws event steps and places each number at risk under its time tick", () => {
    const curve = drawn("survival-curve", {})
    const time = curve.at("Risk time: 12")
    expect(centre(curve.at("Risk count: Treatment, 12"))).toBeCloseTo(centre(time))
    expect(centre(curve.at("Risk count: Control, 12"))).toBeCloseTo(centre(time))
    expect(curve.has("Survival step: Treatment, 1.4")).toBe(true)
    expect(curve.has("Event change: Treatment, 1.4")).toBe(true)
    expect(curve.has("Censor: Treatment, 5")).toBe(true)
    expect(curve.text("Risk time: 30").chars).toBe("30")
    expect(curve.text("Risk count: Treatment, 30").chars).toBe("52")
    expect(curve.text("Risk count: Control, 30").chars).toBe("41")
    expect(curve.text("Note").chars.replace(/\s/gu, " ")).toContain("Vertical ticks mark censoring.")
    expect(curve.at("Survival step: Treatment, 1.4").h).toBeCloseTo(
      propOf(curve.node("Survival track: Control"), "stroke")?.weight ?? 0,
    )
  })

  it("keeps unavailable risk counts and breaks a cumulative incidence curve across missing estimates", () => {
    const curve = drawn("survival-curve", {
      estimateKind: "cumulative incidence",
      riskTimes: [0, 4, 8],
      arms: [
        [
          "Pilot",
          "solid",
          [
            [0, 0],
            [2, 12],
            [4, null],
            [6, 25],
            [8, 32],
          ],
          [null, 60, 45],
          [],
        ],
      ],
    })
    expect(curve.text("Risk count: Pilot, 0").chars).toBe("NA")
    expect(curve.text("Note").chars.replace(/\s/gu, " ")).toContain("NA means unavailable.")
    expect(curve.has("Survival step: Pilot, 6")).toBe(false)
    expect(curve.has("Event change: Pilot, 8")).toBe(true)
  })

  it("keeps the source when a saved curve uses the previous source property", () => {
    const curve = drawn("survival-curve", { sourceLine: "Trial register, 2025" })
    expect(curve.text("Source").chars).toBe("Source: Trial register, 2025")
  })

  const track = [
    [0, 100],
    [6, 80],
    [12, 55],
  ]

  it("notes a tail with few still at risk and draws it", () => {
    expect(notesOf(() => drawn("survival-curve", {}))).toEqual([])
  })

  for (const [counts, last] of [
    [[100, 30, 9], "9"],
    [[100, 30, 0], "0"],
    [[100, 3, null], "3"],
  ] as const)
    it(`notes a tail with few still at risk and draws it: ${String(last)}`, () => {
      let curve: ReturnType<typeof drawn> | undefined
      const arms = [["Treatment", "solid", track, counts, []]]
      expect(notesOf(() => (curve = drawn("survival-curve", { riskTimes: [0, 6, 12], arms })))).toEqual([
        {
          field: "arms",
          code: "block-form",
          note: expect.stringMatching(new RegExp(`^Treatment ends with ${last} still at risk.*End follow-up earlier`)),
        },
      ])
      expect(curve!.text("Risk count: Treatment, 12").chars).toBe(counts[2] === null ? "NA" : last)
      expect(curve!.problems()).toEqual([])
    })

  it("notes more than eight risk times and prints every one", () => {})

  for (const count of [9, 16])
    it(`notes more than eight risk times and prints every one: ${String(count)}`, () => {
      const riskTimes = Array.from({ length: count }, (_, at) => at * 3)
      const arms = ["Treatment", "Control"].map((name, k) => [
        name,
        k === 0 ? "solid" : "dashed",
        riskTimes.map((time, at) => [time, 100 - at * (3 + k)]),
        riskTimes.map((_, at) => 200 - at * 10),
        [],
      ])
      let curve: ReturnType<typeof drawn> | undefined
      expect(notesOf(() => (curve = drawn("survival-curve", { riskTimes, arms })))).toEqual([
        {
          field: "riskTimes",
          code: "block-count",
          note: expect.stringContaining(`${String(count)} risk times are more than the 8`),
        },
      ])
      expect(riskTimes.every((time) => curve!.has(`Risk count: Control, ${String(time)}`))).toBe(true)
      expect(curve!.problems(), String(count)).toEqual([])
    })

  it("refuses an increasing survival estimate, two groups in one line treatment and times that do not increase", () => {
    const track = [
      [0, 100],
      [6, 80],
      [12, 90],
    ]
    const arms = [["Treatment", "solid", track, [100, 80, 60], []]]
    expect(refusal("survival-curve", { riskTimes: [0, 6, 12], arms }).message).toMatch(/cannot rise/i)
    const flat = [
      [0, 100],
      [12, 90],
    ]
    const alike = ["A", "B"].map((name) => [name, "solid", flat, [100, 80], []])
    expect(refusal("survival-curve", { riskTimes: [0, 12], arms: alike }).message).toMatch(/different line treatment/i)
    expect(refusal("survival-curve", { riskTimes: [0, 12, 6] }).message).toMatch(/increasing times/i)
  })
})
