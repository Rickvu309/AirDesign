import { describe, expect, it } from "vitest"

import { bustLook } from "./bust.js"

const calm = [
  "awe",
  "bigsmile",
  "blank",
  "calm",
  "cheeky",
  "cute",
  "driven",
  "explaining",
  "serious",
  "smile",
  "smile-big",
  "smile-teeth",
  "smile-teeth-gap",
  "solemn",
]
const shirts = ["{color.series.2}", "{color.series.3}", "{color.series.4}", "{color.series.5}", "{color.text.muted}"]

describe("the bust", () => {
  it("is fixed from the name: a calm face, a theme shirt, and the slide's text colour", () => {
    const one = bustLook("Reid Wiseman", false)
    expect(bustLook("Reid Wiseman", false)).toEqual(one)
    expect(calm).toContain(one.face)
    expect(shirts).toContain(one.clothes)
    expect(one.ink).toBe("{color.text.default}")
    expect(one.hair).not.toBe("bear")
    const dark = bustLook("Reid Wiseman", true)
    expect(["blonde", "gray", "auburn", "{color.text.muted}"]).toContain(dark.hairInk)
    expect(["black", "brown"]).not.toContain(dark.hairInk)
  })
})
