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

  it.each(["grouped", "stacked"])("names each series on %s bars instead of in a key", (variant) => {
    const keyed = styles.flatMap(({ id, theme }) =>
      formats.flatMap((format) => {
        const names = layersOf("bar", theme, format, variant)
          .filter(({ name }) => name === "Key" || name.startsWith("Series: "))
          .map(({ name }) => name)
        return names.includes("Key") || names.length !== 2 ? [{ style: id, format: format.name, names }] : []
      }),
    )
    expect(keyed).toEqual([])
  })

  it("names the percentage unit and notes rounding only when the 100% bar's shares do not add up, after the source", () => {
    for (const { id, theme } of styles)
      for (const format of formats) {
        const layers = layersOf("bar", theme, format, "100%")
        const layer = (name: string) => layers.find((entry) => entry.name === name)
        const label = `${id} ${format.name}`
        expect.soft(layer("Subtitle"), label).toMatchObject({
          chars: expect.stringContaining("%"),
          lines: 1,
        })
        expect.soft(layer("Note"), label).toBeUndefined()
      }
    const { theme } = styles[0]!
    const rounded = layersOf("bar", theme, formats[0]!, undefined, {
      variant: "100%",
      categories: ["North", "South"],
      series: [
        ["A", [1, 1]],
        ["B", [1, 1]],
        ["C", [1, 2]],
      ],
      source: "AirDesign worked example",
    })
    const at = (name: string) => rounded.find((entry) => entry.name === name)
    expect(at("Source")?.box.y ?? Infinity).toBeLessThan(at("Note")?.box.y ?? -Infinity)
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
