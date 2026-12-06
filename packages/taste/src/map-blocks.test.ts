import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { ukRegions } from "./map-geography.js"
import { layersOf } from "./testing/layers.js"

const format = formats[0]!
const { theme } = styles[0]!
const deck = { theme, size: format.size }

describe("value map", () => {
  it("refuses counts and small comparisons", () => {
    expect(() => block("value-map", { quantity: "count" }, deck)).toThrow(/bubble map/)
    expect(() =>
      block(
        "value-map",
        {
          rates: [
            ["TLC", 12],
            ["TLD", 14],
          ],
        },
        deck,
      ),
    ).toThrow(/bar chart/)
  })

  it("draws all 12 UK outlines, five bands and a separate no-data key", () => {
    const layers = layersOf("value-map", theme, format)
    expect(layers.filter(({ name }) => name.startsWith("Region: "))).toHaveLength(12)
    expect(layers.filter(({ name }) => name.startsWith("Scale range "))).toHaveLength(5)
    expect(layers.find(({ chars }) => chars === "No data")).toBeDefined()
  })

  it("connects the highest reading to its region when the route is clear", () => {
    const layers = layersOf("value-map", theme, format)
    const highest = layers.find(({ name }) => name === "Highest value")
    const southeast = layers.find(({ name }) => name === "Region: South East (England) (TLJ)")
    const leader = layers.find(({ name }) => name === "Leader: Highest value")
    expect(highest?.chars).toBe("Highest · 36.4%\nSouth East (England)")
    expect(leader?.ends).toEqual([southeast?.id, highest?.id])
    const tied = block(
      "value-map",
      {
        rates: [
          ["TLC", 12],
          ["TLD", 14],
          ["TLE", 14],
        ],
      },
      deck,
    )
    const key = tied.children?.flatMap(({ children }) => children ?? []).find(({ name }) => name === "Value key")
    expect(key?.children?.some(({ name }) => name === "Highest value")).toBe(false)
  })

  it("uses six diverging swatches and colours the midpoint differently from missing regions", () => {
    const map = block(
      "value-map",
      {
        quantity: "change",
        rates: [
          ["TLC", -8],
          ["TLD", 0],
          ["TLE", 6],
        ],
      },
      deck,
    )
    const children = (node: typeof map): (typeof map)[] => [node, ...(node.children ?? []).flatMap(children)]
    const layers = children(map)
    expect(layers.filter(({ name }) => name?.startsWith("Scale range "))).toHaveLength(6)
    const neutral = layers.find(({ name }) => name === "Region: North West (England) (TLD)")
    const missing = layers.find(({ name }) => name === "Region: Wales (TLL)")
    const fillOf = (props: typeof map.props) => (typeof props === "object" ? props.fills : undefined)
    expect(fillOf(neutral?.props)).toHaveLength(1)
    expect(fillOf(missing?.props)).toHaveLength(1)
    expect(missing?.props).toMatchObject({ stroke: { dash: "dash" } })
    expect(fillOf(neutral?.props)).not.toEqual(fillOf(missing?.props))
  })
})

describe("bubble map", () => {
  it("refuses negative sizes and coincident equal circles", () => {
    expect(() =>
      block(
        "bubble-map",
        {
          sites: [
            ["Bristol", -2.59, 51.45, -10],
            ["Hull", -0.34, 53.745, 20],
          ],
        },
        deck,
      ),
    ).toThrow(/negative/)
    expect(() =>
      block(
        "bubble-map",
        {
          sites: [
            ["First", -0.34, 53.745, 20],
            ["Second", -0.34, 53.745, 20],
          ],
        },
        deck,
      ),
    ).toThrow(/same location/)
  })

  it("draws area in proportion to value and uses the same scale in the key", () => {
    const layers = layersOf("bubble-map", theme, format)
    const diameter = (name: string) => layers.find((layer) => layer.name === name)?.box.w ?? 0
    const largest = diameter("Bubble: Hull circle")
    expect(largest).toBeGreaterThan(0)
    expect((diameter("Bubble: Bristol circle") / largest) ** 2).toBeCloseTo(0.25, 2)
    expect(diameter("Key: 80 circle")).toBeCloseTo(largest)
  })

  it("runs site leaders outward from the circles", () => {
    const layers = layersOf("bubble-map", theme, format)
    for (const [site, side] of [
      ["Hull", "right"],
      ["London", "right"],
      ["Bristol", "left"],
    ]) {
      const circle = layers.find(({ name }) => name === `Bubble: ${site} circle`)!
      const label = layers.find(({ name }) => name === `Site: ${site}`)!
      const leader = layers.find(({ name }) => name === `Leader: ${site}`)!
      expect(leader.ends).toEqual([circle.id, label.id])
      expect(leader.box.w).toBeGreaterThan(0)
      if (side === "left") expect(leader.box.x + leader.box.w).toBeCloseTo(circle.box.x)
      else expect(leader.box.x).toBeCloseTo(circle.box.x + circle.box.w)
    }
  })

  it("keeps a bubble centred on its longitude and latitude in the shared viewport", () => {
    const layers = layersOf("bubble-map", theme, format)
    const region = layers.find(({ name }) => name === "Region: South West (England) (TLK)")!
    const bristol = layers.find(({ name }) => name === "Bubble: Bristol circle")!
    const { west, east, south, north } = ukRegions.find(({ code }) => code === "TLK")!.bounds
    const across = region.box.w / (east - west)
    const down = region.box.h / (north - south)
    expect(across).toBeCloseTo(down)
    expect(bristol.box.x + bristol.box.w / 2).toBeCloseTo(region.box.x + (-2.59 - west) * across)
    expect(bristol.box.y + bristol.box.h / 2).toBeCloseTo(region.box.y + (north - 51.45) * down)
  })
})
