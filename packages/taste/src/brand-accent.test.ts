import { describe, expect, it } from "vitest"
import { style } from "./variables/index.js"
import { brandColors } from "./testing/brand-colors-art.js"
import { accentContrast, accentRatios, readableAccent } from "./templates/brand-color.js"

describe("a brand accent on the consulting and midnight styles", () => {
  it.each(["consulting", "midnight"])("passes WCAG AA for all 20 brand colours on %s", (id) => {
    const theme = style(id)!.theme
    const failing = brandColors.flatMap(([brand, hex]) => {
      const accent = readableAccent(hex, theme)
      if (accent === undefined) return [`${brand}: none`]
      const ratios = accentRatios(accent, theme)
      return ratios.text >= accentContrast.text && ratios.fill >= accentContrast.fill ? [] : [`${brand}: ${accent}`]
    })
    expect(brandColors).toHaveLength(20)
    expect(failing).toEqual([])
  })

  it("moves only the colours that fail, and keeps the ones that pass", () => {
    const theme = style("consulting")!.theme
    const ikea = brandColors.find(([brand]) => brand === "IKEA blue")![1]
    const deere = brandColors.find(([brand]) => brand === "Deere yellow")![1]
    expect(readableAccent(ikea, theme)).toBe(ikea)
    expect(readableAccent(deere, theme)).not.toBe(deere)
  })
})
