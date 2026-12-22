import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, rebuildOf, styles } from "./index.js"
import { notesOf } from "./tree/index.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

function placed(name: string, props: object) {
  const fold = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] }).doom
  return new Map(
    [...fold.nodes.values()].map((node) => [
      doom.propOf(node, "name"),
      doom.propOf(node, "text")?.chars.replace(/\s+/gu, " ") ?? "",
    ]),
  )
}

describe("box plots", () => {
  it("draws quartiles, median, whiskers and outliers, and keeps the named slot for missing quartiles", () => {
    const marks = placed("box-plot", {
      groups: [
        ["Laser", [9, 12, 14, 16, 21], [24]],
        ["Arc", null, []],
      ],
    })
    expect([...marks.keys()]).toEqual(
      expect.arrayContaining([
        "Box: Laser",
        "Median: Laser",
        "Lower whisker: Laser",
        "Upper whisker: Laser",
        "Outlier: Laser 1",
        "Name: Arc",
      ]),
    )
    expect(marks.get("Missing: Arc")).toBe("No data")
    expect(marks.has("Box: Arc")).toBe(false)
  })

  it("refuses a whisker beyond its fence or an inverted summary", () => {
    for (const summary of [
      [3, 12, 14, 16, 21],
      [9, 12, 17, 16, 21],
    ]) {
      expect(() =>
        block(
          "box-plot",
          {
            groups: [
              ["Laser", summary, []],
              ["Arc", null, []],
            ],
          },
          deck,
        ),
      ).toThrow(/recompute the summary/i)
    }
  })

  it("notes more than eight groups with an alternative", () => {
    const groups = Array.from({ length: 9 }, (_, at) => [`Process ${String(at)}`, [9, 12, 14, 16, 21], []])
    expect(notesOf(() => block("box-plot", { groups }, deck))).toEqual([
      { field: "groups", code: "block-count", note: expect.stringMatching(/more than the 8.*small multiples/i) },
    ])
  })
})

describe("error bar charts", () => {
  it("separates two estimates in a group and marks an unavailable interval without hiding its estimate", () => {
    const marks = placed("error-bar-chart", {
      seriesNames: ["Day", "Night"],
      groups: [
        [
          "Toledo",
          [
            [92, 60, [85, 99]],
            [88, 60, null],
          ],
        ],
        ["Dayton", [[77, 60, [70, 84]], null]],
      ],
    })
    expect(marks.has("Interval: Toledo / Day")).toBe(true)
    expect(marks.has("Interval: Toledo / Night")).toBe(false)
    expect(marks.has("Estimate: Toledo / Night")).toBe(true)
    expect(marks.has("Estimate: Dayton / Night")).toBe(false)
    expect(marks.get("Note")).toContain("n = 60 per estimate")
    expect(marks.get("Note")).toContain("Open dots mark estimates with unavailable intervals.")
  })

  it("refuses an interval that excludes its estimate, even when both bounds are ordered", () => {
    expect(() =>
      block(
        "error-bar-chart",
        {
          groups: [
            ["Toledo", [[83, 60, [85, 99]]]],
            ["Dayton", [null]],
          ],
        },
        deck,
      ),
    ).toThrow(/contain its estimate/i)
  })
})

describe("chart group capacity", () => {
  const boxGroups = Array.from({ length: 8 }, (_, at) => [`Process ${String(at)}`, [9, 12, 14, 16, 21], []])
  const errorGroups = Array.from({ length: 8 }, (_, at) => [`Cohort ${String(at)}`, [[70, 60, [60, 80]]]])
  const standard = { ...deck, size: formats[1]!.size }

  it.each([
    ["box-plot", boxGroups, 1480],
    ["error-bar-chart", errorGroups, 1280],
  ] as const)(
    "allows eight groups on wide slides and names the width and alternative on standard slides",
    (name, groups, width) => {
      expect(() => block(name, { groups }, { ...deck, room: { w: width } })).not.toThrow()
      expect(() => block(name, { groups }, standard)).toThrow(/1248 px.*split/i)
    },
  )

  it("refuses to rebuild eight box plot groups in a box that has room for four", () => {
    const room = { w: 960, h: 440 }
    const tree = block("box-plot", {}, { ...deck, room })
    const props = tree.props
    if (props === undefined || typeof props === "function" || props.origin === undefined)
      throw new Error("Missing block origin")
    const { origin } = props
    expect(() => rebuildOf(origin, { groups: boxGroups }, { ...deck, room })).toThrow(/at least 1480 px wide/i)
  })
})
