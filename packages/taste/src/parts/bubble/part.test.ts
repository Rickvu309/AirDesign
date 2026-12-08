import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "../../block-props.js"
import { kitFor } from "../index.js"
import { drawnPart, looks } from "../../testing/drawn-part.js"
import { variablesOf } from "../../variables.js"

const refusal = (props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part("bubble", props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`bubble drew ${JSON.stringify(props)}`)
}

describe("the bubble", () => {
  for (const look of looks)
    it(`sizes its circle by area between the smallest and largest bubble, alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      const largest = Number(variables["sizing.bubble.largest"])
      const smallest = Number(variables["sizing.bubble.smallest"])
      const width = (share: number, emphasis: string, size = "known") => {
        const drawn = drawnPart((kit) => kit.part("bubble", { name: "Bubble", share, size, emphasis }), look)
        expect(drawn.problems, `${String(share)} ${emphasis}`).toEqual([])
        const room = drawn.layer("Bubble").box
        const circle = drawn.layer("Bubble circle")
        expect(room, `${String(share)} ${emphasis}`).toMatchObject({ w: largest, h: largest })
        expect(circle.box.w).toBeCloseTo(circle.box.h, 6)
        expect(circle.box.x + circle.box.w / 2).toBeCloseTo(room.x + room.w / 2, 6)
        expect(circle.box.y + circle.box.h / 2).toBeCloseTo(room.y + room.h / 2, 6)
        expect(circle.resolved.geometry).toMatchObject({ kind: "ellipse" })
        expect(doom.propOf(drawn.layer("Bubble").stored, "bound")).toMatchObject({
          "box.w": "part.bubble.largest",
          "box.h": "part.bubble.largest",
        })
        expect(doom.propOf(circle.stored, "bound")).toMatchObject({
          "sizing.minW": "part.bubble.smallest",
          "sizing.minH": "part.bubble.smallest",
        })
        return { w: circle.box.w, stored: circle.stored }
      }
      for (const emphasis of emphases) {
        expect(width(1, emphasis).w).toBeCloseTo(largest, 6)
        expect(width(0.5, emphasis).w / width(0.25, emphasis).w).toBeCloseTo(Math.SQRT2, 6)
        expect(width(0.0001, emphasis).w).toBe(smallest)
        const unknown = width(1, emphasis, "unknown")
        expect(unknown.w).toBe(smallest)
        expect(doom.propOf(unknown.stored, "fills") ?? []).toEqual([])
        expect(doom.propOf(unknown.stored, "strokes")).toHaveLength(1)
      }
    })

  it("refuses a size share of zero or below, or above one, naming the field", () => {
    expect(refusal({ share: 0 })).toMatchObject({ field: "share" })
    expect(refusal({ share: -0.2 })).toMatchObject({ field: "share" })
    expect(refusal({ share: 1.5 })).toMatchObject({ field: "share" })
  })
})
