import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block, formats, styles } from "../../../index.js"
import type { Layer } from "../../../testing/layers.js"
import { figurePanels } from "./testing/measure.js"
import { refusal } from "../../../testing/refusal.js"
import { drawnWith, noted } from "../../../testing/noted.js"

const { theme } = styles[0]!
const [wide, standard] = formats
const panels = Array.from({ length: 7 }, (_, at) => ({
  caption: `Observation ${String(at + 1)}.`,
  missing: "Image still being processed.",
}))

function draw(count: number, size = wide!.size) {
  const grown = doom.doomFromTree({
    theme,
    size,
    slides: [{ children: [block("figure-panels", { panels: panels.slice(0, count) }, { theme, size })] }],
  })
  function flatten(nodes: readonly doom.Resolved[], parent?: string, x = 0, y = 0): Layer[] {
    return nodes.flatMap((node) => {
      const box = { ...node.box, x: x + node.box.x, y: y + node.box.y }
      const id = doom.readNodeId(node.id)
      const stored = id === undefined ? undefined : grown.doom.nodes.get(id)
      const name = doom.propOf(stored, "name") ?? ""
      const chars = doom.propOf(stored, "text")?.chars ?? ""
      return [{ id: node.id, name, parent, box, chars }, ...flatten(node.children, node.id, box.x, box.y)]
    })
  }
  return flatten(doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({})))
}

describe("figure panels", () => {
  it.each([
    { count: 2, columns: 2, rows: 1, size: wide!.size },
    { count: 6, columns: 3, rows: 2, size: wide!.size },
    { count: 4, columns: 2, rows: 2, size: standard!.size },
  ])(
    "draws $count panels in $columns columns and $rows rows with letters in reading order",
    ({ count, columns, rows, size }) => {
      const laid = draw(count, size)
      const frames = laid.filter(({ name }) => name === "Panel picture")
      expect(new Set(frames.map(({ box }) => box.x)).size).toBe(columns)
      expect(new Set(frames.map(({ box }) => box.y)).size).toBe(rows)
      expect(laid.filter(({ name }) => name.endsWith(" letter")).map(({ chars }) => chars)).toEqual(
        [..."ABCDEF"].slice(0, count),
      )
      expect(laid.find(({ name }) => name.startsWith("Panel caption: "))?.chars).toContain(
        "Image still being processed.",
      )
      const [gap] = figurePanels["figure-panels-panel-gutter"](laid)
      expect(gap).toBeGreaterThanOrEqual(2)
      expect(gap).toBeLessThanOrEqual(12)
    },
  )

  it("refuses no panels, more than its letters and more than the slide holds", () => {
    expect(refusal("figure-panels", { panels: [] })).toMatchObject({ field: "panels" })
    expect(refusal("figure-panels", { panels })).toMatchObject({
      field: "panels",
      message: expect.stringContaining("Split"),
    })
    expect(() => draw(5, standard!.size)).toThrow(/four panels.*Split/)
  })

  it("notes one panel and a panel with no caption, and draws them", () => {
    expect(noted("figure-panels", { panels: panels.slice(0, 1) })).toEqual(
      drawnWith(["panels", "block-count", "annotated-picture"]),
    )
    expect(noted("figure-panels", { panels: [{ picture: "a".repeat(64) }, panels[1]] })).toEqual(
      drawnWith(["panels.0.caption", "block-form", "panel A has no caption"]),
    )
  })

  it("requires a picture or a reason for its absence", () => {
    expect(refusal("figure-panels", { panels: [{ caption: "View of the study area." }, panels[1]] })).toMatchObject({
      field: "panels",
      message: expect.stringContaining("picture for panel A"),
    })
  })
})
