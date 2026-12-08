import { describe, expect, it } from "vitest"

import { looks } from "../../../testing/drawn-part.js"
import { layersOf } from "../../../testing/layers.js"

describe("the progress tracker steps", () => {
  it.each(looks)("puts each name and its status beneath its mark in $label", ({ theme, format }) => {
    const layers = layersOf("progress-tracker", theme, format)
    const step = (name: string) => layers.find((layer) => layer.name === name)!
    const names = ["Diagnose", "Design", "Build", "Roll out"]
    expect(step("Steps words").chars).toBe("Step 3 of 4")
    for (const [at, name] of names.entries()) {
      const mark = step(`Steps ${at + 1}`).box
      const label = step(`Steps name: ${name}`)
      const status = step(`Steps stage: ${name}`)
      expect(label.chars).toBe(name)
      expect(label.box.y).toBeGreaterThan(mark.y)
      expect(status.box.y).toBeGreaterThan(label.box.y)
      expect(status.chars).toBe(at < 2 ? "Done" : at === 2 ? "In progress" : "Not started")
    }
  })
})
