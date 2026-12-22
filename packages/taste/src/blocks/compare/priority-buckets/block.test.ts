import { describe, expect, it } from "vitest"

import { BlockPropertyError, block, formats, styles } from "../../../index.js"
import { drawn } from "../../../testing/drawn-chart.js"
import { pastLimit } from "../../../testing/past-limit.js"

const refusal = (props: object) => {
  const { theme } = styles[0]!
  try {
    block("priority-buckets", props, { theme, size: formats[0]!.size })
  } catch (error) {
    if (error instanceof BlockPropertyError) return error
    throw error
  }
  throw new Error(`priority-buckets drew ${JSON.stringify(props)}`)
}

describe("the priority buckets", () => {
  it("draws Must, Should, Could and Won't have in reading order, equally wide, under the scope they hold for", () => {
    const sample = drawn("priority-buckets", {})
    const buckets = ["must", "should", "could", "wont"].map((prop) => sample.at(`Bucket: ${prop}`))
    expect(buckets.map(({ x }) => x)).toEqual(buckets.map(({ x }) => x).toSorted((a, b) => a - b))
    expect(new Set(buckets.map(({ w }) => Math.round(w))).size).toBe(1)
    expect(sample.text("Bucket: wont title").chars).toBe("Won’t have")
    expect(sample.text("Scope").chars).toBe("Priorities for the first release of online booking")
  })

  it("writes None in an empty bucket and lists undecided items under the buckets", () => {
    const sample = drawn("priority-buckets", { could: [], undecided: ["Waiting list"] })
    expect(sample.text("Empty").chars.replaceAll("\u00a0", " ")).toBe("None")
    expect(sample.text("Undecided").chars.replaceAll("\u00a0", " ")).toBe("To be prioritised: Waiting list")
    expect(sample.at("Undecided").y).toBeGreaterThan(sample.at("Bucket: must").y + sample.at("Bucket: must").h)
  })

  it("refuses an item in two buckets, no item at all, and an undecided item that is also in a bucket", () => {
    expect(refusal({ wont: ["Card payments"] }).message).toMatch(/"Card payments" is in Must have and in Won’t have/)
    expect(refusal({ must: [], should: [], could: [], wont: [] }).message).toMatch(/at least one item/)
    expect(refusal({ undecided: ["Mobile app"] }).field).toBe("undecided")
  })

  it("notes a scope that is all Must and a ninth item in a bucket, and draws them", () => {
    const nine = Array.from({ length: 9 }, (_, at) => `Item ${String(at + 1)}`)
    expect(pastLimit("priority-buckets", { must: nine.slice(1) })).toEqual({ notes: [], problems: [] })
    for (const [props, said] of [
      [{ should: [], could: [] }, /^must block-form: every item in scope is a Must have/],
      [{ must: nine }, /^must block-count: 9 items are more than the 8/],
      [{ undecided: nine }, /^undecided block-count: 9 items/],
    ] as const)
      expect(pastLimit("priority-buckets", props)).toEqual({ notes: [expect.stringMatching(said)], problems: [] })
  })
})
