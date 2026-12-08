import { describe, expect, it } from "vitest"

import { drawnPart, looks } from "../../testing/drawn-part.js"

describe("the map pin", () => {
  it.each(looks)("keeps its tip on the plotted point with or without a label in $label", (look) => {
    const draw = (label: string) =>
      drawnPart(
        (kit) => ({
          type: "frame",
          name: "Map",
          props: {
            box: {
              x: 0,
              y: 0,
              w: "{layout.region.body.w}",
              h: "{layout.region.body.h}",
              rotation: 0,
              flipH: false,
              flipV: false,
            },
            sizing: { w: "fixed", h: "fixed" },
            layout: {
              mode: "plot",
              x: { kind: "linear", min: 0, max: 1 },
              y: { kind: "linear", min: 0, max: 1 },
              padding: { t: 0, r: 0, b: 0, l: 0 },
            },
          },
          children: [kit.part("map-pin", { name: "Site", label }, { plot: { x: 0.5, y: 0.5 } })],
        }),
        look,
      )
    for (const label of ["Leeds dispatch centre", ""]) {
      const drawn = draw(label)
      expect(drawn.problems).toEqual([])
      const map = drawn.layer("Map").box
      const mark = drawn.layer("Site marker")
      expect(mark.resolved.geometry?.kind).toBe("path")
      expect(mark.box.x + mark.box.w / 2).toBeCloseTo(map.x + map.w / 2)
      expect(mark.box.y + mark.box.h).toBeCloseTo(map.y + map.h / 2)
      if (label === "") expect(drawn.layers.some((layer) => layer.name === "Site label")).toBe(false)
      else {
        const words = drawn.layer("Site label")
        expect(words.box.y + words.box.h).toBeLessThan(mark.box.y)
        expect(words.resolved.fills).toHaveLength(1)
      }
    }
  })
})
