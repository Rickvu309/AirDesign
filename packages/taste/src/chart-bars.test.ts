import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"

const wide = formats[0]!
const { theme } = styles[0]!

it("gives Mekko groups their total width and components their share of the full height", () => {
  const layers = layersOf("mekko", theme, wide)
  const tile = (name: string) => layers.find((layer) => layer.name === name)!.box
  const east = tile("Segment: Home goods in East")
  const west = tile("Segment: Home goods in West")
  expect(east.w / west.w).toBeCloseTo(480 / 320)
  expect(east.h / west.h).toBeCloseTo(240 / 480 / (128 / 320))
  expect(east.x + east.w).toBeCloseTo(west.x)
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
  "fits six assumptions with a two-line subtitle and key in $style / $format",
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
    expect(drawn!.children.find(named("Key"))).toBeDefined()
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
