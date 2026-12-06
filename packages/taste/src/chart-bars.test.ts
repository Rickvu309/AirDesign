import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { bottom, drawn, right } from "./testing/drawn-chart.js"
import { layersOf } from "./testing/layers.js"

const wide = formats[0]!
const { theme } = styles[0]!

it("gives Mekko groups their total width and components their share of the full height", () => {
  const layers = layersOf("mekko", theme, wide)
  const tile = (name: string) => layers.find((layer) => layer.name === name)!.box
  const first = tile("Segment: Survived in First class")
  const second = tile("Segment: Survived in Second class")
  expect(first.w / second.w).toBeCloseTo(325 / 285)
  expect(first.h / second.h).toBeCloseTo(203 / 325 / (118 / 285))
  expect(first.x + first.w).toBeCloseTo(second.x)
  const said = (name: string) => layers.find((layer) => layer.name === name)
  expect(said("Across tick 1")?.chars).toBe("0%")
  expect(said("Across tick 2")?.chars).toBe("25%")
  expect(said("Across tick 3")?.chars).toBe("46%")
  expect(said("Across tick 4")?.chars).toBe("100%")
  expect(said("Across tick 5")).toBeUndefined()
  expect(said("Across label")?.chars).toBe("Share of the total")
  const split = said("Across tick 2")!
  expect(split.box.x + split.box.w / 2).toBeCloseTo(first.x + first.w)
  expect(said("Mekko")!.box.w).toBeCloseTo(1680)
  expect(() =>
    block(
      "mekko",
      {
        groups: [
          ["East", [1, null]],
          ["West", [2, 3]],
        ],
        components: ["A", "B"],
      },
      { theme, size: wide.size },
    ),
  ).toThrow(/incomplete/i)
})

it("keeps Mekko's endpoint labels clear when the first and last groups are narrow", () => {
  const chart = drawn("mekko", {
    groups: [
      ["East", [1, 1]],
      ["West", [22, 26]],
      ["North", [27, 21]],
      ["South", [1, 1]],
    ],
    components: ["Online", "Store"],
  })
  expect(chart.text("Across tick 1").chars).toBe("0%")
  expect(chart.text("Across tick 2").chars).toBe("50%")
  expect(chart.text("Across tick 3").chars).toBe("100%")
  expect(chart.has("Across tick 4")).toBe(false)
})

it("keeps grouped values on the correct side of zero and preserves a gap for a missing value", () => {
  const props = {
    variant: "grouped",
    categories: ["West", "East"],
    series: [
      ["Actual", [24, -10]],
      ["Plan", [null, 15]],
    ],
  }
  const bar = drawn("bar", props)
  const zero = right(bar.at("Zero line"))
  expect(bar.at("Segment: Actual in West").x).toBeCloseTo(zero)
  expect(right(bar.at("Segment: Actual in East"))).toBeCloseTo(zero)
  expect(bar.has("Segment: Plan in West")).toBe(false)
  expect(bar.text("Value: Plan in West").chars).toBe("No data")
  expect(bar.text("Series: Plan").chars).toBe("Plan")

  const column = drawn("column", props)
  expect(bottom(column.at("Segment: Actual in West"))).toBeCloseTo(column.at("Zero line").y)
  expect(column.at("Segment: Actual in East").y).toBeCloseTo(column.at("Zero line").y)
  const actual = column.at("Segment: Actual in East")
  const reference = column.at("Reference: Plan in East")
  expect(reference.w).toBeCloseTo(actual.w)
  expect(bottom(reference)).toBeCloseTo(column.at("Zero line").y)
  expect(reference.x - right(actual)).toBeLessThan(actual.w / 4)
  expect(column.fill("Reference: Plan in East")).toBeUndefined()
  expect(doom.propOf(column.node("Reference: Plan in East")!, "strokes")).toHaveLength(1)
  expect(column.has("Reference: Plan in West")).toBe(false)
})

it("keeps the known pieces of an incomplete stack and leaves its total unspecified", () => {
  const chart = drawn("bar", {
    variant: "stacked",
    categories: ["West", "East"],
    series: [
      ["Online", [20, 15]],
      ["Store", [null, 20]],
    ],
  })
  expect(chart.text("Total: West").chars).toBe("Incomplete")
  expect(chart.has("Segment: Online in West")).toBe(true)
  expect(chart.has("Segment: Store in West")).toBe(false)
  expect(right(chart.at("Segment: Online in East"))).toBeCloseTo(chart.at("Segment: Store in East").x)
  expect(chart.text("Total: East").chars).toBe("35")
})

it("draws complete percentage bars to the same endpoint and leaves undefined shares blank", () => {
  const chart = drawn("bar", {
    variant: "100%",
    categories: ["West", "East", "North", "South"],
    series: [
      ["Online", [20, 60, 30, 0]],
      ["Store", [60, 60, null, 0]],
    ],
  })
  const west = chart.at("Segment: Online in West")
  const east = chart.at("Segment: Online in East")
  expect(west.w / east.w).toBeCloseTo(0.5)
  expect(right(chart.at("Segment: Store in West"))).toBeCloseTo(right(chart.at("Segment: Store in East")))
  expect(chart.text("Total: West").chars).toBe("100%")
  expect(chart.text("Total: North").chars).toBe("Incomplete")
  expect(chart.text("Total: South").chars).toBe("No total")
  expect(chart.has("Segment: Online in North")).toBe(false)
  expect(chart.has("Segment: Online in South")).toBe(false)
})

it("keeps both tested outcomes on their true side of the base and skips an incomplete row", () => {
  const placed = block(
    "tornado",
    {
      baseline: 50,
      assumptions: [
        ["Rate", [10, 20, 54, 64]],
        ["Volume", [10, 20, null, 44]],
      ],
    },
    { theme, size: wide.size },
  )
  const { doom: fold, slides } = doom.doomFromTree({ theme, size: wide.size, slides: [{ children: [placed] }] })
  const plot = doom
    .resolveSlide(fold, slides[0]!, doom.measureWith({}))[0]!
    .children.find((node) => doom.propOf(fold.nodes.get(doom.nodeId(node.id)), "name") === "Rows")!
    .children.find((node) => doom.propOf(fold.nodes.get(doom.nodeId(node.id)), "name") === "Plot")!
  const byName = (name: string) =>
    plot.children.find((node) => doom.propOf(fold.nodes.get(doom.nodeId(node.id)), "name") === name)
  const base = byName("Reference line")!.box
  const lower = byName("Decrease: Rate")!.box
  const higher = byName("Increase: Rate")!.box
  expect(lower.x + lower.w).toBeLessThan(higher.x + higher.w)
  expect(lower.x).toBeCloseTo(base.x + base.w / 2)
  expect(higher.x).toBeCloseTo(lower.x)
  expect(higher.y).not.toBeCloseTo(lower.y)
  expect(byName("Unavailable: Volume")).toBeDefined()
  expect(byName("Increase: Volume")).toBeUndefined()
})

it("preserves method order within each range-chart basis and rejects reversed endpoints", () => {
  const layers = layersOf("range-chart", theme, wide)
  const row = (name: string) => layers.find((layer) => layer.name === `Method: ${name}`)!.box
  expect(row("2027 cash flow").y - row("2026 peer multiple").y).toBeCloseTo(72)
  expect(row("Software deals").y).toBeGreaterThan(row("2027 cash flow").y)
  expect(() => block("range-chart", { standalone: [["Peers", [50, 10]]] }, { theme, size: wide.size })).toThrow(
    /low.*high/i,
  )
})

const intervalCases = formats.flatMap(({ name: format, size }) =>
  styles.map(({ id: style, theme }) => ({ format, style, size, theme })),
)

it.each(intervalCases)("fits six methods and refuses a seventh in $style / $format", ({ theme, size }) => {
  const deck = { theme, size }
  const methods = [
    "Peer earnings",
    "Cash flow",
    "Prior deals",
    "Buyout",
    "Sales multiple",
    "Book value",
    "Dividends",
  ].map((name) => [name, [38, 65]])
  const standalone = methods.slice(0, 3)
  expect(() => block("range-chart", { standalone, takeover: methods.slice(3, 6) }, deck)).not.toThrow()
  expect(() => block("range-chart", { standalone, takeover: methods.slice(3) }, deck)).toThrow(
    /at most six methods.*move extra methods to a table/i,
  )
})

it.each(intervalCases)(
  "fits six assumptions with a two-line subtitle and direct scenario names in $style / $format",
  ({ theme, size }) => {
    const assumptions = [
      "Matching contributions",
      "Working capital",
      "Maintenance cost",
      "Recent deals",
      "Margin expansion",
      "Recurring revenue",
      "Peer sales multiple",
      "Tax rate",
    ].map((name) => [name, [90, 110, 20, 80]])
    const deck = { theme, size }
    const placed = block(
      "tornado",
      {
        assumptions: assumptions.slice(0, 6),
        subtitle:
          "Northline rail extension, net present value ($M), 2027 to 2056.\nOne input at a time, % of base case.",
      },
      deck,
    )
    const { doom: fold, slides } = doom.doomFromTree({ ...deck, slides: [{ children: [placed] }] })
    const [drawn] = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))
    const named =
      (name: string) =>
      ({ id }: doom.Resolved) =>
        doom.propOf(fold.nodes.get(doom.nodeId(id)), "name") === name
    expect(drawn!.box.h).toBeLessThanOrEqual(680)
    expect(drawn!.children.find(named("Key"))).toBeUndefined()
    const namedSeries = [...fold.nodes.values()].map((node) => doom.propOf(node, "name"))
    expect(namedSeries).toEqual(expect.arrayContaining(["Series: Lower input", "Series: Higher input"]))
    expect(drawn!.children.find(named("Header"))?.children.find(named("Subtitle"))?.text?.lines).toHaveLength(2)
    expect(() => block("tornado", { assumptions: assumptions.slice(0, 7) }, deck)).toThrow(
      /at most six assumptions.*move extra assumptions to a table/i,
    )
  },
)

it.each(["tornado", "range-chart"])("labels the %s reference at the top of its line", (name) => {
  const layers = layersOf(name, theme, wide)
  const line = layers.find((layer) => layer.name === "Reference line")!.box
  const label = layers.find((layer) => layer.name === "Reference label")!.box
  expect(label.x + label.w / 2).toBeCloseTo(line.x + line.w / 2)
  expect(label.y).toBeLessThan(line.y)
  expect(layers.some((layer) => layer.name === "Reference swatch")).toBe(false)
})
