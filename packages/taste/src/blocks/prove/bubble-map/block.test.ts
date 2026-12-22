import { describe, expect, it } from "vitest"

import { drawn } from "../../../testing/drawn-chart.js"
import { refusal } from "../../../testing/refusal.js"
import { notesOf } from "../../../tree/index.js"

function noted(props: object) {
  let chart: ReturnType<typeof drawn> | undefined
  const notes = notesOf(() => (chart = drawn("bubble-map", props)))
  return { notes, problems: chart!.problems() }
}

const sites = (count: number) =>
  Array.from({ length: count }, (_, at) => [
    `Town ${String(at + 1)}`,
    -3.6 + (at % 8) * 0.42,
    51.1 + Math.floor(at / 8) * 0.28,
    20 + ((at * 7) % 50),
  ])

describe("the bubble map block", () => {
  it("notes one place, more than thirty places and more than six labels, and draws them", () => {
    expect(noted({})).toEqual({ notes: [], problems: [] })
    const north = Array.from({ length: 7 }, (_, at) => [
      `Town ${String(at + 1)}`,
      -1.5 - (at % 2) * 2,
      50.9 + at * 0.75,
      20 + at,
    ])
    expect(noted({ sites: north, named: north.map(([name]) => name) })).toEqual({
      notes: [{ field: "named", code: "block-count", note: expect.stringContaining("7 labelled places") }],
      problems: [],
    })
    expect(refusal("bubble-map", { sites: sites(14), named: sites(14).map(([name]) => name) }).field).toBe("box")
  })

  for (const [count, words] of [
    [1, "1 place is fewer than the 2"],
    [31, "31 places are more than the 30"],
    [60, "60 places are more than the 30"],
  ] as const)
    it(`notes one place, more than thirty places and more than six labels, and draws them: ${String(words)}`, () => {
      expect(noted({ sites: sites(count), named: [] })).toEqual({
        notes: [{ field: "sites", code: "block-count", note: expect.stringContaining(words) }],
        problems: [],
      })
    })

  it("refuses no place, no value above zero, a place off the map, an invisible circle and an unknown name", () => {
    const refused = (props: object) => refusal("bubble-map", { named: [], ...props }).message
    expect(refused({ sites: [] })).toMatch(/at least one place/)
    expect(refused({ sites: [["Hull", -0.34, 53.745, 0]] })).toMatch(/above zero/)
    expect(refused({ sites: [["Paris", 2.35, 48.85, 10]] })).toMatch(/within the map/)
    expect(
      refused({
        sites: [
          ["Hull", -0.34, 53.745, 10_000],
          ["Bristol", -2.59, 51.45, 1],
        ],
      }),
    ).toMatch(/too small to see/)
    expect(refused({ named: ["Leeds"] })).toMatch(/No site is named "Leeds"/)
    expect(refused({ geography: "countries" })).toMatch(/country codes/)
  })
})
