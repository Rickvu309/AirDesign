import * as doom from "@airdesign/doom"
import { describe, expect, it, vi } from "vitest"

import { block, formats, newDeckTheme, styles } from "../../../index.js"
import { layersOf } from "../../../testing/layers.js"
import { switchStyle } from "../../../testing/switch-style.js"
import { drawnNotes } from "../../../testing/drawn-notes.js"

vi.mock("../../../../files/procedures/choose-style/styles/technical.json", async (original) => {
  const { default: style } = await original<{
    default: typeof import("../../../../files/procedures/choose-style/styles/technical.json")
  }>()
  return {
    default: { ...style, variables: { ...style.variables, "layout.region.rolloutMap.TLC.anchorLongitude": -2 } },
  }
})

const format = formats[0]!
const { theme } = styles[0]!
const deck = { theme, size: format.size }

const phaseDates = (...dates: readonly string[]) => dates.map((date, at) => ({ id: String(at + 1), date }))

describe("rollout map", () => {
  it("uses the new style's region anchor immediately after a style switch", () => {
    const size = format.size
    const technical = styles.find(({ id }) => id === "technical")!.theme
    const placed = (theme: doom.Theme) =>
      doom.doomFromTree({ theme, size, slides: [{ children: [block("rollout-map", {}, { theme, size })] }] })
    const anchorOf = ({ nodes }: doom.Doom) =>
      doom.propOf(
        [...nodes.values()].find((node) => doom.propOf(node, "name") === "Region anchor: TLC"),
        "plot",
      )
    const before = placed(newDeckTheme)
    const fresh = placed(technical)
    expect(anchorOf(before.doom)?.x).toBe(-1.72)
    expect(anchorOf(fresh.doom)?.x).toBe(-2)

    expect(anchorOf(switchStyle(before.doom, technical).after)).toEqual(anchorOf(fresh.doom))
  })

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
  it("names all twelve regions with their phase in place and keys each phase's date separately from dates to confirm", () => {
    const layers = layersOf("rollout-map", theme, format)
    expect(layers.filter(({ name }) => name.startsWith("Region: "))).toHaveLength(12)
    expect(layers.filter(({ name }) => name.startsWith("Region label: "))).toHaveLength(12)
    expect(layers.filter(({ name }) => name.startsWith("Phase key range ")).map(({ chars }) => chars)).toEqual([
      "Phase 1, Mar 2027",
      "Phase 2, Jun 2027",
      "Phase 3, Sep 2027",
      "Phase 4, Dec 2027",
    ])
    expect(layers.find(({ name }) => name === "Phase key coverage")?.chars).toBe("Date to confirm")
    expect(layers.find(({ name }) => name === "Region label: TLN")?.chars).toBe("Northern Ireland")
    expect(layers.find(({ name }) => name === "Region label: TLM")?.chars).toBe("Scotland (4)")
  })

  it("refuses more than twelve regions or more than five phases with advice", () => {
    expect(() =>
      block("rollout-map", { regions: Array.from({ length: 13 }, (_, i) => [`area-${i}`, 1]) }, deck),
    ).toThrow(/shared phase key/i)
    expect(() => block("rollout-map", { phases: phaseDates("Jan", "Feb", "Mar", "Apr", "May", "Jun") }, deck)).toThrow(
      /shared phase key/i,
    )
  })

  it.each(styles)("keys five phases and missing dates with the map colours in $name", ({ theme }) => {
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
      { ...deck, theme },
    )
    const children = (node: typeof tree): (typeof tree)[] => [node, ...(node.children ?? []).flatMap(children)]
    const nodes = children(tree)
    const byName = (name: string) => {
      const props = nodes.find((node) => node.name === name)?.props
      return typeof props === "object" ? props : undefined
    }
    const phase = byName("Phase key range 2")
    expect(phase).toMatchObject({ text: { chars: "Phase 2, date to confirm" } })
    const phaseSwatch = byName("Phase key swatch 2")
    expect(byName("Region: North West (England) (TLD)")?.fills).toEqual(phaseSwatch?.fills)
    const missingRegion = byName("Region: East (England) (TLH)")
    const missingSwatch = byName("Phase key swatch Missing")
    expect(missingRegion?.fills).toEqual(missingSwatch?.fills)
    expect(missingRegion?.strokes).toEqual(missingSwatch?.strokes)
    expect(phaseSwatch?.fills).not.toEqual(missingSwatch?.fills)
  })

  it("notes one or two regions and draws them", () => {
    const codes = ["TLI", "TLJ", "TLK"]
    const regions = (count: number) => ({ regions: codes.slice(0, count).map((code) => [code, 1]) })
    expect(drawnNotes("rollout-map", regions(3))).toMatchObject({ notes: [], problems: [] })
    for (const [count, said] of [
      [1, "One region makes"],
      [2, "2 regions make"],
    ] as const)
      expect(drawnNotes("rollout-map", regions(count))).toMatchObject({
        notes: [{ field: "regions", code: "block-count", note: expect.stringContaining(said) }],
        problems: [],
      })
  })
})
