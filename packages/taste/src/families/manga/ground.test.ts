import { describe, expect, it } from "vitest"
import core from "../../../files/variables/core.json" with { type: "json" }
import { type CharacterSpec, type Shot, drawCharacter } from "./character.js"
import type { Stroke } from "./ink.js"
import { pointsOf } from "./outline.js"
import { scriptOf } from "./scripts.js"
import { sheetBase } from "./testing/sheet.js"

const box = { w: 300, h: 640 }
const drawn = (over: Partial<CharacterSpec>) => drawCharacter({ ...sheetBase, script: "day", ...over }, box)
const shadowOf = (strokes: readonly Stroke[]) => strokes.find((stroke) => stroke.name === "Ground shadow")
const widthOf = (strokes: readonly Stroke[]) => {
  const xs = strokes.flatMap((stroke) => pointsOf(stroke.d).map(([x]) => x))
  return Math.max(...xs) - Math.min(...xs)
}
const centreOf = (stroke: Stroke) => {
  const xs = pointsOf(stroke.d).map(([x]) => x)
  return (Math.min(...xs) + Math.max(...xs)) / 2
}

describe("the contact shadow", () => {
  it("sits under the feet as a soft mark smaller than the body", () => {
    const strokes = drawn({ light: 90 })
    const shadow = shadowOf(strokes)
    const soles = strokes.filter((stroke) => stroke.name.endsWith("sole"))
    expect(shadow?.opacity).toBe(core["opacity.400"])
    expect(shadow?.blur).toBeGreaterThan(0)
    expect(shadow?.color).toBe(scriptOf("day").shadow)
    const body = widthOf(strokes.filter((stroke) => stroke.fill !== undefined && stroke.name !== "Ground shadow"))
    const feet = widthOf(soles)
    expect(widthOf([shadow!])).toBeLessThan(body * 0.7)
    expect(widthOf([shadow!])).toBeGreaterThan(feet * 0.8)
    expect(widthOf([shadow!])).toBeLessThan(feet * 1.8)
  })

  it("grows and shifts as the light drops toward the horizon", () => {
    const high = shadowOf(drawn({ light: 90 }))
    const low = shadowOf(drawn({ light: 0 }))
    expect(widthOf([low!])).toBeGreaterThan(widthOf([high!]) * 1.15)
    expect(Math.abs(centreOf(low!) - centreOf(high!))).toBeGreaterThan(4)
  })

  it("stays off a panel whose crop has no ground", () => {
    for (const shot of ["eyes", "mouth", "face", "bust", "waist", "knees"] as const satisfies readonly Shot[])
      expect(shadowOf(drawn({ shot })), shot).toBeUndefined()
  })

  it("stays off when the body, not the feet, meets the ground", () => {
    expect(shadowOf(drawn({ pose: { name: "lie", joints: {} } }))).toBeUndefined()
    expect(shadowOf(drawn({ pose: { name: "stand", joints: {} } }))?.name).toBe("Ground shadow")
    expect(shadowOf(drawn({ pose: { name: "jump", joints: {} } }))?.name).toBe("Ground shadow")
  })
})
