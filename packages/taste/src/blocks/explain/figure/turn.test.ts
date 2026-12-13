import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { block, drawingAt, keptDrawing, rebuildOf, sketchAt } from "../../../catalog/index.js"
import { deck } from "../../../testing/laid-block.js"

const props = {
  studio: { materials: [{ name: "Metal", color: testTheme.colors.accent1, metalness: 0.8 }] },
  parts: [
    { name: "Collar", material: "Metal", shape: { kind: "cylinder", radius: 6, bore: 2, height: 3, bevel: 0.35 } },
  ],
  camera: { azimuth: 32, elevation: 20 },
  pins: [{ on: "Collar", label: "Collar" }],
}
const origin = { block: "figure", props }
const camera = { azimuth: 80, elevation: 30 }
const turned = { ...origin, props: { ...props, camera } }
const room = { w: 1600, h: 800 }

describe("a studio figure drawn on another thread", () => {
  it("shows the same live picture from a drawing made elsewhere, rough and sharp", { timeout: 60_000 }, () => {
    for (const rough of [true, false]) {
      const drawn = structuredClone(drawingAt(turned, rough ? "drag" : "view"))
      expect(sketchAt(turned, deck, { ...room, rough, drawn })).toEqual(sketchAt(turned, deck, { ...room, rough }))
    }
  })

  it("writes a turn with the print drawn elsewhere instead of drawing it again", { timeout: 60_000 }, () => {
    const assetOf = (drawn: unknown): string => Object(drawn).asset
    const own = structuredClone(drawingAt(turned, "print"))
    const other = assetOf(
      drawingAt({ ...origin, props: { ...props, camera: { azimuth: -60, elevation: 40 } } }, "print"),
    )
    keptDrawing(turned, { ...Object(own), asset: other })
    const { next } = rebuildOf(origin, { camera }, { ...deck, room })
    expect(JSON.stringify(next)).toContain(other)
    expect(JSON.stringify(next)).not.toContain(assetOf(own))
  })

  it("draws a figure again from its kept print with the same layers, labels and lit pin", { timeout: 60_000 }, () => {
    const lit = {
      ...props,
      camera: { azimuth: 140, elevation: 25 },
      parts: [...props.parts, { ...props.parts[0]!, name: "Ring", at: [0, 0, 6] }],
      pins: [...props.pins, { on: "Ring", label: "Ring" }],
      highlight: "Ring",
    }
    const first = JSON.stringify(block("figure", lit, deck))
    expect(JSON.stringify(block("figure", lit, deck))).toBe(first)
    expect(first).toContain("Label: Ring")
  })

  it("draws nothing elsewhere for a technical figure", () => {
    expect(drawingAt({ block: "figure", props: {} }, "view")).toBeUndefined()
  })
})
