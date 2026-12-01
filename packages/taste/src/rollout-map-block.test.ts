import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { layersOf } from "./testing/layers.js"

const format = formats[0]!
const { theme } = styles[0]!
const deck = { theme, size: format.size }

const phaseDates = (...dates: readonly string[]) => dates.map((date, at) => ({ id: String(at + 1), date }))

describe("rollout map", () => {
  it("aligns the launch key with the heading and source and separates it from the region labels", () => {
    for (const style of styles) {
      for (const format of formats) {
        const layers = layersOf("rollout-map", style.theme, format)
        const find = (name: string) => layers.find((layer) => layer.name === name)!.box
        const key = find("Launch key")
        expect(key.x).toBeCloseTo(find("Title").x)
        expect(key.x).toBeCloseTo(find("Source").x)
        expect(find("Region label: TLN").x - key.x - key.w).toBeGreaterThanOrEqual(28)
      }
    }
  })
  it("names all twelve regions and keys the planned phases separately from dates to confirm", () => {
    const layers = layersOf("rollout-map", theme, format)
    expect(layers.filter(({ name }) => name.startsWith("Region: "))).toHaveLength(12)
    expect(layers.filter(({ name }) => name.startsWith("Region label: "))).toHaveLength(12)
    expect(layers.filter(({ name }) => name.startsWith("Phase key range ")).map(({ chars }) => chars)).toEqual([
      "Phase 1 · Mar 2027",
      "Phase 2 · Jun 2027",
      "Phase 3 · Sep 2027",
      "Phase 4 · Dec 2027",
    ])
    expect(layers.find(({ name }) => name === "Phase key coverage")?.chars).toBe("– Date to confirm")
    expect(layers.find(({ name }) => name === "Region label: TLN")?.chars).toBe("Northern Ireland · –")
  })

  it("refuses two rollout regions, more than twelve regions or more than five phases with advice", () => {
    expect(() =>
      block(
        "rollout-map",
        {
          regions: [
            ["TLC", 1],
            ["TLD", 1],
          ],
        },
        deck,
      ),
    ).toThrow(/launch table/i)
    expect(() =>
      block("rollout-map", { regions: Array.from({ length: 13 }, (_, i) => [`area-${i}`, 1]) }, deck),
    ).toThrow(/shared phase key/i)
    expect(() => block("rollout-map", { phases: phaseDates("Jan", "Feb", "Mar", "Apr", "May", "Jun") }, deck)).toThrow(
      /shared phase key/i,
    )
  })

  it("draws five ordered phases and distinguishes a known phase with no date from an unset phase", () => {
    const tree = block(
      "rollout-map",
      {
        phases: phaseDates("Jan 2027", "", "Mar 2027", "Apr 2027", "May 2027"),
        regions: [
          ["TLC", 1],
          ["TLD", 2],
          ["TLE", 3],
          ["TLF", 4],
          ["TLG", 5],
          ["TLH", null],
        ],
      },
      deck,
    )
    const children = (node: typeof tree): (typeof tree)[] => [node, ...(node.children ?? []).flatMap(children)]
    const nodes = children(tree)
    const byName = (name: string) => nodes.find((node) => node.name === name)?.props
    const phase = byName("Phase key range 2")
    expect(phase).toMatchObject({ text: { chars: "Phase 2 · Date to confirm" } })
    const colours = (props: typeof tree.props) => (typeof props === "object" ? props.fills : undefined)
    expect(colours(byName("Region: North West (England) (TLD)"))).toEqual(colours(byName("Phase key swatch 2")))
    expect(colours(byName("Region: East (England) (TLH)"))).toEqual(colours(byName("Phase key swatch Missing")))
    expect(colours(byName("Phase key swatch 2"))).not.toEqual(colours(byName("Phase key swatch Missing")))
  })
})
