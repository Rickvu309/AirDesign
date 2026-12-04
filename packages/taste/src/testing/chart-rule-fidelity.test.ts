import { describe, expect, it } from "vitest"

import { formats, styles } from "../index.js"
import { cards, checklistOf } from "./cards.js"
import { layersOf } from "./layers.js"
import { measures } from "./measures/index.js"

describe("source requirements for statistical charts", () => {
  it.each(["bar", "column"])("separates grouped %s clusters by more than one bar width", (name) => {
    const measure = measures[name]![`${name}-cluster-gap`]!
    const failures = styles.flatMap(({ id, theme }) =>
      formats.flatMap((format) => {
        const narrowGaps = measure(layersOf(name, theme, format, "grouped"), format.size)
        return narrowGaps.length === 1 && narrowGaps[0] === 0 ? [] : [{ style: id, format: format.name, narrowGaps }]
      }),
    )
    expect(failures).toEqual([])
  })

  it.each([
    ["grouped", ["Key"]],
    ["stacked", ["Series: Died", "Series: Survived"]],
  ])("names each series on %s bars with its own key or labels, never inside a value label", (variant, expected) => {
    const wrong = styles.flatMap(({ id, theme }) =>
      formats.flatMap((format) => {
        const names = layersOf("bar", theme, format, variant)
          .filter(({ name }) => name === "Key" || name.startsWith("Series: "))
          .map(({ name }) => name)
          .sort()
        return names.length === expected.length && names.every((name, at) => name === expected[at])
          ? []
          : [{ style: id, format: format.name, names }]
      }),
    )
    expect(wrong).toEqual([])
  })

  it("names the percentage unit and puts the source before the rounding note on the 100% bar sample", () => {
    for (const { id, theme } of styles)
      for (const format of formats) {
        const layers = layersOf("bar", theme, format, "100%")
        const layer = (name: string) => layers.find((entry) => entry.name === name)
        const label = `${id} ${format.name}`
        expect.soft(layer("Subtitle"), label).toMatchObject({
          chars: expect.stringContaining("%"),
          lines: 1,
        })
        expect.soft(layer("Source")?.box.y ?? Infinity, label).toBeLessThan(layer("Note")?.box.y ?? -Infinity)
      }
  })

  it("requires a box plot caption to disclose the whisker method under the journal standard", () => {
    expect(
      cards()
        .get("box-plot")
        ?.rules.find(({ id }) => id === "box-plot-whisker"),
    ).toMatchObject({
      basis: "standard",
      source: {
        id: "FIELD-freshwater-science-preparing-figures",
        section: "Instructions for specific types of plots / Boxplots",
      },
    })
  })

  it("asks about cluster spacing on grouped charts and about simple column spacing on single columns", () => {
    const all = cards()
    expect(checklistOf("bar", all, "grouped").map(({ id }) => id)).toContain("bar-grouped-spacing")
    for (const variant of ["single", "stacked"])
      expect(checklistOf("bar", all, variant).map(({ id }) => id)).not.toContain("bar-grouped-spacing")
    expect(checklistOf("column", all, "grouped").map(({ id }) => id)).toContain("column-cluster-spacing")
    expect(checklistOf("column", all, "grouped").map(({ id }) => id)).not.toContain("column-gap")
    expect(checklistOf("column", all, "single").map(({ id }) => id)).toContain("column-gap")
    expect(checklistOf("column", all, "single").map(({ id }) => id)).not.toContain("column-cluster-spacing")
  })

  it("shows the whisker method in the box plot sample in every style and format", () => {
    for (const { id, theme } of styles)
      for (const format of formats) {
        const caption = layersOf("box-plot", theme, format).find(({ chars }) => chars?.includes("Whiskers reach"))
        expect(caption?.chars, `${id} ${format.name}`).toContain(
          "Whiskers reach the farthest values within 1.5 box heights of the box edges.",
        )
      }
  })
})
