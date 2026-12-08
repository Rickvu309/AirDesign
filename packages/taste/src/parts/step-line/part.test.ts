import type { Hex } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { drawnPart, looks } from "../../testing/drawn-part.js"

function luminance(ink: Hex, opacity: number, surface: Hex): number {
  const channel = (at: number) => {
    const front = Number.parseInt(ink.slice(at, at + 2), 16)
    const back = Number.parseInt(surface.slice(at, at + 2), 16)
    const srgb = (back + (front - back) * opacity) / 255
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

describe.each(looks)("step line in $label", (look) => {
  it("draws a fully opaque series mark at 3:1 or better against the slide", () => {
    const mark = drawnPart((kit) => kit.part("step-line", { emphasis: "emphasised" }), look).layer("Step line")
    const fill = mark.resolved.fills[0]
    if (fill?.kind !== "solid") throw new Error("Step line needs a solid fill")
    const opacity = mark.resolved.opacity * fill.opacity
    const surface = look.theme.colors.background
    const front = luminance(fill.color, opacity, surface)
    const back = luminance(surface, 1, surface)
    const ratio = (Math.max(front, back) + 0.05) / (Math.min(front, back) + 0.05)
    expect.soft(opacity).toBe(1)
    expect.soft(ratio).toBeGreaterThanOrEqual(3)
    expect(fill.color).toBe(look.theme.colors.accent1)
  })

  it("keeps the default connector at 40% and the muted connector at 30%", () => {
    const connector = drawnPart((kit) => kit.part("step-line"), look).layer("Step line")
    const muted = drawnPart((kit) => kit.part("step-line", { emphasis: "muted" }), look).layer("Step line")
    expect(connector.resolved).toMatchObject({
      opacity: 0.4,
      fills: [{ kind: "solid", color: look.theme.colors.text, opacity: 1 }],
    })
    expect(muted.resolved.opacity).toBe(0.3)
  })
})
