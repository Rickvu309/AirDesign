import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "./index.js"
import { notesOf } from "./tree/index.js"

const deck = { theme: styles[0]!.theme, size: formats[0]!.size }

function drawn(name: string, props: unknown = {}) {
  const tree = block(name, props, deck)
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [tree] }] })
  const walk = (nodes: readonly doom.Resolved[]): doom.Resolved[] =>
    nodes.flatMap((node) => [node, ...walk(node.children)])
  const layers = walk(doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({})))
  return new Map(layers.map((node) => [doom.propOf(grown.doom.nodes.get(node.id as doom.NodeId), "name"), node]))
}

describe("charts for ranked causes, process limits and uncertainty", () => {
  it.each([
    [1, ["0", "500", "1K", "1.5K"]],
    [1_000_000, ["0", "500M", "1B", "1.5B"]],
    [0.67, ["0", "500", "1K"]],
  ])("uses round Pareto count ticks at scale %s and keeps the cumulative endpoint at 100%%", (scale, expected) => {
    const layers = drawn("pareto", {
      causes: [
        ["Stock shortage", 840 * scale],
        ["Label reprint", 460 * scale],
        ["Carrier handoff", 200 * scale],
      ],
    })
    const textOf = (layer: doom.Resolved | undefined) =>
      layer?.text?.lines.flatMap(({ runs }) => runs.map(({ text }) => text)).join("")
    const countTicks = [...layers].filter(([name]) => name?.startsWith("Count tick ")).map(([, layer]) => layer)
    expect(countTicks.map(textOf)).toEqual(expected)
    expect(layers.get("Gridline 0")?.box.h).toBe(2)
    const topShare = layers.get("Share tick 4")!
    expect(textOf(topShare)).toBe("100%")
    expect(topShare.box.y + topShare.box.h / 2).toBeCloseTo(layers.get("Cumulative share")!.box.y)
  })

  it("ranks Pareto causes with Other last and computes the vital share of known cases", () => {
    const layers = drawn("pareto", {
      causes: [
        ["Other", 10],
        ["Wait", 15],
        ["Handoff", 65],
        ["Label", null],
      ],
      vital: 1,
      note: "One site did not report label errors. Shares cover the 90 classified cases.",
    })
    expect(layers.get("Bar: Handoff")!.box.x).toBeLessThan(layers.get("Bar: Wait")!.box.x)
    expect(layers.get("Bar: Wait")!.box.x).toBeLessThan(layers.get("Bar: Other")!.box.x)
    expect(layers.get("Bar: Label")).toBeUndefined()
    const path = layers.get("Cumulative share")!
    expect(path.geometry?.kind).toBe("path")
    if (path.geometry?.kind !== "path") throw new Error("cumulative share has no path")
    const [start, ...rest] = path.geometry.d.slice(1).split("L")
    const [startX, startY] = start!.split(" ").map(Number)
    const [endX, endY] = rest.at(-1)!.split(" ").map(Number)
    expect(startX).toBe(0)
    expect(startY).toBeCloseTo(path.box.h, 3)
    expect(endX).toBeCloseTo(path.box.w, 3)
    expect(endY).toBe(0)
    expect(
      layers
        .get("Vital share")
        ?.text?.lines.flatMap(({ runs }) => runs.map(({ text }) => text))
        .join(""),
    ).toContain("72.2%")
    const guide = layers.get("Leading causes guide")!.box
    const label = layers.get("Vital share")!.box
    const marker = layers.get("Vital marker")!.box
    expect(guide.x + guide.w / 2).toBeCloseTo(label.x + label.w / 2)
    expect(guide.x + guide.w / 2).toBeCloseTo(marker.x + marker.w / 2)
    expect(guide.y).toBeCloseTo(label.y + label.h)
    expect(guide.y + guide.h).toBeGreaterThan(marker.y + marker.h)
  })

  it("leaves room for nine categories on a wide Pareto chart", () => {
    const causes = [
      ["Inappropriate", 72],
      ["Label reprint", 44],
      ["Carrier handoff", 32],
      ["Late packing", 22],
      ["Address check", 18],
      ["Seal damage", 9],
      ["System lock", 6],
      ["Wrong pallet", 5],
      ["Other", 12],
    ]
    const layers = drawn("pareto", { causes })
    expect(layers.get("Cause: Inappropriate")?.box.w).toBeGreaterThanOrEqual(168)
    expect([...layers.keys()].filter((name) => name?.startsWith("Bar: "))).toHaveLength(9)
    expect(() => block("pareto", { causes: causes.slice(0, 7) }, { ...deck, size: formats[1]!.size })).toThrow(
      /6 causes on a 4:3 slide/,
    )
  })

  it("refuses counts that cannot form a Pareto total", () => {
    expect(() =>
      drawn("pareto", {
        causes: [
          ["A", -5],
          ["B", 15],
        ],
        vital: 1,
      }),
    ).toThrow(/ranked bar/)
  })

  it("breaks the observation line at a gap and marks the outside-limit observation", () => {
    const layers = drawn("control-chart", {
      samples: [
        ["W1", 10],
        ["W2", 11],
        ["W3", null],
        ["W4", 17],
        ["W5", 12],
      ],
      limits: [["W1", [8, 10, 12]]],
      change: "",
      note: "W3: clinic closed",
    })
    expect(layers.get("Observations")?.geometry).toMatchObject({ kind: "path", d: expect.stringMatching(/M.+M/) })
    expect(layers.get("Point: W3")).toBeUndefined()
    expect(layers.get("Signal: W4")?.geometry).toMatchObject({ kind: "ellipse" })
    expect(layers.get("Signal: W4")?.box.w).toBeGreaterThan(layers.get("Point: W5")!.box.w)
    expect(layers.get("Signal: W4")?.fills[0]).toMatchObject({ kind: "solid", color: deck.theme.colors.negative })
    expect(
      layers
        .get("Signal label: W4")
        ?.text?.lines.flatMap(({ runs }) => runs.map(({ text }) => text))
        .join(""),
    ).toContain("W4: 17")
  })

  it("notes a new control phase with no stated process change", () => {
    expect(notesOf(() => drawn("control-chart", { change: "" }))).toEqual([
      { field: "change", code: "block-form", note: expect.stringMatching(/process change/) },
    ])
  })

  it("keeps the control limit names on one line beside their limits", () => {
    const layers = drawn("control-chart")
    for (const name of ["Upper control label", "Lower control label"]) {
      expect(layers.get(name)?.text?.lines).toHaveLength(1)
    }
  })

  it("can hide the centre line while retaining the central prediction band and the history boundary", () => {
    expect(drawn("fan-chart").has("Central projection")).toBe(true)
    const layers = drawn("fan-chart", { central: "hide" })
    expect(layers.has("Central projection")).toBe(false)
    expect(layers.has("Band: 30%")).toBe(true)
    expect(layers.has("Forecast boundary")).toBe(true)
  })

  it("refuses crossing forecast bands", () => {
    expect(() =>
      drawn("fan-chart", {
        bands: [
          ["30", [1, 1], [3, 3]],
          ["90", [1, 2], [3, 4]],
        ],
        projection: [["Median", [2, 3]]],
        horizons: ["2027", "2028"],
      }),
    ).toThrow(/nest/)
  })
})
