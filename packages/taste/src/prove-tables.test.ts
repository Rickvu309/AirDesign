import { boundValue, doomFromTree, propOf } from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block, blocks, formats, styles, variablesOf } from "./index.js"
import { layersOf } from "./testing/layers.js"

const format = formats[0]!
const theme = styles[0]!.theme
const deck = { theme, size: format.size }

describe("tables for patterns and exact figures", () => {
  it("keeps zero and missing daily observations in their weekday slots", () => {
    const defaultMinimum = blocks().find(({ name }) => name === "calendar-heat-map")?.minimum
    const single = block("calendar-heat-map", {}, deck)
    expect(defaultMinimum).toEqual({ w: 1160, h: 340 })
    expect(single.props).toMatchObject({ sizing: { minW: 1680 } })
    expect(single.children?.filter(({ name }) => name?.startsWith("Year: "))).toHaveLength(1)
    const layers = layersOf("calendar-heat-map", theme, format)
    expect(layers.filter(({ name }) => name.startsWith("Days: "))).toHaveLength(2)
    expect(layers.filter(({ name }) => name.startsWith("Day: "))).toHaveLength(731)
    expect(layers.some(({ name }) => name === "Day: 2024-02-29")).toBe(true)
    const first = layers.find(({ name }) => name === "Day: 2024-01-01")
    const next = layers.find(({ name }) => name === "Day: 2024-01-08")
    expect(next?.shape).toBe("rect")
    expect(first?.stroke).toBeUndefined()
    expect(layers.find(({ name }) => name === "Day: 2024-04-23")?.stroke).toBeGreaterThan(0)
    const { doom } = doomFromTree({ ...deck, slides: [{ children: [single] }] })
    const outline = boundValue(variablesOf(theme, format.size), "part.heat-cell.empty", "strokes.0.color")
    for (const name of ["Day: 2024-04-23", "No record swatch"]) {
      const node = [...doom.nodes.values()].find((each) => propOf(each, "name") === name)
      expect(propOf(node, "strokes")).toMatchObject([{ kind: "solid", color: outline }])
    }
    expect(first?.box.w).toBe(28)
    expect(first?.box.h).toBe(first?.box.w)
    expect(layers.find(({ name }) => name === "Days: 2024")?.box.w).toBe(1588)
    const standard = layersOf("calendar-heat-map", theme, formats[1]!)
    expect(standard.filter(({ name }) => name.startsWith("Day: "))).toHaveLength(731)
    const standardDay = standard.find(({ name }) => name === "Day: 2024-01-01")
    expect(standardDay?.box.w).toBe(20)
    expect(standardDay?.box.h).toBe(standardDay?.box.w)
    expect(standard.find(({ name }) => name === "Days: 2024")?.box.w).toBe(1164)
    expect(layers.find(({ name }) => name === "Subtitle")?.chars).toBe(
      "Daily bike rentals, Riverside station, 2024 and 2025",
    )
    expect(layers.some(({ chars }) => chars === "rentals a day")).toBe(true)
    expect(next?.box.y).toBe(first?.box.y)
    expect(next?.box.x).toBeGreaterThan(first!.box.x)
    expect(layers.find(({ name }) => name === "Day: 2023-12-31")).toBeUndefined()
    expect(() => block("calendar-heat-map", { years: [["2025", [1, 2]]] }, deck)).toThrow(/one value per day/i)
  })

  it.each(styles)("keeps the sourced two-year calendar at its regular cell size in $id", ({ theme }) => {
    const day = layersOf("calendar-heat-map", theme, format).find(({ name }) => name === "Day: 2024-01-01")
    expect(day?.box.w).toBe(28)
  })

  it.each(formats)("marks and names the low and high calendar observations in $name", (format) => {
    const layers = layersOf("calendar-heat-map", theme, format)
    expect(layers.find(({ name }) => name === "Low arrow")).toMatchObject({
      parent: layers.find(({ name }) => name === "Day: 2024-01-01")?.id,
      shape: "path",
    })
    expect(layers.find(({ name }) => name === "High arrow")).toMatchObject({
      parent: layers.find(({ name }) => name === "Day: 2025-07-26")?.id,
      shape: "path",
    })
    expect(layers.find(({ name }) => name === "Low and high")?.chars).toBe(
      "↓ Low 0 on Jan 1, 2024 · ↑ High 98 on Jul 26, 2025",
    )
  })

  it.each(formats)("aligns both weekend labels with their calendar rows in $name", (format) => {
    const layers = layersOf("calendar-heat-map", theme, format)
    const find = (name: string) => layers.find((layer) => layer.name === name)!
    for (const year of ["2024", "2025"]) {
      const sunday = find(`Day: ${year}-01-${year === "2024" ? "07" : "05"}`)
      const saturday = find(`Day: ${year}-01-${year === "2024" ? "06" : "04"}`)
      for (const [day, { box }] of [
        ["Sun", sunday],
        ["Sat", saturday],
      ] as const) {
        const label = find(`Weekday: ${year} ${day}`).box
        expect(Math.abs(label.y + label.h / 2 - box.y - box.h / 2)).toBeLessThan(box.h / 2)
      }
    }
  })

  it("keeps elapsed missing data and measured zero distinct from unelapsed cohort periods", () => {
    const drawn = block(
      "cohort-table",
      {
        months: 3,
        through: "2025-05",
        cohorts: [
          { start: "2025-02", size: 120, rates: [80, null, 0] },
          { start: "2025-04", size: 80, rates: [72] },
        ],
      },
      deck,
    )
    const nodes = JSON.stringify(drawn)
    expect(nodes).toContain("Rate: 2025-02 · 3")
    expect(nodes).toContain('"chars":"0%"')
    expect(nodes).toContain('"chars":"80%"')
    expect(layersOf("cohort-table", theme, format).find(({ name }) => name === "Subtitle")?.chars).toBe(
      "Share of paying subscribers still active, by first-paid month, January to June 2025",
    )
    const whole = layersOf("cohort-table", theme, format).find(({ name }) => name === "Rate: 2025-01 · 1")
    expect(whole?.chars).toBe("79%")
    const fractional = block(
      "cohort-table",
      { months: 2, through: "2025-03", cohorts: [{ start: "2025-01", size: 120, rates: [80, 70.5] }] },
      deck,
    )
    expect(JSON.stringify(fractional)).toContain('"chars":"80.0%"')
    expect(JSON.stringify(fractional)).toContain('"chars":"70.5%"')
    expect(nodes).toContain("Missing: 2025-02 · 2")
    expect(nodes).toContain("— = no reading")
    expect(nodes).not.toContain("Rate: 2025-04 · 2")
    expect(() => block("cohort-table", { through: "2025-01" }, deck)).toThrow(/elapsed/i)
  })

  it("names the paying subscribers and their first payment consistently", () => {
    const layers = layersOf("cohort-table", theme, format)
    const words = (name: string) => layers.find((layer) => layer.name === name)?.chars
    expect(words("Title")).toBe("Subscribers still active at month 3 rose from 62% to 77%")
    expect(words("Retention measure")).toBe("Subscribers still active")
    expect(words("Cohort timing")).toContain("M1 = first month after first payment")
    expect(words("Cohort timing")).not.toContain("—")
    expect(words("Column: 1")).toBe("Count")
  })

  it("sets the retention key beside the wide table and below the standard table", () => {
    const wide = layersOf("cohort-table", theme, format)
    const standard = layersOf("cohort-table", theme, formats[1]!)
    const box = (layers: typeof wide, name: string) => layers.find((layer) => layer.name === name)!.box
    const table = box(wide, "Cohorts")
    const narrowTable = box(standard, "Cohorts")
    expect(box(wide, "Retention key").x).toBeGreaterThan(table.x + table.w)
    expect(box(standard, "Retention key").y).toBeGreaterThan(narrowTable.y + narrowTable.h)
  })

  it("uses brackets for financial deductions and retains supplied subtotals", () => {
    const layers = layersOf("financial-table", theme, format)
    const value = (name: string) => layers.find((layer) => layer.name === name)
    expect(value("Subtitle")?.chars).toContain("Northwind Tools plc")
    expect(value("Subtitle")?.chars).toContain("income statement")
    expect(value("FY25: Cost of sales")?.chars).toBe("(26.8)")
    expect(value("FY25: Gross profit")?.chars).toBe("34.4")
    expect(value("Line: Gross profit")!.box.y).toBeGreaterThan(value("Line: Cost of sales")!.box.y)
    expect(value("Line: Cost of sales")!.box.x).toBeGreaterThan(value("Line: Net sales")!.box.x)
  })
  it("requires a wide slide for a fifth financial period even with an oversized box", () => {
    const periods = ["FY21", "FY22", "FY23", "FY24", "FY25"]
    const props = { periods, lines: [{ label: "Net sales", role: "line", values: [10, 12, 11, 13, 14] }] }
    const room = { w: 1320 }
    const standard = formats.find(({ name }) => name === "standard")!
    expect(() => block("financial-table", props, { theme, size: standard.size, room })).toThrow(/split/i)
    expect(() => block("financial-table", props, { ...deck, room })).not.toThrow()
  })
})
