import fc from "fast-check"
import { expect, it } from "vitest"
import { hexOf, hsvOf } from "./color-choices"

const channel = fc.integer({ min: 0, max: 255 }).map((value) => value.toString(16).padStart(2, "0").toUpperCase())

it("keeps every typed colour exactly through the picker's hue, saturation and value", () => {
  fc.assert(
    fc.property(fc.tuple(channel, channel, channel), ([red, green, blue]) => {
      const typed = `${red}${green}${blue}`
      expect(hexOf(hsvOf(typed))).toBe(typed)
    }),
    { numRuns: 20_000, examples: [[["E0", "7A", "1F"]]] },
  )
})
