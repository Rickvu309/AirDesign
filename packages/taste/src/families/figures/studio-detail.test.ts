import { describe, expect, it } from "vitest"
import { embeddedPng } from "@airdesign/doom"
import { reduce } from "./studio-raster.js"
import { encoded } from "./studio-png.js"

describe("fine detail in a studio picture", () => {
  it("preserves thin edges without blending the transparent background into the color", () => {
    const pixels = new Uint8ClampedArray([0, 0, 0, 0, 255, 40, 0, 255, 0, 0, 0, 0])
    const small = reduce({ width: 3, height: 1, pixels }, 1.5)
    expect([...small.pixels]).toEqual([255, 40, 0, 85, 255, 40, 0, 85])
    expect(embeddedPng(encoded(small))).toBeTruthy()
  })
})
