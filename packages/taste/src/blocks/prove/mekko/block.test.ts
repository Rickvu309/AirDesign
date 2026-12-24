import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

const noted = (props: object) => {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("mekko", props)))
  return { notes, chart: chart! }
}

const grid = (groups: number, components: number, scale = "categories") => ({
  scale,
  groups: Array.from({ length: groups }, (_, group) => [
    `Region ${String(group + 1)}`,
    Array.from({ length: components }, (_, at) => 40 + ((at * 7 + group * 5) % 11)),
  ]),
  components: Array.from({ length: components }, (_, at) => `Part ${String(at + 1)}`),
})

describe("the mekko", () => {
  it("notes one group or more than six, and draws them until their names overlap", () => {
    expect(noted({}).notes).toEqual([])
    expect(refusal("mekko", grid(24, 3))).toMatchObject({ field: "box" })
  })

  it("refuses group names that run together, and draws as many groups when their names are short", () => {
    for (const count of [20])
      expect(refusal("mekko", grid(count, 3))).toMatchObject({
        field: "box",
        message: expect.stringMatching(
          /"Group: Region \d+" touches "Group: Region \d+"\. Use shorter text or fewer items/,
        ),
      })
    const { groups, ...rest } = grid(20, 3)
    const short = { ...rest, groups: groups.map(([, amounts], at) => [`R${String(at + 1)}`, amounts]) }
    expect(noted(short).chart.problems()).toEqual([])
  })

  for (const [count, said] of [
    [1, "no widths to compare"],
    [7, "7 groups are more than the 6"],
    [12, "12 groups are more than the 6"],
  ] as const)
    it(`notes one group or more than six, and draws them until their names overlap: ${String(said)}`, () => {
      const { notes, chart } = noted(grid(count, 3))
      expect(notes).toEqual([{ field: "groups", code: "block-count", note: expect.stringContaining(said) }])
      expect(chart.problems(), said).toEqual([])
    })

  it("notes more components than the scale reads well with, and gives neighbours different shades", () => {
    expect(noted(grid(3, 5, "ordered")).notes).toEqual([])
  })

  for (const count of [5, 6, 8])
    it(`notes more components than the scale reads well with, and gives neighbours different shades: ${String(count)}`, () => {
      const { notes, chart } = noted(grid(3, count))
      expect(notes).toEqual([
        { field: "components", code: "block-count", note: expect.stringContaining(`${String(count)} components`) },
      ])
      expect(chart.problems(), String(count)).toEqual([])
      const shades = Array.from({ length: count }, (_, at) =>
        JSON.stringify(chart.fill(`Segment: Part ${String(at + 1)} in Region 1`)),
      )
      expect(shades.slice(1).every((shade, at) => shade !== shades[at])).toBe(true)
    })

  it("refuses components that share a shade when no group has room to name them", () => {
    expect(refusal("mekko", grid(12, 6))).toMatchObject({
      field: "components",
      message: expect.stringContaining("share 5 shades"),
    })
  })

  it("refuses a negative amount and a group with no total", () => {
    const parts = { components: ["A", "B"] }
    expect(refusal("mekko", { ...parts, groups: [["East", [-1, 2]]] }).message).toMatch(/nonnegative/)
    expect(refusal("mekko", { ...parts, groups: [["East", [0, 0]]] }).message).toMatch(/positive total/)
  })
})
