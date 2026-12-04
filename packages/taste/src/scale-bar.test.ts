import { describe, expect, it } from "vitest"

import { looks } from "./testing/drawn-part.js"
import { layersOf } from "./testing/layers.js"

describe("scale bars in the medical image panel", () => {
  it.each(looks)("sets a readable label alongside each calibrated bar in $label", ({ theme, format }) => {
    const layers = layersOf("medical-image-panel", theme, format)
    const scales = layers.filter(({ name }) => name.endsWith(" scale"))
    expect(scales.length).toBeGreaterThan(0)
    for (const scale of scales) {
      const bar = layers.find(({ name, parent }) => name === "Bar" && parent === scale.id)!
      const label = layers.find(({ name, parent }) => name === "Length" && parent === scale.id)!
      expect(bar.box.w).toBeGreaterThan(0)
      expect(bar.stroke).toBeGreaterThan(0)
      expect(label.box.x).toBeGreaterThan(bar.box.x + bar.box.w + bar.stroke!)
      expect(label.box.y + label.box.h / 2).toBeCloseTo(bar.box.y + bar.box.h / 2)
      expect(label.chars).toMatch(/^\d+ mm$/)
    }
  })
})
